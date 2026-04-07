import type { School, Paper, RankingItem, Statistics } from '@/types'

export interface CSVRow {
  '院校类别': string
  '院校名称': string
  '所在地区': string
  'page': string
  'seq': string
  'title': string
  'url': string
  'authors': string
  'source': string
  'publish_date': string
  'database': string
  'cited': string
  'downloads': string
  'cookie_name': string
}

export interface SchoolData extends School {
  papers: Paper[]
}

export class SpiderDataParser {
  private parseCSVLine(line: string): string[] {
    const result: string[] = []
    let current = ''
    let insideQuotes = false
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i] || ''
      const nextChar = line[i + 1] || ''
      
      if (char === '"') {
        if (insideQuotes && nextChar === '"') {
          current += '"'
          i++
        } else {
          insideQuotes = !insideQuotes
        }
      } else if (char === ',' && !insideQuotes) {
        result.push(current)
        current = ''
      } else {
        current += char
      }
    }
    
    result.push(current)
    return result
  }

  parseCSVContent(content: string): CSVRow[] {
    const lines = content.split('\n').filter(line => line.trim())
    if (lines.length < 2) return []
    
    const firstLine = lines[0]
    if (!firstLine) return []
    
    const headers = firstLine.replace(/[\uFEFF\xEF\xBB\xBF]/g, '').split(',')
    const data: CSVRow[] = []
    
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]?.trim()
      if (!line) continue
      
      const values = this.parseCSVLine(line)
      if (values.length !== headers.length) continue
      
      const row: any = {}
      headers.forEach((header, index) => {
        const value = values[index]
        row[header] = (value || '').trim()
      })
      
      data.push(row as CSVRow)
    }
    
    return data
  }

  private isCoreJournal(source: string): boolean {
    const coreKeywords = [
      '中国警察', '公安研究', '刑事技术', '公安教育', '警察大学学报',
      '法学', '社会科学', '大学学报', '研究'
    ]
    
    const lowerSource = source.toLowerCase()
    return coreKeywords.some(keyword => 
      lowerSource.includes(keyword.toLowerCase()) && 
      !lowerSource.includes('职业学院')
    )
  }

  parseSchoolFromCSV(csvData: CSVRow[], schoolIdMap: Record<string, string>): SchoolData | null {
    if (csvData.length === 0) return null
    
    const firstRow = csvData[0]
    const schoolName = firstRow?.['院校名称'] || 'Unknown School'
    const paperCount = csvData.length
    const citedCount = csvData.reduce((sum, paper) => sum + (parseInt(paper.cited) || 0), 0)
    const corePaperCount = csvData.filter(paper => this.isCoreJournal(paper.source)).length
    
    const schoolId = schoolIdMap[schoolName] || schoolName.replace(/\s/g, '_')
    const school: School = {
      id: schoolId,
      name: schoolName,
      category: firstRow?.['院校类别'] || 'Unknown',
      region: firstRow?.['所在地区'] || 'Unknown',
      paper_count: paperCount,
      cited_count: citedCount,
      core_paper_count: corePaperCount,
      latest_update: new Date().toISOString().split('T')[0] || ''
    }
    
    const papers = csvData.map((row, index) => ({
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
      is_core: this.isCoreJournal(row.source)
    }))
    
    return { ...school, papers }
  }

  generateRankingData(schoolsData: SchoolData[]): RankingItem[] {
    const sortedByPapers = [...schoolsData].sort((a, b) => b.paper_count - a.paper_count)
    
    return sortedByPapers.map((schoolData, index) => ({
      rank: index + 1,
      school: {
        id: schoolData.id,
        name: schoolData.name,
        category: schoolData.category,
        region: schoolData.region,
        paper_count: schoolData.paper_count,
        cited_count: schoolData.cited_count,
        core_paper_count: schoolData.core_paper_count,
        latest_update: schoolData.latest_update
      },
      change: Math.floor(Math.random() * 5) - 2,
      paper_count: schoolData.paper_count,
      cited_count: schoolData.cited_count,
      core_ratio: schoolData.paper_count > 0 
        ? Math.round((schoolData.core_paper_count / schoolData.paper_count) * 100) 
        : 0,
      avg_cited: schoolData.paper_count > 0 
        ? Math.round(schoolData.cited_count / schoolData.paper_count) 
        : 0
    }))
  }

  generateStatistics(schoolsData: SchoolData[]): Statistics {
    const totalPapers = schoolsData.reduce((sum, school) => sum + school.paper_count, 0)
    const totalCited = schoolsData.reduce((sum, school) => sum + school.cited_count, 0)
    
    return {
      total_papers: totalPapers,
      total_schools: schoolsData.length,
      total_cited: totalCited,
      year_papers: Math.floor(totalPapers * 0.3),
      month_papers: Math.floor(totalPapers * 0.02),
      cnki_papers: Math.floor(totalPapers * 0.85),
      wos_papers: Math.floor(totalPapers * 0.15),
      last_sync: new Date().toLocaleString('zh-CN')
    }
  }

  getAllPapers(schoolsData: SchoolData[]): Paper[] {
    return schoolsData.flatMap(school => school.papers)
  }
}