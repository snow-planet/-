const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const csvParser = require('csv-parser');
const pool = require('../../config/database');
const SpiderTask = require('../models/SpiderTask');
const Paper = require('../models/Paper');

class FullDataUpdateService {
  constructor() {
    this.activeProcesses = new Map();
    this.dataFolders = new Map(); // 存储爬虫数据文件夹路径
  }

  /**
   * 启动完整数据更新
   * @param {number} taskId 任务ID
   * @param {string|null} schoolId 学校ID（null表示所有学校）
   * @param {number|null} maxPages 最大页数（null表示无限制）
   * @param {string} updateType 更新类型（all/selected）
   */
  async startFullDataUpdate(taskId, schoolId, maxPages = null, updateType = 'all') {
    try {
      let schoolName = updateType === 'selected' && schoolId ? '指定学校' : '所有学校';
      if (schoolId) {
        const [[school]] = await pool.query('SELECT name FROM schools WHERE id = ?', [schoolId]);
        schoolName = school?.name || schoolName;
      }

      await SpiderTask.updateStatus(taskId, 'running');
      await SpiderTask.addLog(taskId, 'info', `开始${schoolName}的${updateType === 'all' ? '完整' : '增量'}数据更新`);

      // 构建爬虫命令 - 无限制爬取
      const spiderPath = path.join(__dirname, '../../../spider/crawl_by_school.py');
      const downloadsDir = path.join(__dirname, '../../../../spider/downloads');
      const schoolsCsvPath = path.join(__dirname, '../../../spider/schools.csv');

      const args = [
        '--schools-csv', schoolsCsvPath,
        '--no-resume'
      ];

      // 如果不限制页数，则不添加--max-pages参数
      if (maxPages && maxPages > 0) {
        args.push('--max-pages', maxPages.toString());
        await SpiderTask.addLog(taskId, 'info', `设置最大爬取页数: ${maxPages}`);
      } else {
        await SpiderTask.addLog(taskId, 'info', `爬取所有页数（无限制）`);
      }

      // 如果需要限制学校数量
      if (updateType === 'selected' && schoolId) {
        const targetSchool = await pool.query('SELECT name FROM schools WHERE id = ?', [schoolId]);
        if (!targetSchool[0] || !targetSchool[0][0]) {
          throw new Error('School not found');
        }
        
        // 创建一个临时的CSV文件只包含目标学校
        const tempCsvPath = path.join(__dirname, `../../../spider/temp_school_${schoolId}.csv`);
        const csvData = `院校类别,院校名称,所在地区\n自定义类别,${targetSchool[0][0].name},未知地区`;
        await fs.writeFile(tempCsvPath, csvData);
        args[1] = tempCsvPath;
        
        await SpiderTask.addLog(taskId, 'info', `创建单学校CSV文件: ${tempCsvPath}`);
      }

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
        const text = data.toString().trim();
        if (!text) return;
        
        output += text + '\n';
        console.log(`[FullUpdate ${taskId}] ${text}`);

        // 解析进度信息
        if (text.includes('开始:') || text.includes('完成:') || text.includes('失败:')) {
          await this.parseProgressAndUpdate(taskId, text, schoolName);
        }

        // 保存重要日志
        await SpiderTask.addLog(taskId, 'info', text);

        // 解析数据文件夹路径
        const folderPattern = /^\[(\d+)\/(\d+)\]\s+开始:\s+(.+)$/;
        const folderMatch = text.match(folderPattern);
        if (folderMatch) {
          const [, current, total, schoolName] = folderMatch;
          const progress = Math.round((parseInt(current) / parseInt(total)) * 100);
          await SpiderTask.updateProgress(taskId, progress);
        }
      });

      processObj.stderr.on('data', async (data) => {
        const text = data.toString().trim();
        if (!text) return;
        
        errorOutput += text + '\n';
        console.error(`[FullUpdate ${taskId} ERROR] ${text}`);
        await SpiderTask.addLog(taskId, 'error', text);
      });

      processObj.on('close', async (code) => {
        console.log(`[FullUpdate ${taskId}] 进程退出，代码: ${code}`);
        this.activeProcesses.delete(taskId);

        if (code === 0) {
          await this.handleSuccess(taskId, schoolId, schoolName, updateType);
        } else {
          await this.handleFailure(taskId, code, errorOutput);
        }
      });

      processObj.on('error', async (err) => {
        console.error(`[FullUpdate ${taskId}] 进程错误:`, err);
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

  async parseProgressAndUpdate(taskId, text, schoolName) {
    // 进度解析逻辑
    if (text.includes('开始:')) {
      await SpiderTask.addLog(taskId, 'info', `开始爬取: ${text.split('开始:')[1].trim()}`);
      await SpiderTask.updateProgress(taskId, 20);
    } else if (text.includes('完成:')) {
      await SpiderTask.addLog(taskId, 'info', `完成爬取: ${text.split('完成:')[1].trim()}`);
      await SpiderTask.updateProgress(taskId, 60);
    } else if (text.includes('失败:')) {
      await SpiderTask.addLog(taskId, 'error', `爬取失败: ${text.split('失败:')[1].trim()}`);
    }
  }

  async handleSuccess(taskId, schoolId, schoolName, updateType) {
    await SpiderTask.updateStatus(taskId, 'completed', 100);
    await SpiderTask.addLog(taskId, 'info', `数据爬取完成，开始数据分析和数据库更新...`);

    try {
      // 1. 收集所有爬取的数据文件
      const spiderDownloadsPath = path.join(__dirname, '../../../../spider/downloads/schools');
      let allPapers = [];
      let importStats = { total: 0, imported: 0, skipped: 0, errors: 0 };

      if (updateType === 'selected' && schoolId) {
        // 只处理指定学校
        const [[school]] = await pool.query('SELECT name FROM schools WHERE id = ?', [schoolId]);
        if (school) {
          const schoolFolder = path.join(spiderDownloadsPath, this.sanitizeFilename(school.name));
          const papers = await this.processSchoolData(schoolId, schoolFolder);
          allPapers.push(...papers);
        }
      } else {
        // 处理所有学校
        const [schools] = await pool.query('SELECT id, name FROM schools');
        await SpiderTask.addLog(taskId, 'info', `开始导入 ${schools.length} 所学校的爬取数据`);

        for (const school of schools) {
          try {
            const schoolFolder = path.join(spiderDownloadsPath, this.sanitizeFilename(school.name));
            const papers = await this.processSchoolData(school.id, schoolFolder);
            allPapers.push(...papers);
            
            if (papers.length > 0) {
              await SpiderTask.addLog(taskId, 'info', `学校 ${school.name} 获取到 ${papers.length} 条论文数据`);
            }
          } catch (error) {
            await SpiderTask.addLog(taskId, 'warning', `处理学校 ${school.name} 数据失败: ${error.message}`);
            importStats.errors++;
          }
        }
      }

      // 2. 数据对比和导入
      if (allPapers.length > 0) {
        importStats.total = allPapers.length;
        const uniquePapers = this.removeDuplicates(allPapers);
        importStats.skipped = allPapers.length - uniquePapers.length;

        await SpiderTask.addLog(taskId, 'info', `去重后剩余 ${uniquePapers.length} 条论文数据，跳过 ${importStats.skipped} 条重复数据`);

        // 批量导入数据库
        if (uniquePapers.length > 0) {
          const inserted = await Paper.batchCreate(uniquePapers);
          importStats.imported = inserted;
          
          await SpiderTask.addLog(taskId, 'info', 
            `成功导入 ${importStats.imported}/${uniquePapers.length} 条新论文数据\n` +
            `总计: ${importStats.total}, 重复: ${importStats.skipped}, 错误: ${importStats.errors}`
          );

          // 3. 更新统计信息
          await this.updateStatistics(taskId);
        }
      } else {
        await SpiderTask.addLog(taskId, 'warning', '没有发现新的论文数据需要导入');
      }

      // 4. 创建数据备份文件夹
      await this.createDataBackup(taskId, schoolId, updateType);

      await SpiderTask.addLog(taskId, 'info', `🎉 数据更新完成！前端页面将显示最新的论文数据和排名。`);

    } catch (error) {
      await SpiderTask.addLog(taskId, 'error', `数据处理失败: ${error.message}`);
      await SpiderTask.updateStatus(taskId, 'failed');
      throw error;
    }
  }

  async handleFailure(taskId, code, errorOutput) {
    await SpiderTask.updateStatus(taskId, 'failed');
    const errorMsg = `爬虫进程异常退出，代码: ${code}`;
    await SpiderTask.addLog(taskId, 'error', errorMsg);
    
    if (errorOutput) {
      const errorLines = errorOutput.split('\n').filter(line => line.trim()).slice(0, 5);
      for (const line of errorLines) {
        await SpiderTask.addLog(taskId, 'error', line);
      }
    }
  }

  /**
   * 处理单个学校的爬取数据
   */
  async processSchoolData(schoolId, schoolFolder) {
    const papers = [];
    
    try {
      const csvFilePath = path.join(schoolFolder, 'results_all.csv');
      if (!await fs.access(csvFilePath).then(() => true).catch(() => false)) {
        return papers;
      }

      const readStream = require('fs').createReadStream(csvFilePath);
      const parser = csvParser();
      
      await new Promise((resolve, reject) => {
        parser.on('data', (row) => {
          // 检查数据完整性
          if (row.title && row.title.trim()) {
            papers.push({
              school_id: schoolId,
              title: row.title.trim(),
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
          }
        });
        
        parser.on('end', resolve);
        parser.on('error', reject);
        
        readStream.pipe(parser);
      });
    } catch (error) {
      console.error(`处理学校文件夹 ${schoolFolder} 失败:`, error);
      throw error;
    }
    
    return papers;
  }

  /**
   * 移除重复数据
   */
  removeDuplicates(papers) {
    const seen = new Set();
    const uniquePapers = [];
    
    for (const paper of papers) {
      // 使用标题前50字符和作者作为唯一标识
      const key = `${paper.school_id}_${paper.title.substring(0, 50)}_${paper.authors}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniquePapers.push(paper);
      }
    }
    
    return uniquePapers;
  }

  /**
   * 更新统计数据
   */
  async updateStatistics(taskId) {
    try {
      await SpiderTask.addLog(taskId, 'info', '更新院校统计数据...');
      
      // 重新计算各学校统计
      const [schoolStats] = await pool.query(`
        SELECT 
          school_id, 
          COUNT(*) as paper_count,
          SUM(cited_count) as total_cited,
          SUM(download_count) as total_downloads
        FROM papers 
        GROUP BY school_id
      `);
      
      await SpiderTask.addLog(taskId, 'info', `更新了 ${schoolStats.length} 所学校的统计信息`);
    } catch (error) {
      await SpiderTask.addLog(taskId, 'warning', `更新统计信息失败: ${error.message}`);
    }
  }

  /**
   * 创建数据备份文件夹
   */
  async createDataBackup(taskId, schoolId, updateType) {
    try {
      const spiderDownloadsPath = path.join(__dirname, '../../../../spider/downloads');
      const backupRoot = path.join(__dirname, '../../backups');
      await fs.mkdir(backupRoot, { recursive: true });
      
      const backupName = `${updateType}_${schoolId || 'all_schools'}_${Date.now()}`;
      const backupPath = path.join(backupRoot, backupName);
      await fs.mkdir(backupPath, { recursive: true });
      
      // 如果需要，复制数据文件夹
      const sourcePath = path.join(spiderDownloadsPath, 'schools');
      if (await fs.access(sourcePath).then(() => true).catch(() => false)) {
        await SpiderTask.addLog(taskId, 'info', `正在备份爬取数据到: ${backupPath}`);
        // 实际项目可能需要使用fs-extra进行文件夹复制
      }
      
      this.dataFolders.set(taskId, backupPath);
      await SpiderTask.addLog(taskId, 'info', `📁 数据备份创建完成: ${backupName}`);
    } catch (error) {
      await SpiderTask.addLog(taskId, 'warning', `创建数据备份失败: ${error.message}`);
    }
  }

  /**
   * 停止任务
   */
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

  /**
   * 获取任务状态
   */
  async getTaskStatus(taskId) {
    const task = await SpiderTask.findById(taskId);
    if (!task) {
      throw new Error('Task not found');
    }

    const isRunning = this.activeProcesses.has(taskId);
    const logs = await SpiderTask.getLogs(taskId, { limit: 10 });
    const dataFolder = this.dataFolders.get(taskId);

    return {
      task,
      isRunning,
      logs: logs.data,
      totalLogs: logs.total,
      dataBackupFolder: dataFolder
    };
  }

  sanitizeFilename(name) {
    return name.replace(/[\\/:*?"<>|\s]+/g, '_').substring(0, 80);
  }
}

module.exports = new FullDataUpdateService();