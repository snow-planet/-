const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const mysql = require('mysql2/promise');

// 数据库配置
const pool = mysql.createPool({
  host: 'localhost',
  port: 3305,
  user: 'root',
  password: '',
  database: 'cnki_spider_db',
  charset: 'utf8mb4'
});

// CSV文件目录
const DATA_DIR = path.join(__dirname, '../../downloads/schools');

async function getSchoolNameToIdMap() {
  const [rows] = await pool.query('SELECT id, name FROM schools');
  const map = {};
  for (const row of rows) {
    map[row.name] = row.id;
  }
  return map;
}

async function importSchoolPapers(schoolName, csvFilePath, schoolId) {
  const papers = [];
  let rowCount = 0;
  
  return new Promise((resolve, reject) => {
    fs.createReadStream(csvFilePath)
      .pipe(csv())
      .on('data', (row) => {
        rowCount++;
        try {
          // 解析CSV数据
          const paper = {
            school_id: schoolId,
            title: row.title?.trim() || '',
            authors: row.authors?.trim() || '',
            source: row.source?.trim() || '',
            publish_date: row.publish_date?.trim() || '',
            database_name: row.database_name?.trim() || row.database?.trim() || '',
            cited_count: parseInt(row.cited?.trim() || row.cited_count?.trim() || '0') || 0,
            download_count: parseInt(row.downloads?.trim() || row.download_count?.trim() || '0') || 0,
            paper_url: row.url?.trim() || row.paper_url?.trim() || '',
            cookie_name: row.cookie_name?.trim() || '',
            crawl_page: parseInt(row.page?.trim() || '1') || 1,
            crawl_seq: parseInt(row.seq?.trim() || '0') || 0
          };
          
          // 清理标题中的换行符
          paper.title = paper.title.replace(/[\r\n]+/g, ' ');
          
          // 添加到列表
          papers.push(paper);
          
          // 批量插入，每100条插入一次
          if (papers.length >= 100) {
            const batch = [...papers];
            papers.length = 0; // 清空数组
            
            insertBatch(batch, schoolName).catch(err => {
              console.error(`批量插入失败: ${err.message}`);
            });
          }
        } catch (error) {
          console.error(`解析行 ${rowCount} 失败: ${error.message}`);
        }
      })
      .on('end', async () => {
        try {
          // 插入剩余的论文
          if (papers.length > 0) {
            await insertBatch(papers, schoolName);
          }
          
          console.log(`✅ ${schoolName}: 处理了 ${rowCount} 行数据`);
          resolve(rowCount);
        } catch (error) {
          reject(error);
        }
      })
      .on('error', (error) => {
        reject(error);
      });
  });
}

async function insertBatch(papers, schoolName) {
  if (papers.length === 0) return;
  
  const placeholders = papers.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(',');
  const values = [];
  
  for (const paper of papers) {
    values.push(
      paper.school_id,
      paper.title,
      paper.authors,
      paper.source,
      paper.publish_date,
      paper.database_name,
      paper.cited_count,
      paper.download_count,
      paper.paper_url,
      paper.cookie_name,
      paper.crawl_page,
      paper.crawl_seq
    );
  }
  
  const sql = `INSERT INTO papers (
    school_id, title, authors, source, publish_date,
    database_name, cited_count, download_count, paper_url,
    cookie_name, crawl_page, crawl_seq
  ) VALUES ${placeholders}`;
  
  try {
    const [result] = await pool.query(sql, values);
    console.log(`  ${schoolName}: 插入 ${result.affectedRows} 条记录`);
  } catch (error) {
    // 如果是重复论文，忽略错误
    if (error.code === 'ER_DUP_ENTRY' || error.message.includes('Duplicate entry')) {
      console.log(`  ${schoolName}: 跳过 ${papers.length} 条重复记录`);
    } else {
      throw error;
    }
  }
}

async function importAllData() {
  console.log('开始导入已有爬虫数据...');
  console.log(`数据目录: ${DATA_DIR}`);
  
  // 检查目录是否存在
  if (!fs.existsSync(DATA_DIR)) {
    console.error(`❌ 数据目录不存在: ${DATA_DIR}`);
    console.log('请确保spider/downloads目录包含已爬取的数据');
    return;
  }
  
  try {
    // 获取学校映射
    console.log('📚 获取学校映射...');
    const schoolMap = await getSchoolNameToIdMap();
    console.log(`找到 ${Object.keys(schoolMap).length} 所学校`);
    
    // 查找所有CSV文件
    console.log('\n🔍 查找CSV文件...');
    const csvFiles = [];
    
    const schoolDirs = fs.readdirSync(DATA_DIR, { withFileTypes: true });
    
    for (const dir of schoolDirs) {
      if (dir.isDirectory()) {
        const csvPath = path.join(DATA_DIR, dir.name, 'results_all.csv');
        if (fs.existsSync(csvPath)) {
          csvFiles.push({
            schoolName: dir.name,
            filePath: csvPath
          });
        }
      }
    }
    
    console.log(`找到 ${csvFiles.length} 个学校的CSV文件`);
    
    if (csvFiles.length === 0) {
      console.log('未找到CSV文件');
      return;
    }
    
    let totalImported = 0;
    let processedSchools = 0;
    
    // 导入每个学校的论文
    for (const csvFile of csvFiles) {
      const { schoolName, filePath } = csvFile;
      
      // 查找学校ID
      let schoolId = schoolMap[schoolName];
      
      if (!schoolId) {
        // 尝试模糊匹配
        for (const [dbName, id] of Object.entries(schoolMap)) {
          if (dbName.includes(schoolName) || schoolName.includes(dbName)) {
            schoolId = id;
            console.log(`⚠️  模糊匹配: ${schoolName} -> ${dbName}`);
            break;
          }
        }
      }
      
      if (!schoolId) {
        console.log(`❌ 找不到学校对应的ID: ${schoolName}`);
        continue;
      }
      
      try {
        console.log(`\n📄 导入: ${schoolName} (ID: ${schoolId})`);
        console.log(`   文件: ${filePath}`);
        
        const count = await importSchoolPapers(schoolName, filePath, schoolId);
        totalImported += count;
        processedSchools++;
        
      } catch (error) {
        console.error(`❌ 导入 ${schoolName} 失败: ${error.message}`);
        console.error(`   错误详情: ${error.stack}`);
      }
    }
    
    console.log('\n='.repeat(50));
    console.log('🎉 导入完成!');
    console.log(`✅ 成功导入 ${processedSchools}/${csvFiles.length} 所学校的数据`);
    
    // 统计论文总数
    const [[result]] = await pool.query('SELECT COUNT(*) as total FROM papers');
    console.log(`📊 数据库中共有 ${result.total} 篇论文`);
    
    // 显示统计信息
    const [[schoolStats]] = await pool.query(`
      SELECT s.name, COUNT(p.id) as paper_count
      FROM schools s
      LEFT JOIN papers p ON s.id = p.school_id
      GROUP BY s.id
      ORDER BY paper_count DESC
      LIMIT 10
    `);
    
    console.log('\n🏆 论文数量排名 (前10):');
    for (const stat of schoolStats) {
      console.log(`  ${stat.name}: ${stat.paper_count} 篇`);
    }
    
  } catch (error) {
    console.error('❌ 导入过程出错:', error);
    console.error('错误堆栈:', error.stack);
  } finally {
    await pool.end();
  }
}

// 运行导入
if (require.main === module) {
  importAllData().catch(error => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
}

module.exports = { importAllData };