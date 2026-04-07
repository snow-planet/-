import fs from 'fs'
import path from 'path'

// 简单的手动数据转换脚本

interface CSVRow {
  '院校类别': string
  '院校名称': string
  '所在地区': string
  page: string
  seq: string
  title: string
  url: string
  authors: string
  source: string
  publish_date: string
  database: string
  cited: string
  downloads: string
  cookie_name: string
}

interface School {
  id: string
  name: string
  category: string
  region: string
  paper_count: number
  cited_count: number
  core_paper_count: number
  latest_update: string
}

interface Paper {
  id: string
  school_category: string
  school_name: string
  region: string
  page: number
  seq: number
  title: string
  url: string
  authors: string
  source: string
  publish_date: string
  database: string
  cited: number
  downloads: string
  is_core?: boolean
}

function parseCSVLine(line: string): string[] {
  // 简单解析，处理带换行的引用字段
  const result: string[] = []
  let current = ''
  let inQuotes = false
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    const nextChar = line[i + 1] || ''
    
    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        // 转义的双引号
        current += '"'
        i++
      } else {
        // 引号开始或结束
        inQuotes = !inQuotes
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  
  result.push(current.trim())
  return result
}

function parseCSVContent(content: string): CSVRow[] {
  // 移除BOM头
  const cleanContent = content.replace(/^\uFEFF/, '')
  const lines = cleanContent.split('\n').filter(line => line.trim())
  
  console.log(`总行数: ${lines.length}`)
  if (lines.length < 2) return []
  
  const firstLine = lines[0]
  if (!firstLine) return []
  
  console.log(`表头行: "${firstLine}"`)
  const headers = firstLine.split(',')
  console.log(`表头数量: ${headers.length}`)
  
  const data: CSVRow[] = []
  
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]?.trim()
    if (!line) continue
    
    const values = parseCSVLine(line)
    console.log(`行 ${i}: 值数量=${values.length}, 标题数量=${headers.length}`)
    if (values.length !== headers.length) {
      console.log(`  -> 跳过，值数量不匹配`)
      continue
    }
    
    const row: any = {}
    headers.forEach((header, index) => {
      const value = values[index]
      row[header] = (value || '').trim()
    })
    
    data.push(row as CSVRow)
  }
  
  return data
}

function isCoreJournal(source: string): boolean {
  const coreKeywords = [
    '公安研究', '刑事技术', '公安教育', '警察大学学报',
    '法学', '大学学报', '研究'
  ]
  
  const lowerSource = source.toLowerCase()
  return coreKeywords.some(keyword => 
    lowerSource.includes(keyword.toLowerCase()) && 
    !lowerSource.includes('职业学院')
  )
}

async function convertSingleSchool() {
  console.log('开始转换单个学校的数据...')
  
  // 选择一个学校进行测试
  const downloadsPath = path.join(process.cwd(), '../downloads/schools/中国人民公安大学')
  const csvFile = 'results_all.csv'
  const csvFilePath = path.join(downloadsPath, csvFile)
  
  if (!fs.existsSync(csvFilePath)) {
    console.error(`CSV文件不存在: ${csvFilePath}`)
    return
  }
  
  console.log(`读取文件: ${csvFilePath}`)
  const csvContent = fs.readFileSync(csvFilePath, 'utf-8')
  const csvRows = parseCSVContent(csvContent)
  
  console.log(`解析到 ${csvRows.length} 行数据`)
  
  if (csvRows.length === 0) {
    console.error('没有解析到数据')
    return
  }
  
  // 生成学校数据
  const firstRow = csvRows[0]
  const schoolName = firstRow['院校名称'] || '中国人民公安大学'
  const paperCount = csvRows.length
  const citedCount = csvRows.reduce((sum, paper) => sum + (parseInt(paper.cited) || 0), 0)
  const corePaperCount = csvRows.filter(paper => isCoreJournal(paper.source)).length
  
  const schoolIdMap: Record<string, string> = {
    '中国人民公安大学': '1'
  }
  
  const schoolId = schoolIdMap[schoolName] || schoolName.replace(/\s/g, '_')
  
  const school: School = {
    id: schoolId,
    name: schoolName,
    category: firstRow?.['院校类别'] || '公安部直属院校',
    region: firstRow?.['所在地区'] || '北京',
    paper_count: paperCount,
    cited_count: citedCount,
    core_paper_count: corePaperCount,
    latest_update: new Date().toISOString().split('T')[0] || ''
  }
  
  // 生成论文数据
  const papers = csvRows.slice(0, 20).map((row, index) => ({
    id: `${school.id}_${index + 1}`,
    school_category: row['院校类别'],
    school_name: row['院校名称'],
    region: row['所在地区'],
    page: parseInt(row.page) || 0,
    seq: index + 1,
    title: row.title || '',
    url: row.url || '',
    authors: row.authors || '',
    source: row.source || '',
    publish_date: row.publish_date || '',
    database: row.database || '',
    cited: parseInt(row.cited) || 0,
    downloads: (row.downloads || '').split('\n')[0] || '',
    is_core: isCoreJournal(row.source)
  }))
  
  // 输出到控制台（部分数据）
  console.log('\n=== 学校数据 ===')
  console.log(JSON.stringify(school, null, 2))
  
  console.log('\n=== 前3篇论文数据 ===')
  console.log(JSON.stringify(papers.slice(0, 3), null, 2))
  
  console.log(`\n=== 统计数据 ===`)
  console.log(`总论文数: ${paperCount}`)
  console.log(`总引用数: ${citedCount}`)
  console.log(`核心论文数: ${corePaperCount}`)
  console.log(`核心率: ${((corePaperCount / paperCount) * 100).toFixed(1)}%`)
  
  // 保存到文件
  const outputPath = path.join(process.cwd(), 'src/data/test-spider-data.ts')
  const outputContent = `// 测试爬虫数据 - ${schoolName}
// 生成时间: ${new Date().toLocaleString()}
// 数据源: ${csvFilePath}

export const TEST_SPIDER_SCHOOL = ${JSON.stringify(school, null, 2)}

export const TEST_SPIDER_PAPERS = ${JSON.stringify(papers.slice(0, 10), null, 2)}

export const TEST_SPIDER_STATS = {
  total_papers: ${paperCount},
  total_cited: ${citedCount},
  core_papers: ${corePaperCount},
  latest_update: '${school.latest_update}'
}
`

  fs.writeFileSync(outputPath, outputContent, 'utf-8')
  console.log(`\n数据已保存到: ${outputPath}`)
}

convertSingleSchool().catch(error => {
  console.error('转换数据时出错:', error)
})