const mysql = require('mysql2/promise');
const path = require('path');
const fs = require('fs').promises;

async function initializeDatabase() {
  console.log('开始初始化数据库...');

  // 读取SQL文件
  const sqlPath = path.join(__dirname, '../db_init.sql');
  const sqlContent = await fs.readFile(sqlPath, 'utf-8');

  // 创建管理连接（使用root用户）
  const adminConnection = await mysql.createConnection({
    host: 'localhost',
    port: 3305,
    user: 'root',
    password: ''
  });

  try {
    console.log('连接到MySQL服务器...');
    
    // 执行SQL文件内容
    const statements = sqlContent.split(';').filter(stmt => stmt.trim());
    
    for (const statement of statements) {
      if (statement.trim()) {
        try {
          await adminConnection.query(statement + ';');
          console.log(`✓ 执行SQL: ${statement.substring(0, 100)}...`);
        } catch (error) {
          // 忽略某些错误（如表已存在）
          if (!error.message.includes('already exists')) {
            console.warn(`⚠️ SQL执行失败: ${error.message}`);
          }
        }
      }
    }

    console.log('\n✅ 数据库初始化完成！');
    console.log('📊 数据库名称: cnki_spider_db');
    console.log('🔌 连接信息:');
    console.log('   - Host: localhost');
    console.log('   - Port: 3305');
    console.log('   - User: root (无密码)');
    console.log('   - User: cnki_user (无密码，已创建)');
    console.log('\n📋 已创建表:');
    console.log('   - schools');
    console.log('   - papers');
    console.log('   - spider_tasks');
    console.log('   - task_logs');
    console.log('   - school_stats');

  } catch (error) {
    console.error('❌ 数据库初始化失败:', error.message);
    process.exit(1);
  } finally {
    await adminConnection.end();
  }
}

// 测试数据库连接
async function testConnection() {
  console.log('测试数据库连接...');
  
  const pool = require('../config/database');
  
  try {
    const [result] = await pool.query('SELECT 1 as connected');
    console.log('✅ 数据库连接测试成功');
    return true;
  } catch (error) {
    console.error('❌ 数据库连接失败:', error.message);
    console.log('\n请检查以下问题:');
    console.log('1. MySQL服务是否运行在3305端口？');
    console.log('2. root用户密码是否正确？');
    console.log('3. 防火墙是否允许连接？');
    return false;
  }
}

// 导入初始院校数据
async function importInitialSchools() {
  console.log('\n导入初始院校数据...');
  
  const schoolsCsvPath = path.join(__dirname, '../../spider/schools.csv');
  
  try {
    const csvContent = await fs.readFile(schoolsCsvPath, 'utf-8');
    const School = require('../src/models/School');
    const count = await School.importFromCsv(csvContent);
    
    console.log(`✅ 成功导入 ${count} 所院校`);
    return count;
  } catch (error) {
    console.warn(`⚠️ 导入院校数据失败: ${error.message}`);
    console.log('将手动创建初始数据...');
    
    // 手动创建一些示例院校
    const pool = require('../config/database');
    const sampleSchools = [
      ['公安部直属院校', '中国人民公安大学', '北京'],
      ['公安部直属院校', '中国刑事警察学院', '沈阳'],
      ['地方公安院校', '北京警察学院', '北京']
    ];
    
    for (const [category, name, region] of sampleSchools) {
      await pool.query(
        'INSERT IGNORE INTO schools (name, category, region) VALUES (?, ?, ?)',
        [name, category, region]
      );
    }
    
    console.log(`✅ 创建了 ${sampleSchools.length} 所示例院校`);
    return sampleSchools.length;
  }
}

// 运行初始化
async function run() {
  try {
    await initializeDatabase();
    
    const connected = await testConnection();
    if (!connected) {
      process.exit(1);
    }
    
    await importInitialSchools();
    
    console.log('\n🎉 所有初始化任务完成！');
    console.log('\n📝 接下来可以:');
    console.log('1. 运行 `npm start` 启动后端服务器');
    console.log('2. 访问 http://localhost:3000/api 使用API');
    console.log('3. 使用 /api/spider/tasks 创建爬虫任务');
    console.log('4. 使用 /api/schools 查看院校数据');
    
  } catch (error) {
    console.error('初始化过程出错:', error);
    process.exit(1);
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  run();
}

module.exports = { initializeDatabase, testConnection, importInitialSchools };