import fs from 'fs'
import path from 'path'
import { SpiderDataParser, type SchoolData } from '../src/utils/data-parser'

async function main() {
  console.log('开始从爬虫数据生成真实数据...')
  
  // 配置路径
  const downloadsPath = path.join(__dirname, '../../downloads/schools')
  const outputPath = path.join(__dirname, '../src/data/real-data.ts')
  
  // 检查目录是否存在
  if (!fs.existsSync(downloadsPath)) {
    console.error(`爬虫数据目录不存在: ${downloadsPath}`)
    console.log('请确保爬虫数据在正确位置: C:/Users/xueyi/Desktop/项目/downloads/schools')
    return
  }

  const parser = new SpiderDataParser()
  
  // 读取所有学校目录
  const schoolDirs = fs.readdirSync(downloadsPath).filter(dir => {
    const dirPath = path.join(downloadsPath, dir)
    return fs.statSync(dirPath).isDirectory()
  })

  console.log(`找到 ${schoolDirs.length} 个学校的爬虫数据`)
  
  const allSchoolData = []
  
  for (const schoolDir of schoolDirs) {
    console.log(`处理学校: ${schoolDir}`)
    
    // 查找CSV文件
    const schoolPath = path.join(downloadsPath, schoolDir)
    const csvFiles = fs.readdirSync(schoolPath).filter(file => 
      file.endsWith('.csv') && file.includes('results')
    )
    
    if (csvFiles.length === 0) {
      console.warn(`学校 ${schoolDir} 没有CSV文件`)
      continue
    }
    
    const csvFilePath = path.join(schoolPath, csvFiles[0])
    const csvContent = fs.readFileSync(csvFilePath, 'utf-8')
    const csvRows = parser.parseCSVContent(csvContent)
    
    if (csvRows.length === 0) {
      console.warn(`学校 ${schoolDir} 的CSV数据为空`)
      continue
    }
    
    // 学校ID映射
    const schoolIdMap = {
      '中国人民公安大学': '1',
      '中国刑事警察学院': '2',
      '中国人民警察大学': '3',
      // 可以添加更多映射
    }
    
    const schoolData = parser.parseSchoolFromCSV(csvRows, schoolIdMap)
    if (schoolData) {
      allSchoolData.push(schoolData)
    }
  }
  
  console.log(`成功处理 ${allSchoolData.length} 个学校的数据`)
  
  if (allSchoolData.length === 0) {
    console.error('没有成功处理任何学校数据，生成失败')
    return
  }
  
  // 生成数据
  const rankings = parser.generateRankingData(allSchoolData)
  const statistics = parser.generateStatistics(allSchoolData)
  const allPapers = parser.getAllPapers(allSchoolData)
  
  // 准备输出内容
  const outputContent = `
// 自动生成的爬虫真实数据
// 生成时间: ${new Date().toLocaleString()}
// 数据源: C:/Users/xueyi/Desktop/项目/downloads/schools
// 包含学校: ${allSchoolData.length}

import type { School, Paper, RankingItem, Statistics } from '@/types'

export const REAL_SCHOOLS: School[] = ${JSON.stringify(allSchoolData.map(s => ({
    id: s.id,
    name: s.name,
    category: s.category,
    region: s.region,
    paper_count: s.paper_count,
    cited_count: s.cited_count,
    core_paper_count: s.core_paper_count,
    latest_update: s.latest_update
  })), null, 2)}

export const REAL_PAPERS: Paper[] = ${JSON.stringify(allPapers, null, 2)}

export const REAL_RANKINGS: RankingItem[] = ${JSON.stringify(rankings, null, 2)}

export const REAL_STATISTICS: Statistics = ${JSON.stringify(statistics, null, 2)}

// 数据汇总信息
export const REAL_DATA_INFO = {
  total_schools: ${allSchoolData.length},
  total_papers: ${statistics.total_papers},
  total_cited: ${statistics.total_cited},
  last_updated: '${new Date().toISOString()}'
}
`

  // 写入文件
  fs.writeFileSync(outputPath, outputContent, 'utf-8')
  
  console.log(`数据已生成到: ${outputPath}`)
  console.log('数据统计:')
  console.log(`- 学校数量: ${allSchoolData.length}`)
  console.log(`- 论文总数: ${statistics.total_papers}`)
  console.log(`- 总引用数: ${statistics.total_cited}`)
  console.log(`- 核心论文: ${allSchoolData.reduce((sum, s) => sum + s.core_paper_count, 0)}`)
  
  // 生成一个简化的测试数据文件（便于开发）
  const testDataPath = path.join(__dirname, '../src/data/test-real-data.ts')
  const testOutput = `
// 简化版真实数据（用于开发测试）
// 包含前3个学校的数据

import type { School, Paper, RankingItem, Statistics } from '@/types'

export const TEST_REAL_SCHOOLS: School[] = ${JSON.stringify(allSchoolData.slice(0, 3).map(s => ({
    id: s.id,
    name: s.name,
    category: s.category,
    region: s.region,
    paper_count: s.paper_count,
    cited_count: s.cited_count,
    core_paper_count: s.core_paper_count,
    latest_update: s.latest_update
  })), null, 2)}

export const TEST_REAL_PAPERS: Paper[] = ${JSON.stringify(allPapers.slice(0, 50), null, 2)}

export const TEST_REAL_RANKINGS: RankingItem[] = ${JSON.stringify(rankings.slice(0, 3), null, 2)}

export const TEST_REAL_STATISTICS: Statistics = {
  total_papers: ${allPapers.slice(0, 50).length},
  total_schools: 3,
  total_cited: ${allPapers.slice(0, 50).reduce((sum, p) => sum + p.cited, 0)},
  year_papers: ${Math.floor(allPapers.slice(0, 50).length * 0.3)},
  month_papers: ${Math.floor(allPapers.slice(0, 50).length * 0.02)},
  cnki_papers: ${Math.floor(allPapers.slice(0, 50).length * 0.85)},
  wos_papers: ${Math.floor(allPapers.slice(0, 50).length * 0.15)},
  last_sync: '${new Date().toLocaleString('zh-CN')}'
}
`

  fs.writeFileSync(testDataPath, testOutput, 'utf-8')
  console.log(`测试数据已生成到: ${testDataPath}`)
}

main().catch(error => {
  console.error('生成数据时出错:', error)
  process.exit(1)
})