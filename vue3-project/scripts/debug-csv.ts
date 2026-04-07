import fs from 'fs'
import path from 'path'

const filePath = path.join(process.cwd(), '../downloads/schools/中国人民公安大学/results_all.csv')
const content = fs.readFileSync(filePath, 'utf-8')

// 移除BOM头
const cleanContent = content.replace(/^\uFEFF/, '')

// 查看前10行
const lines = cleanContent.split('\n')
console.log('总行数:', lines.length)
console.log('\n=== 前10行 ===')

for (let i = 0; i < Math.min(10, lines.length); i++) {
  console.log(`行 ${i}: "${lines[i].substring(0, 200)}..."`)
}

// 查看第一个完整记录（从行1到可能的多行）
console.log('\n=== 分析第一个记录 ===')
let recordStart = 1
let recordLines: string[] = []
let inRecord = false

for (let i = 1; i < Math.min(20, lines.length); i++) {
  const line = lines[i]
  console.log(`行 ${i}: 长度=${line.length}, 内容="${line.substring(0, 100)}..."`)
  
  // 简单判断是否为新记录的开始
  const fieldCount = line.split(',').length
  console.log(`  字段数: ${fieldCount}`)
  
  if (fieldCount >= 14 && !inRecord) {
    console.log(`  可能是新记录开始`)
    recordLines = [line]
    inRecord = true
  } else if (inRecord && fieldCount < 14) {
    recordLines.push(line)
    console.log(`  追加到记录`)
  }
  
  // 如果已经有13-14个字段，尝试解析
  const allRecordContent = recordLines.join(' ')
  const parsedFields = parseLine(allRecordContent)
  console.log(`  解析后字段数: ${parsedFields.length}`)
  
  if (parsedFields.length >= 13) {
    console.log(`找到完整记录!`)
    console.log('字段:')
    parsedFields.forEach((field, idx) => {
      console.log(`  ${idx + 1}: "${field.substring(0, 80)}${field.length > 80 ? '...' : ''}"`)
    })
    break
  }
}

function parseLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    const nextChar = line[i + 1] || ''
    
    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"'
        i++
      } else {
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