const express = require('express');
const router = express.Router();
const multer = require('multer');

const SchoolController = require('../controllers/SchoolController');
const PaperController = require('../controllers/PaperController');
const SpiderController = require('../controllers/SpiderController');

// 配置文件上传
const upload = multer({ 
  dest: 'uploads/',
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB限制
});

// 院校相关路由
router.get('/schools', SchoolController.getAllSchools);
router.get('/schools/search', SchoolController.searchSchools);
router.get('/schools/categories', SchoolController.getCategories);
router.get('/schools/regions', SchoolController.getRegions);
router.get('/schools/paper-counts', SchoolController.getPaperCountBySchool);
router.get('/schools/:id', SchoolController.getSchoolById);
router.get('/schools/:id/papers', SchoolController.getSchoolPapers);
router.get('/schools/:id/stats', SchoolController.getSchoolStats);
router.post('/schools', SchoolController.createSchool);
router.put('/schools/:id', SchoolController.updateSchool);
router.delete('/schools/:id', SchoolController.deleteSchool);

// 论文相关路由
router.get('/papers', PaperController.getAllPapers);
router.get('/papers/top', PaperController.getTopPapers);
router.get('/papers/search', PaperController.searchPapers);
router.get('/papers/stats', PaperController.getStats);
router.get('/papers/yearly-distribution', PaperController.getYearlyDistribution);
router.get('/papers/:id', PaperController.getPaperById);
router.post('/papers', PaperController.createPaper);
router.put('/papers/:id', PaperController.updatePaper);
router.delete('/papers/:id', PaperController.deletePaper);
router.delete('/papers/batch', PaperController.batchDelete);

// 爬虫任务相关路由
router.get('/spider/tasks', SpiderController.getAllTasks);
router.get('/spider/tasks/stats', SpiderController.getTaskStats);
router.get('/spider/tasks/active', SpiderController.getActiveTasks);
router.get('/spider/tasks/:id', SpiderController.getTaskStatus);
router.get('/spider/tasks/:id/logs', SpiderController.getTaskLogs);
router.post('/spider/tasks', SpiderController.createTask);
router.post('/spider/tasks/:id/start', SpiderController.startTask);
router.post('/spider/tasks/:id/stop', SpiderController.stopTask);
router.delete('/spider/tasks/:id', SpiderController.deleteTask);

// 系统相关路由
router.get('/spider/test-python', SpiderController.testPython);

// 本地客户端相关路由
router.get('/spider/client/status', SpiderController.checkClientStatus);
router.post('/spider/cookie', SpiderController.receiveCookie);
router.post('/spider/trigger-login', SpiderController.triggerLogin);

// 数据导入路由
router.post('/import/schools', upload.single('file'), SpiderController.importSchools);
router.post('/import/papers', upload.single('file'), SpiderController.manualImportPapers);

// 健康检查
router.get('/health', (req, res) => {
  res.json({ 
    success: true, 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

module.exports = router;