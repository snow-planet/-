const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const csvParser = require('csv-parser');
const pool = require('../../config/database');
const SpiderTask = require('../models/SpiderTask');
const Paper = require('../models/Paper');

class WosSpiderService {
  constructor() {
    this.activeProcesses = new Map();
  }

  async startWosCrawl(taskId, schoolId, maxPapers = 100) {
    try {
      let schoolName = '所有学校';
      if (schoolId) {
        const [[school]] = await pool.query('SELECT name FROM schools WHERE id = ?', [schoolId]);
        if (!school) {
          throw new Error('School not found');
        }
        schoolName = school.name;
      }

      await SpiderTask.updateStatus(taskId, 'running');

      // 构建WOS爬虫命令
      const wosSpiderPath = path.join(__dirname, '../../../spider/wos_spider.py');
      const resultCsvPath = path.join(__dirname, '../../../spider/wos_result.csv');
      
      // 创建包含目标学校的CSV文件
      let schoolCsvPath;
      if (schoolId) {
        const [[school]] = await pool.query('SELECT name FROM schools WHERE id = ?', [schoolId]);
        schoolCsvPath = path.join(__dirname, `../../../spider/wos_school_${schoolId}.csv`);
        await fs.writeFile(schoolCsvPath, `School Name\n${school.name}`, 'utf-8');
      } else {
        // 如果没有指定学校，获取所有学校
        const [schools] = await pool.query('SELECT name FROM schools ORDER BY name');
        schoolCsvPath = path.join(__dirname, '../../../spider/wos_all_schools.csv');
        const csvContent = 'School Name\n' + schools.map(s => s.name).join('\n');
        await fs.writeFile(schoolCsvPath, csvContent, 'utf-8');
      }

      const args = [
        schoolCsvPath,
        maxPapers.toString(),
        resultCsvPath
      ];

      const pythonEnv = process.env.PYTHONPATH || 'python';
      const processObj = spawn(pythonEnv, [wosSpiderPath, ...args], {
        cwd: path.dirname(wosSpiderPath),
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, PATH: process.env.PATH }
      });

      this.activeProcesses.set(taskId, processObj);

      let output = '';
      let errorOutput = '';

      processObj.stdout.on('data', async (data) => {
        const text = data.toString();
        output += text;
        console.log(`[WOS Spider ${taskId}] ${text}`);

        await SpiderTask.addLog(taskId, 'info', text.trim());

        // 解析进度信息
        if (text.includes('处理第')) {
          const match = text.match(/处理第 (\d+) 条记录/);
          if (match) {
            const current = parseInt(match[1]);
            const progress = Math.min(100, Math.floor((current / maxPapers) * 100));
            await SpiderTask.updateProgress(taskId, progress);
          }
        }
      });

      processObj.stderr.on('data', async (data) => {
        const text = data.toString();
        errorOutput += text;
        console.error(`[WOS Spider ${taskId} ERROR] ${text}`);

        await SpiderTask.addLog(taskId, 'error', text.trim());
      });

      processObj.on('close', async (code) => {
        console.log(`[WOS Spider ${taskId}] Process exited with code ${code}`);
        this.activeProcesses.delete(taskId);

        if (code === 0) {
          await SpiderTask.updateStatus(taskId, 'completed', 100);
          await SpiderTask.addLog(taskId, 'info', 'WOS爬虫任务成功完成');

          // 导入WOS数据到数据库
          await this.importWosData(taskId, schoolId, schoolName);
        } else {
          await SpiderTask.updateStatus(taskId, 'failed');
          await SpiderTask.addLog(taskId, 'error', `WOS爬虫进程退出码: ${code}`);
        }
      });

      processObj.on('error', async (err) => {
        console.error(`[WOS Spider ${taskId}] Process error:`, err);
        await SpiderTask.addLog(taskId, 'error', `WOS爬虫进程错误: ${err.message}`);
        await SpiderTask.updateStatus(taskId, 'failed');
        this.activeProcesses.delete(taskId);
      });

      return { taskId, processId: processObj.pid };
    } catch (error) {
      await SpiderTask.addLog(taskId, 'error', `WOS爬虫启动失败: ${error.message}`);
      await SpiderTask.updateStatus(taskId, 'failed');
      throw error;
    }
  }

  async importWosData(taskId, schoolId, schoolName) {
    try {
      await SpiderTask.addLog(taskId, 'info', '开始导入WOS抓取的数据到数据库...');

      const resultCsvPath = path.join(__dirname, '../../../spider/result.csv');
      
      if (!await fs.access(resultCsvPath).then(() => true).catch(() => false)) {
        await SpiderTask.addLog(taskId, 'warning', `未找到WOS CSV文件: ${resultCsvPath}`);
        return;
      }

      const papers = [];
      const readStream = require('fs').createReadStream(resultCsvPath);
      const parser = csvParser();

      return new Promise((resolve, reject) => {
        parser.on('data', async (row) => {
          try {
            const paperData = {
              school_id: schoolId,
              title: row.By || '', // WOS将论文作者放在'By'字段
              authors: this.extractAuthors(row),
              source: row.Source || '',
              publish_date: row.Published || '',
              database_name: 'Web of Science',
              cited_count: parseInt(row.citation || '0') || 0,
              download_count: 0, // WOS可能没有下载次数
              paper_url: '', // TODO: 从WOS数据中提取URL
              cookie_name: 'WOS',
              crawl_page: parseInt(row.page || '1') || 1,
              crawl_seq: parseInt(row.seq || '0') || 0,
              country: row.country || '',
              journal: row.Source || '',
              abstract: row.Abstract || '',
              wos_categories: row.Web || '',
              language: row.Language || '',
              doi: row.DOI || ''
            };

            // 如果标题为空但Abstract有内容，尝试从Abstract提取
            if (!paperData.title && paperData.abstract) {
              paperData.title = paperData.abstract.substring(0, 200) + '...';
            }

            papers.push(paperData);
          } catch (rowError) {
            console.error('处理WOS数据行错误:', rowError);
          }
        });

        parser.on('end', async () => {
          try {
            if (papers.length > 0) {
              const inserted = await Paper.batchCreate(papers);
              await SpiderTask.addLog(
                taskId, 
                'info', 
                `成功导入 ${inserted}/${papers.length} 条WOS论文数据`
              );
              
              // 更新爬虫状态（可选）
              // await pool.query(
              //   'UPDATE spider_tasks SET wos_paper_count = ? WHERE id = ?',
              //   [inserted, taskId]
              // );
            } else {
              await SpiderTask.addLog(taskId, 'warning', 'WOS CSV文件中没有数据');
            }
            resolve();
          } catch (error) {
            await SpiderTask.addLog(taskId, 'error', `导入WOS数据失败: ${error.message}`);
            reject(error);
          }
        });

        parser.on('error', async (error) => {
          await SpiderTask.addLog(taskId, 'error', `解析WOS CSV文件失败: ${error.message}`);
          reject(error);
        });

        readStream.pipe(parser);
      });
    } catch (error) {
      await SpiderTask.addLog(taskId, 'error', `导入WOS数据过程错误: ${error.message}`);
      throw error;
    }
  }

  extractAuthors(row) {
    // 尝试从不同字段提取作者信息
    const authorSources = [
      row.By,
      row['Author Information'],
      row.Author || row.Authors
    ];

    for (const source of authorSources) {
      if (source && source.trim()) {
        // 简化作者信息，去除复杂格式
        const authorText = source.replace(/View Web of Science.*$/i, '').trim();
        const authors = authorText.split(/(?:;|、|，|,)/).map(a => a.trim()).filter(a => a);
        return authors.join('; ');
      }
    }
    
    return '';
  }

  async stopTask(taskId) {
    const processObj = this.activeProcesses.get(taskId);
    if (processObj) {
      processObj.kill('SIGTERM');
      await SpiderTask.addLog(taskId, 'info', 'WOS爬虫任务已手动停止');
      await SpiderTask.updateStatus(taskId, 'failed');
      this.activeProcesses.delete(taskId);
      return true;
    }
    return false;
  }

  async getTaskStatus(taskId) {
    const task = await SpiderTask.findById(taskId);
    if (!task) {
      throw new Error('Task not found');
    }

    const isRunning = this.activeProcesses.has(taskId);
    const logs = await SpiderTask.getLogs(taskId, { limit: 10 });

    return {
      task,
      isRunning,
      logs: logs.data,
      totalLogs: logs.total
    };
  }

  async getActiveTasks() {
    const tasks = [];
    for (const [taskId, process] of this.activeProcesses.entries()) {
      const task = await SpiderTask.findById(taskId);
      if (task) {
        tasks.push({
          taskId,
          pid: process.pid,
          task
        });
      }
    }
    return tasks;
  }

  async testWosEnvironment() {
    return new Promise((resolve) => {
      const pythonEnv = process.env.PYTHONPATH || 'python';
      const processObj = spawn(pythonEnv, ['-c', 'import selenium; print("Selenium OK")']);

      let output = '';
      let error = '';

      processObj.stdout.on('data', (data) => {
        output += data.toString();
      });

      processObj.stderr.on('data', (data) => {
        error += data.toString();
      });

      processObj.on('close', (code) => {
        resolve({
          success: code === 0 && output.includes('Selenium OK'),
          message: output.trim() || error.trim(),
          code
        });
      });

      processObj.on('error', (err) => {
        resolve({
          success: false,
          error: err.message,
          code: -1
        });
      });
    });
  }
}

module.exports = new WosSpiderService();