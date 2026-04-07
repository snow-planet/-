const axios = require('axios');

const API_BASE = 'http://localhost:3000/api';

async function testConnection() {
  try {
    const response = await axios.get(`${API_BASE}/health`);
    console.log('✅ 后端连接成功:', response.data);
    return true;
  } catch (error) {
    console.error('❌ 后端连接失败:', error.message);
    return false;
  }
}

async function getSchools() {
  try {
    const response = await axios.get(`${API_BASE}/schools`);
    if (response.data.success && response.data.data.length > 0) {
      console.log(`📚 获取到 ${response.data.data.length} 所院校`);
      return response.data.data;
    }
    return [];
  } catch (error) {
    console.error('获取院校列表失败:', error.message);
    return [];
  }
}

async function testPythonEnvironment() {
  try {
    const response = await axios.get(`${API_BASE}/spider/test-python`);
    console.log('🐍 Python环境测试结果:', response.data);
    return response.data.success && response.data.data.success;
  } catch (error) {
    console.error('测试Python环境失败:', error.message);
    return false;
  }
}

async function createSpiderTask(schoolId, schoolName) {
  try {
    const response = await axios.post(`${API_BASE}/spider/tasks`, {
      task_type: 'school',
      task_name: `爬取 ${schoolName} 论文`,
      school_id: schoolId,
      max_pages: 3 // 先爬取3页用于测试
    });
    
    if (response.data.success) {
      const taskId = response.data.data.taskId;
      console.log(`📝 创建爬虫任务成功, 任务ID: ${taskId}`);
      return taskId;
    } else {
      console.error('创建任务失败:', response.data.message);
      return null;
    }
  } catch (error) {
    console.error('创建爬虫任务失败:', error.message);
    return null;
  }
}

async function startSpiderTask(taskId) {
  try {
    const response = await axios.post(`${API_BASE}/spider/tasks/${taskId}/start`);
    console.log('🚀 启动爬虫任务结果:', response.data);
    return response.data.success;
  } catch (error) {
    console.error('启动爬虫任务失败:', error.message);
    return false;
  }
}

async function monitorTask(taskId) {
  console.log(`\n📊 监控任务 ${taskId} 状态:`);
  
  for (let i = 0; i < 30; i++) { // 监控30次，每次间隔10秒
    try {
      const response = await axios.get(`${API_BASE}/spider/tasks/${taskId}`);
      const task = response.data.data?.task;
      
      if (task) {
        console.log(`[${new Date().toLocaleTimeString()}] 状态: ${task.status}, 进度: ${task.progress}%`);
        
        if (task.status === 'completed') {
          console.log('🎉 爬虫任务完成!');
          return true;
        } else if (task.status === 'failed') {
          console.log('❌ 爬虫任务失败');
          return false;
        }
      }
      
      // 获取最新日志
      const logsResponse = await axios.get(`${API_BASE}/spider/tasks/${taskId}/logs?limit=3`);
      if (logsResponse.data.success && logsResponse.data.data.length > 0) {
        logsResponse.data.data.forEach(log => {
          console.log(`  [${log.log_level}] ${log.message}`);
        });
      }
      
    } catch (error) {
      console.error('获取任务状态失败:', error.message);
    }
    
    // 等待10秒
    await new Promise(resolve => setTimeout(resolve, 10000));
  }
  
  console.log('⏰ 监控超时');
  return false;
}

async function checkPapers(schoolId) {
  try {
    const response = await axios.get(`${API_BASE}/papers?schoolId=${schoolId}&limit=5`);
    if (response.data.success) {
      const papers = response.data.data;
      console.log(`📄 学校ID ${schoolId} 有 ${papers.length} 篇论文`);
      if (papers.length > 0) {
        console.log('最新论文:');
        papers.slice(0, 3).forEach(paper => {
          console.log(`  - ${paper.title}`);
        });
      }
      return papers.length;
    }
    return 0;
  } catch (error) {
    console.error('检查论文失败:', error.message);
    return 0;
  }
}

async function main() {
  console.log('='.repeat(50));
  console.log('开始运行爬虫任务');
  console.log('='.repeat(50));
  
  // 1. 测试连接
  if (!await testConnection()) {
    console.log('请先启动后端服务器: npm start');
    return;
  }
  
  // 2. 测试Python环境
  if (!await testPythonEnvironment()) {
    console.log('Python环境可能有问题，但继续尝试...');
  }
  
  // 3. 获取学校列表
  const schools = await getSchools();
  if (schools.length === 0) {
    console.log('没有找到院校数据');
    return;
  }
  
  // 选择第一所学校（中国人民公安大学）
  const targetSchool = schools.find(s => s.name.includes('公安大学')) || schools[0];
  console.log(`🎯 选择目标院校: ${targetSchool.name} (ID: ${targetSchool.id})`);
  
  // 4. 检查现有论文
  const existingPapers = await checkPapers(targetSchool.id);
  if (existingPapers > 0) {
    console.log(`学校已有 ${existingPapers} 篇论文，继续测试爬虫...`);
  }
  
  // 5. 创建爬虫任务
  const taskId = await createSpiderTask(targetSchool.id, targetSchool.name);
  if (!taskId) {
    console.log('创建任务失败，退出');
    return;
  }
  
  // 6. 启动爬虫任务
  if (!await startSpiderTask(taskId)) {
    console.log('启动任务失败，退出');
    return;
  }
  
  // 7. 监控任务进度
  console.log('\n⏳ 开始监控爬虫任务进度...');
  const success = await monitorTask(taskId);
  
  // 8. 检查抓取结果
  if (success) {
    console.log('\n✅ 爬虫任务执行完成，检查数据...');
    // 等待几秒让数据导入完成
    await new Promise(resolve => setTimeout(resolve, 5000));
    const newPapersCount = await checkPapers(targetSchool.id);
    console.log(`📊 爬取后论文总数: ${newPapersCount}`);
    
    if (newPapersCount > existingPapers) {
      console.log(`🎉 成功爬取 ${newPapersCount - existingPapers} 篇新论文!`);
    } else {
      console.log('⚠️  未发现新论文，可能已存在或爬取失败');
    }
  }
  
  console.log('\n='.repeat(50));
  console.log('爬虫任务执行完毕');
  console.log('='.repeat(50));
  
  // 显示API使用方法
  console.log('\n🔗 API端点:');
  console.log(`  - 院校列表: ${API_BASE}/schools`);
  console.log(`  - 论文列表: ${API_BASE}/papers`);
  console.log(`  - 爬虫任务: ${API_BASE}/spider/tasks`);
  console.log(`  - 任务详情: ${API_BASE}/spider/tasks/${taskId}`);
}

// 运行主函数
main().catch(error => {
  console.error('脚本执行失败:', error);
});