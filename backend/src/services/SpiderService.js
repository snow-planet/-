const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const csvParser = require('csv-parser');
const pool = require('../../config/database');
const SpiderTask = require('../models/SpiderTask');
const Paper = require('../models/Paper');

class SpiderService {
  constructor() {
    this.activeProcesses = new Map();
    this.clientUrl = null;
    this.clientCookies = [];
  }

  // 设置本地客户端URL
  setClientUrl(url) {
    this.clientUrl = url;
    console.log(`[SpiderService] 本地客户端已连接: ${url}`);
  }

  // 获取本地客户端URL
  getClientUrl() {
    return this.clientUrl;
  }

  // 获取客户端状态
  getClientStatus() {
    return {
      connected: !!this.clientUrl,
      url: this.clientUrl,
      hasCookies: this.clientCookies.length > 0,
      cookieCount: this.clientCookies.length
    };
  }

  // 设置客户端Cookie
  setClientCookies(cookies) {
    this.clientCookies = cookies;
    console.log(`[SpiderService] 收到客户端Cookie: ${cookies.length}个`);
  }

  // 获取客户端Cookie
  getClientCookies() {
    return this.clientCookies;
  }

  async startSchoolCrawl(taskId, schoolId, maxPages = 10) {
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

      // 构建爬虫命令 - 使用绝对路径
      const projectRoot = path.resolve(__dirname, '../../..'); // 回到项目根目录 (backend/src/services → backend → 项目根目录)
      const spiderPath = path.join(projectRoot, 'spider', 'crawl_by_school.py');
      const downloadsDir = path.join(projectRoot, 'spider', 'downloads');
      const schoolsCsvPath = path.join(projectRoot, 'spider', 'schools.csv');

      const args = [
        '--schools-csv', schoolsCsvPath,
        '--no-resume'
      ];
      
      // 如果指定了schoolId，则只爬取该学校
      if (schoolId) {
        const targetSchool = await pool.query('SELECT name, category, region FROM schools WHERE id = ?', [schoolId]);
        if (!targetSchool[0] || !targetSchool[0][0]) {
          throw new Error('School not found');
        }
        
        // 创建一个临时的CSV文件只包含目标学校，保持正确格式
        const tempCsvPath = path.join(projectRoot, `spider/temp_school_${schoolId}.csv`);
        const school = targetSchool[0][0];
        const category = school.category || '未知类别';
        const name = school.name;
        const region = school.region || '未知地区';
        const csvData = `院校类别,院校名称,所在地区\n${category},${name},${region}`;
        await require('fs').promises.writeFile(tempCsvPath, csvData, 'utf-8');
        args[1] = tempCsvPath;  // 替换--schools-csv参数
        args.push('--limit-schools', '1');  // 只限制这个学校
        await SpiderTask.addLog(taskId, 'info', `创建单学校CSV: ${name}`);
      }
      
      // 添加最大页数参数
      args.push('--max-pages', maxPages.toString());

      const pythonEnv = process.env.PYTHONPATH || 'python';
      
      const processObj = spawn(pythonEnv, [spiderPath, ...args], {
        cwd: path.dirname(spiderPath),
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, PATH: process.env.PATH }
      });

      this.activeProcesses.set(taskId, processObj);

      let output = '';
      let errorOutput = '';

      processObj.stdout.on('data', async (data) => {
        const text = data.toString();
        output += text;
        console.log(`[Spider ${taskId}] ${text}`);

        await SpiderTask.addLog(taskId, 'info', text.trim());

        // 解析进度信息
        if (text.includes('开始:') || text.includes('完成:') || text.includes('失败:')) {
          // 简单进度模拟
          await SpiderTask.updateProgress(taskId, 50);
        }
      });

      processObj.stderr.on('data', async (data) => {
        const text = data.toString();
        errorOutput += text;
        console.error(`[Spider ${taskId} ERROR] ${text}`);

        await SpiderTask.addLog(taskId, 'error', text.trim());
      });

      processObj.on('close', async (code) => {
        console.log(`[Spider ${taskId}] Process exited with code ${code}`);
        this.activeProcesses.delete(taskId);

        if (code === 0) {
          await SpiderTask.updateStatus(taskId, 'completed', 100);
          await SpiderTask.addLog(taskId, 'info', '爬虫任务成功完成');

          // 导入数据到数据库
          await this.importCrawledData(taskId, schoolId, schoolName);
        } else {
          await SpiderTask.updateStatus(taskId, 'failed');
          await SpiderTask.addLog(taskId, 'error', `爬虫进程退出码: ${code}`);
        }
      });

      processObj.on('error', async (err) => {
        console.error(`[Spider ${taskId}] Process error:`, err);
        await SpiderTask.addLog(taskId, 'error', `进程错误: ${err.message}`);
        await SpiderTask.updateStatus(taskId, 'failed');
        this.activeProcesses.delete(taskId);
      });

      return { taskId, processId: processObj.pid };
    } catch (error) {
      await SpiderTask.addLog(taskId, 'error', `启动失败: ${error.message}`);
      await SpiderTask.updateStatus(taskId, 'failed');
      throw error;
    }
  }

  async importCrawledData(taskId, schoolId, schoolName) {
    try {
      // 如果schoolId为null，表示所有学校，需要特殊处理
      if (!schoolId) {
        await SpiderTask.addLog(taskId, 'info', '所有学校爬虫完成，需要手动处理数据导入');
        return;
      }
      
      await SpiderTask.addLog(taskId, 'info', '开始导入抓取的数据到数据库...');

      // 项目根目录的绝对路径
      const projectRoot = path.resolve(__dirname, '../../..'); // 回到项目根目录
      const spiderDownloadsPath = path.join(projectRoot, 'spider', 'downloads', 'schools');
      const schoolDirPath = path.join(spiderDownloadsPath, this.sanitizeFilename(schoolName));
      const csvFilePath = path.join(schoolDirPath, 'results_all.csv');

      if (!await fs.access(csvFilePath).then(() => true).catch(() => false)) {
        await SpiderTask.addLog(taskId, 'warning', `未找到CSV文件: ${csvFilePath}`);
        return;
      }

      const papers = [];
      const readStream = require('fs').createReadStream(csvFilePath);
      const parser = csvParser();

      return new Promise((resolve, reject) => {
        parser.on('data', (row) => {
          papers.push({
            school_id: schoolId,
            title: row.title || '',
            authors: row.authors || '',
            source: row.source || '',
            publish_date: row.publish_date || '',
            database_name: row.database || '',
            cited_count: parseInt(row.cited || '0') || 0,
            download_count: parseInt(row.downloads || '0') || 0,
            paper_url: row.url || '',
            cookie_name: row.cookie_name || '',
            crawl_page: parseInt(row.page || '1') || 1,
            crawl_seq: parseInt(row.seq || '0') || 0
          });
        });

        parser.on('end', async () => {
          try {
            if (papers.length > 0) {
              const inserted = await Paper.batchCreate(papers);
              await SpiderTask.addLog(
                taskId, 
                'info', 
                `成功导入 ${inserted}/${papers.length} 条论文数据`
              );
            } else {
              await SpiderTask.addLog(taskId, 'warning', 'CSV文件中没有数据');
            }
            resolve();
          } catch (error) {
            await SpiderTask.addLog(taskId, 'error', `导入数据失败: ${error.message}`);
            reject(error);
          }
        });

        parser.on('error', async (error) => {
          await SpiderTask.addLog(taskId, 'error', `解析CSV文件失败: ${error.message}`);
          reject(error);
        });

        readStream.pipe(parser);
      });
    } catch (error) {
      await SpiderTask.addLog(taskId, 'error', `导入过程错误: ${error.message}`);
      throw error;
    }
  }

  async stopTask(taskId) {
    const processObj = this.activeProcesses.get(taskId);
    if (processObj) {
      processObj.kill('SIGTERM');
      await SpiderTask.addLog(taskId, 'info', '任务已手动停止');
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

  sanitizeFilename(name) {
    return name.replace(/[\\/:*?"<>|\s]+/g, '_').substring(0, 80);
  }

  async testPythonEnvironment() {
    return new Promise((resolve) => {
      const pythonEnv = process.env.PYTHONPATH || 'python';
      const processObj = spawn(pythonEnv, ['--version']);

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
          success: code === 0,
          version: output.trim() || error.trim(),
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
}

module.exports = new SpiderService();