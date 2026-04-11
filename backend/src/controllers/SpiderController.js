const SpiderTask = require('../models/SpiderTask');
const SpiderService = require('../services/SpiderService');

class SpiderController {
  static async createTask(req, res) {
    try {
      const { task_type, task_name, school_id, max_pages, update_type = 'all' } = req.body;

      if (!task_type) {
        return res.status(400).json({ success: false, message: '任务类型不能为空' });
      }

      const taskId = await SpiderTask.create({
        task_type,
        task_name: task_name || `${task_type}_${update_type}_task_${Date.now()}`,
        school_id: school_id || null,
        max_pages: max_pages || null,
        update_type
      });

      const logMessage = update_type === 'selected' && school_id 
        ? `为学校${school_id}创建${max_pages ? ` (限制${max_pages}页)` : ''}任务` 
        : `为所有学校创建${max_pages ? ` (限制${max_pages}页)` : '完整'}更新任务`;

      await SpiderTask.addLog(taskId, 'info', logMessage);

      res.status(201).json({ 
        success: true, 
        data: { taskId }, 
        message: '任务创建成功' 
      });
    } catch (error) {
      console.error('创建任务失败:', error);
      res.status(500).json({ success: false, message: '创建任务失败', error: error.message });
    }
  }

  static async startTask(req, res) {
    try {
      const taskId = parseInt(req.params.id);
      if (isNaN(taskId)) {
        return res.status(400).json({ success: false, message: '无效的任务ID' });
      }

      const task = await SpiderTask.findById(taskId);
      if (!task) {
        return res.status(404).json({ success: false, message: '任务不存在' });
      }

      if (task.status === 'running') {
        return res.status(400).json({ success: false, message: '任务已经在运行中' });
      }

      // 测试Python环境
      const envTest = await SpiderService.testPythonEnvironment();
      if (!envTest.success) {
        await SpiderTask.addLog(taskId, 'error', `Python环境测试失败: ${envTest.error || envTest.version}`);
        await SpiderTask.updateStatus(taskId, 'failed');
        return res.status(500).json({ 
          success: false, 
          message: 'Python环境不可用', 
          error: envTest.error || envTest.version 
        });
      }

      await SpiderTask.addLog(taskId, 'info', `Python环境测试成功: ${envTest.version}`);
      
      // 使用原来的爬虫服务
      const result = await SpiderService.startSchoolCrawl(
        taskId, 
        task.school_id, 
        task.max_pages || 10
      );

      res.json({ 
        success: true, 
        data: result, 
        message: '任务启动成功' 
      });
    } catch (error) {
      console.error('启动任务失败:', error);
      await SpiderTask.addLog(req.params.id, 'error', `启动任务失败: ${error.message}`);
      res.status(500).json({ success: false, message: '启动任务失败', error: error.message });
    }
  }

  static async stopTask(req, res) {
    try {
      const taskId = parseInt(req.params.id);
      if (isNaN(taskId)) {
        return res.status(400).json({ success: false, message: '无效的任务ID' });
      }

      const stopped = await SpiderService.stopTask(taskId);
      if (!stopped) {
        return res.status(400).json({ success: false, message: '任务未在运行或不存在' });
      }

      res.json({ success: true, message: '任务停止成功' });
    } catch (error) {
      console.error('停止任务失败:', error);
      res.status(500).json({ success: false, message: '停止任务失败', error: error.message });
    }
  }

  static async getTaskStatus(req, res) {
    try {
      const taskId = parseInt(req.params.id);
      if (isNaN(taskId)) {
        return res.status(400).json({ success: false, message: '无效的任务ID' });
      }

      const status = await SpiderService.getTaskStatus(taskId);
      res.json({ success: true, data: status });
    } catch (error) {
      console.error('获取任务状态失败:', error);
      res.status(500).json({ success: false, message: '获取任务状态失败', error: error.message });
    }
  }

  static async getAllTasks(req, res) {
    try {
      const { page = 1, limit = 20, status, taskType } = req.query;
      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        status,
        taskType
      };

      const result = await SpiderTask.findAll(options);
      res.json({
        success: true,
        data: result.data,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages
        }
      });
    } catch (error) {
      console.error('获取任务列表失败:', error);
      res.status(500).json({ success: false, message: '获取任务列表失败', error: error.message });
    }
  }

  static async getTaskLogs(req, res) {
    try {
      const taskId = parseInt(req.params.id);
      if (isNaN(taskId)) {
        return res.status(400).json({ success: false, message: '无效的任务ID' });
      }

      const { page = 1, limit = 50, level } = req.query;
      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        level
      };

      const logs = await SpiderTask.getLogs(taskId, options);
      res.json({
        success: true,
        data: logs.data,
        pagination: {
          total: logs.total,
          page: logs.page,
          limit: logs.limit,
          totalPages: logs.totalPages
        }
      });
    } catch (error) {
      console.error('获取任务日志失败:', error);
      res.status(500).json({ success: false, message: '获取任务日志失败', error: error.message });
    }
  }

  static async deleteTask(req, res) {
    try {
      const taskId = parseInt(req.params.id);
      if (isNaN(taskId)) {
        return res.status(400).json({ success: false, message: '无效的任务ID' });
      }

      const deleted = await SpiderTask.delete(taskId);
      if (!deleted) {
        return res.status(404).json({ success: false, message: '任务不存在' });
      }

      // 如果任务正在运行，停止它
      await SpiderService.stopTask(taskId);

      res.json({ success: true, message: '删除任务成功' });
    } catch (error) {
      console.error('删除任务失败:', error);
      res.status(500).json({ success: false, message: '删除任务失败', error: error.message });
    }
  }

  static async getTaskStats(req, res) {
    try {
      const stats = await SpiderTask.getTaskStats();
      const recentTasks = await SpiderTask.getRecentTasks(10);
      const activeTasks = await SpiderService.getActiveTasks();

      res.json({
        success: true,
        data: {
          stats,
          recentTasks,
          activeTasks: activeTasks.map(t => ({ taskId: t.taskId, pid: t.pid }))
        }
      });
    } catch (error) {
      console.error('获取任务统计失败:', error);
      res.status(500).json({ success: false, message: '获取任务统计失败', error: error.message });
    }
  }

  static async getActiveTasks(req, res) {
    try {
      const activeTasks = await SpiderService.getActiveTasks();
      res.json({ success: true, data: activeTasks });
    } catch (error) {
      console.error('获取运行中任务失败:', error);
      res.status(500).json({ success: false, message: '获取运行中任务失败', error: error.message });
    }
  }

  static async testPython(req, res) {
    try {
      const result = await SpiderService.testPythonEnvironment();
      res.json({ success: true, data: result });
    } catch (error) {
      console.error('测试Python环境失败:', error);
      res.status(500).json({ success: false, message: '测试Python环境失败', error: error.message });
    }
  }

  static async importSchools(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: '请上传CSV文件' });
      }

      const fs = require('fs');
      const csvContent = fs.readFileSync(req.file.path, 'utf-8');
      
      const School = require('../models/School');
      const importedCount = await School.importFromCsv(csvContent);

      // 删除临时文件
      fs.unlinkSync(req.file.path);

      res.json({ success: true, data: { importedCount }, message: `成功导入 ${importedCount} 所院校` });
    } catch (error) {
      console.error('导入院校失败:', error);
      res.status(500).json({ success: false, message: '导入院校失败', error: error.message });
    }
  }

  static async manualImportPapers(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: '请上传CSV文件' });
      }

      const { school_id } = req.body;
      if (!school_id) {
        return res.status(400).json({ success: false, message: '请指定学校ID' });
      }

      const fs = require('fs');
      const csv = require('csv-parser');
      const papers = [];

      await new Promise((resolve, reject) => {
        fs.createReadStream(req.file.path)
          .pipe(csv())
          .on('data', (row) => {
            papers.push({
              school_id: parseInt(school_id),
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
          })
          .on('end', resolve)
          .on('error', reject);
      });

      const Paper = require('../models/Paper');
      const inserted = await Paper.batchCreate(papers);

      // 删除临时文件
      fs.unlinkSync(req.file.path);

      res.json({ 
        success: true, 
        data: { inserted, total: papers.length }, 
        message: `成功导入 ${inserted}/${papers.length} 条论文数据` 
      });
    } catch (error) {
      console.error('手动导入论文失败:', error);
      res.status(500).json({ success: false, message: '手动导入论文失败', error: error.message });
    }
  }

  // 本地客户端相关API
  static async checkClientStatus(req, res) {
    try {
      const SpiderService = require('../services/SpiderService');
      const status = SpiderService.getClientStatus();
      res.json({ success: true, data: status });
    } catch (error) {
      console.error('检查客户端状态失败:', error);
      res.status(500).json({ success: false, message: '检查客户端状态失败' });
    }
  }

  static async receiveCookie(req, res) {
    try {
      const { cookies } = req.body;
      if (!cookies || !Array.isArray(cookies)) {
        return res.status(400).json({ success: false, message: '无效的Cookie' });
      }

      const SpiderService = require('../services/SpiderService');
      SpiderService.setClientCookies(cookies);
      
      console.log(`[SpiderController] 收到客户端Cookie: ${cookies.length}个`);
      await SpiderTask.addLog(0, 'info', `收到本地客户端Cookie: ${cookies.length}个`);
      
      res.json({ success: true, message: 'Cookie已更新' });
    } catch (error) {
      console.error('接收Cookie失败:', error);
      res.status(500).json({ success: false, message: '接收Cookie失败' });
    }
  }

  static async triggerLogin(req, res) {
    try {
      const SpiderService = require('../services/SpiderService');
      const clientUrl = SpiderService.getClientUrl();
      
      if (!clientUrl) {
        return res.status(400).json({ success: false, message: '本地客户端未连接' });
      }

      const axios = require('axios');
      const response = await axios.post(`${clientUrl}/trigger-login`, {
        auth_code: process.env.CLIENT_AUTH_CODE || 'cnki_spider_2024'
      }, { timeout: 10000 });

      res.json({ success: true, message: '已触发本地客户端' });
    } catch (error) {
      console.error('触发登录失败:', error);
      res.status(500).json({ success: false, message: '触发本地客户端失败' });
    }
  }
}

module.exports = SpiderController;