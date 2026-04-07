<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { realDataService } from '@/data/real-data-service'
import { apiClient } from '@/api/client'

const DEFAULT_SCHOOL_ID = '12' // 广西警察学院

// 主要数据源
const rankingData = ref<any[]>([])  // 包含学校排名信息
const papersData = ref<any[]>([])   // 论文数据
const statisticsData = ref<any>({}) // 全局统计数据
const loading = ref(true)
const error = ref('')

// 当前选中学校
const focusSchoolId = ref(DEFAULT_SCHOOL_ID)

// 论文年份分布数据（从真实API获取）
const yearlyDistribution = ref<any[]>([])

// 加载数据
const refreshData = async () => {
  loading.value = true
  error.value = ''
  try {
    console.log('🔄 开始加载对比分析数据...')
    const data = await realDataService.getData()
    
    rankingData.value = data.rankings || []
    papersData.value = data.papers || []
    statisticsData.value = data.statistics || {}
    
    console.log('✅ 数据加载完成:', {
      排名数量: rankingData.value.length,
      论文数量: papersData.value.length,
      统计数据: statisticsData.value
    })
    
    // 显示排名数据样例
    if (rankingData.value.length > 0) {
      console.log('📊 排名数据样例（前5个）:', rankingData.value.slice(0, 5).map(r => ({
        排名: r.rank,
        学校: r.school?.name,
        ID: r.school?.id,
        论文数: r.paper_count,
        被引数: r.cited_count
      })))
    }
    
    // 显示论文样例
    if (papersData.value.length > 0) {
      console.log('📄 论文数据样例（前3个）:', papersData.value.slice(0, 3).map(p => ({
        标题: p.title?.substring(0, 30) + '...',
        学校: p.school_name,
        学校ID: p.school_id,
        来源: p.source
      })))
    }
    
    // 检查默认学校是否存在，如果不存在则选择第一个
    if (rankingData.value.length > 0) {
      const hasDefaultSchool = rankingData.value.some(r => String(r.school?.id) === DEFAULT_SCHOOL_ID)
      if (hasDefaultSchool) {
        focusSchoolId.value = DEFAULT_SCHOOL_ID
        console.log(`✅ 设置为默认学校: 广西警察学院 (ID: ${DEFAULT_SCHOOL_ID})`)
      } else {
        const firstSchool = rankingData.value[0].school
        if (firstSchool && firstSchool.id) {
          focusSchoolId.value = String(firstSchool.id)
          console.log(`⚠️  广西警察学院(ID:${DEFAULT_SCHOOL_ID})不存在，使用: ${firstSchool.name} (ID: ${firstSchool.id})`)
        }
      }
    }
    
  } catch (e) {
    console.error('❌ 加载数据失败:', e)
    error.value = e instanceof Error ? e.message : '加载数据失败'
  } finally {
    loading.value = false
  }
}

// 监听学校ID变化
watch(focusSchoolId, (newId) => {
  console.log('🏫 学校切换:', { 
    新学校ID: newId,
    当前学校: focusSchool.value?.name,
    排名数据: focusRanking.value 
  })
  loadYearlyDistribution(newId)
})

// 核心计算属性
const focusRanking = computed(() => {
  return rankingData.value.find((r) => String(r.school?.id) === String(focusSchoolId.value))
})

const focusSchool = computed(() => {
  return focusRanking.value?.school || null
})

// 匹配本校论文（简化匹配逻辑）
const mySchoolPapers = computed(() => {
  if (!focusSchool.value) return []
  if (papersData.value.length === 0) return []
  
  const schoolId = focusSchool.value.id
  const schoolName = focusSchool.value.name
  
  console.log(`🔍 查找 ${schoolName} (ID: ${schoolId}) 的论文...`)
  
  // 1. 优先使用ID匹配
  if (schoolId) {
    const idMatches = papersData.value.filter(p => p.school_id && String(p.school_id) === String(schoolId))
    if (idMatches.length > 0) {
      console.log(`✅ 通过ID匹配到 ${idMatches.length} 篇论文`)
      return idMatches
    }
  }
  
  // 2. 名称匹配（去除空格）
  const nameMatches = papersData.value.filter(p => {
    const pName = (p.school_name || '').trim()
    const sName = (schoolName || '').trim()
    return pName === sName
  })
  
  if (nameMatches.length > 0) {
    console.log(`✅ 通过名称匹配到 ${nameMatches.length} 篇论文`)
    return nameMatches
  }
  
  // 3. 名称包含匹配（宽松）
  const looseMatches = papersData.value.filter(p => {
    const pName = (p.school_name || '').toLowerCase().replace(/\s+/g, '')
    const sName = (schoolName || '').toLowerCase().replace(/\s+/g, '')
    return pName.includes(sName) || sName.includes(pName)
  })
  
  if (looseMatches.length > 0) {
    console.log(`✅ 通过宽松匹配到 ${looseMatches.length} 篇论文`)
    return looseMatches
  }
  
  console.log(`❌ 未找到 ${schoolName} 的论文`)
  return []
})

// 模块1: 基础统计卡片数据
const schoolStats = computed(() => {
  if (!focusRanking.value) return null
  
  return {
    排名: focusRanking.value.rank || '未排名',
    论文总数: focusRanking.value.paper_count || 0,
    被引总数: focusRanking.value.cited_count || 0,
    篇均被引: focusRanking.value.avg_cited ? focusRanking.value.avg_cited.toFixed(2) : '0.00',
    本校论文: mySchoolPapers.value.length
  }
})

// 模块2: 论文年份分布（使用真实API数据）
const paperYearDistribution = computed(() => {
  if (yearlyDistribution.value.length === 0) return []
  
  return yearlyDistribution.value.map(item => ({
    year: String(item.year),
    count: item.paper_count || 0,
    citations: item.total_cited || 0
  }))
})

const chartMaxCount = computed(() => {
  if (paperYearDistribution.value.length === 0) return 100
  const maxCount = Math.max(...paperYearDistribution.value.map(d => d.count))
  return Math.max(maxCount * 1.2, 100)
})

const chartMaxCitations = computed(() => {
  if (paperYearDistribution.value.length === 0) return 100
  const maxCitations = Math.max(...paperYearDistribution.value.map(d => d.citations))
  return Math.max(maxCitations * 1.2, 100)
})

// 加载年份分布数据
async function loadYearlyDistribution(schoolId: string) {
  try {
    console.log('🔄 加载年份分布, schoolId:', schoolId)
    const response = await apiClient.getYearlyDistribution(parseInt(schoolId))
    console.log('📡 API原始响应:', response)
    
    let data = null
    if (response.data?.success) {
      data = response.data.data
    } else if (response.data) {
      data = response.data
    }
    
    if (data && Array.isArray(data)) {
      yearlyDistribution.value = data
      console.log('📊 年份分布数据:', yearlyDistribution.value)
    } else {
      console.warn('⚠️ 年份分布数据格式不正确:', data)
    }
  } catch (e) {
    console.error('加载年份分布失败:', e)
  }
}

// 模块3: 期刊来源统计
const journalStats = computed(() => {
  const sourceCount: Record<string, number> = {}
  
  mySchoolPapers.value.forEach(paper => {
    const source = paper.source || '未知来源'
    let cleanSource = source
    if (source.length > 25) {
      cleanSource = source.substring(0, 23) + '...'
    }
    sourceCount[cleanSource] = (sourceCount[cleanSource] || 0) + 1
  })
  
  return Object.entries(sourceCount)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }))
})

// 模块4: 最新论文列表（最新5篇）
const latestPapers = computed(() => {
  // 按日期排序（最新的在前）
  return mySchoolPapers.value
    .sort((a, b) => {
      const dateA = a.publish_date ? new Date(a.publish_date).getTime() : 0
      const dateB = b.publish_date ? new Date(b.publish_date).getTime() : 0
      return dateB - dateA
    })
    .slice(0, 5)
    .map(paper => ({
      id: paper.id,
      title: paper.title || '无标题',
      source: paper.source || '未知来源',
      year: paper.publish_date || '未知',
      cited: paper.cited_count || 0,
      url: paper.url || ''
    }))
})

// 模块5: 学校对比数据（显示排名相近的3所学校用于对比）
const comparableSchools = computed(() => {
  if (!focusRanking.value || rankingData.value.length < 2) return []
  
  const currentRank = focusRanking.value.rank || 999
  const currentId = focusSchoolId.value
  
  // 获取排名相近的学校（排除自己）
  return rankingData.value
    .filter(r => r.school && String(r.school.id) !== String(currentId))
    .sort((a, b) => {
      // 按与当前学校排名的差距排序
      const diffA = Math.abs((a.rank || 999) - currentRank)
      const diffB = Math.abs((b.rank || 999) - currentRank)
      return diffA - diffB
    })
    .slice(0, 3)
    .map(r => ({
      id: r.school.id,
      name: r.school.name,
      rank: r.rank || '未排名',
      paperCount: r.paper_count || 0,
      citedCount: r.cited_count || 0,
      isHigher: (r.rank || 999) < currentRank, // 排名数字越小越好
      rankDiff: Math.abs((r.rank || 999) - currentRank)
    }))
})

// 调试函数

// 页面加载时初始化数据
onMounted(async () => {
  console.log('🚀 对比分析页面加载...')
  await refreshData()
  await loadYearlyDistribution(focusSchoolId.value)
})

</script>

<template>
  <div class="page-container">
    

    <main class="main-content">
      <!-- 页面标题 -->
      <div class="page-header">
        <div class="header-left">
          <h2 class="page-title">院校学术画像</h2>
          <p class="page-desc">多维度分析本校学术发展态势</p>
        </div>
        <div class="header-controls">
          <div class="select-wrapper">
            <select v-model="focusSchoolId" class="custom-select">
              <option v-for="school in rankingData" :key="school.school.id" :value="String(school.school.id)">
                {{ school.school.name }}
              </option>
            </select>
            <div class="select-arrow">
              <svg viewBox="0 0 20 20">
                <path
                  d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                />
              </svg>
            </div>
</div>

      </div>
      </div>

<!-- 基础统计卡片 -->
      <div v-if="loading" class="loading-state">
        <div class="loading-spinner"></div>
        <p>加载中...</p>
      </div>

      <div v-else-if="error" class="error-state">
        <p>⚠️ {{ error }}</p>
      </div>

      <div v-else class="stats-cards">
        <!-- 模块1: 基础统计卡片 -->
        <div class="stats-card">
          <div class="stats-icon stats-icon-rank"></div>
          <div class="stats-content">
            <div class="stats-value">{{ schoolStats?.排名 || '未排名' }}</div>
            <div class="stats-label">全国排名</div>
          </div>
        </div>

        <div class="stats-card">
          <div class="stats-icon stats-icon-paper"></div>
          <div class="stats-content">
            <div class="stats-value">{{ schoolStats?.论文总数 || 0 }}</div>
            <div class="stats-label">论文总数</div>
          </div>
        </div>

        <div class="stats-card">
          <div class="stats-icon stats-icon-cite"></div>
          <div class="stats-content">
            <div class="stats-value">{{ schoolStats?.被引总数 || 0 }}</div>
            <div class="stats-label">总被引</div>
          </div>
        </div>

        <div class="stats-card">
          <div class="stats-icon stats-icon-avg"></div>
          <div class="stats-content">
            <div class="stats-value">{{ schoolStats?.篇均被引 || '0.00' }}</div>
            <div class="stats-label">篇均被引</div>
          </div>
        </div>

        <div class="stats-card">
          <div class="stats-icon stats-icon-matches"></div>
          <div class="stats-content">
            <div class="stats-value">{{ schoolStats?.本校论文 || 0 }}</div>
            <div class="stats-label">匹配论文</div>
          </div>
        </div>
      </div>

      <!-- 模块布局 -->
      <div class="module-grid">
        <!-- 左侧第一列 -->
        <div class="grid-column">
          <!-- 模块2: 论文年份分布 -->
          <div class="module module-year">
            <div class="module-header">
              <h3 class="module-title">论文年份分布</h3>
              <div class="module-subtitle">{{ paperYearDistribution.length }} 个年份统计数据</div>
            </div>
            <div class="year-distribution-chart">
              <div v-if="paperYearDistribution.length === 0" class="empty-tip">暂无年份分布数据</div>
              <div v-else class="chart-container">
                <!-- Y轴标签 -->
                <div class="chart-y-axis">
                  <div class="y-label" :style="{ bottom: '100%' }">{{ chartMaxCount }}</div>
                  <div class="y-label" :style="{ bottom: '50%' }">{{ Math.round(chartMaxCount / 2) }}</div>
                  <div class="y-label" :style="{ bottom: '0%' }">0</div>
                </div>
                <!-- 图表区域 -->
                <div class="chart-area">
                  <!-- 条形图 - 发文量 -->
                  <div class="bars-container">
                    <div v-for="item in paperYearDistribution" :key="'bar-' + item.year" class="bar-wrapper">
                      <div class="bar" :style="{ height: (item.count / chartMaxCount * 100) + '%' }">
                        <span class="bar-value">{{ item.count }}</span>
                      </div>
                      <div class="bar-tooltip">
                        <span class="tooltip-year">{{ item.year }}年</span>
                        <span>发文量: {{ item.count }}</span>
                        <span>被引量: {{ item.citations }}</span>
                      </div>
                    </div>
                  </div>
                  <!-- 折线图 - 被引量 -->
                  <div class="line-container">
                    <svg class="line-chart" :viewBox="`0 0 ${paperYearDistribution.length * 60} 120`" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id="lineGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" stop-color="#52c41a" stop-opacity="0.3" />
                          <stop offset="100%" stop-color="#52c41a" stop-opacity="0" />
                        </linearGradient>
                      </defs>
                      <!-- 面积填充 -->
                      <path 
                        :d="`M 0 120 ${paperYearDistribution.map((item, i) => `L ${i * 60 + 30} ${120 - (item.citations / chartMaxCitations * 100)}`).join(' ')} L ${(paperYearDistribution.length - 1) * 60 + 30} 120 Z`" 
                        fill="url(#lineGradient)"
                      />
                      <!-- 折线 -->
                      <path 
                        :d="paperYearDistribution.map((item, i) => `${i === 0 ? 'M' : 'L'} ${i * 60 + 30} ${120 - (item.citations / chartMaxCitations * 100)}`).join(' ')" 
                        fill="none" 
                        stroke="#52c41a" 
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                      <!-- 数据点 -->
                      <circle 
                        v-for="(item, i) in paperYearDistribution" 
                        :key="'dot-' + item.year"
                        :cx="i * 60 + 30" 
                        :cy="120 - (item.citations / chartMaxCitations * 100)" 
                        r="4" 
                        fill="#52c41a"
                      />
                    </svg>
                  </div>
                </div>
                <!-- X轴标签 -->
                <div class="chart-x-axis">
                  <div v-for="item in paperYearDistribution" :key="'x-' + item.year" class="x-label">{{ item.year }}</div>
                </div>
                <!-- 图例 -->
                <div class="chart-legend">
                  <div class="legend-item">
                    <div class="legend-color legend-bar"></div>
                    <span>发文量</span>
                  </div>
                  <div class="legend-item">
                    <div class="legend-color legend-line"></div>
                    <span>被引量</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 模块4: 最新论文列表 -->
          <div class="module module-papers">
            <div class="module-header">
              <h3 class="module-title">最新论文列表</h3>
              <div class="module-subtitle">最新 {{ latestPapers.length }} 篇论文（共 {{ mySchoolPapers.length }} 篇）</div>
            </div>
            <div class="papers-list">
              <div v-if="latestPapers.length === 0" class="empty-tip">暂无最新论文数据</div>
              <div v-else class="papers-scroll">
                <div v-for="paper in latestPapers" :key="paper.id" class="paper-item" :class="{ 'has-link': paper.url }" @click="paper.url && window.open(paper.url, '_blank')">
                  <div class="paper-title">{{ paper.title }}</div>
                  <div class="paper-meta">
                    <span class="meta-source">{{ paper.source }}</span>
                    <span class="meta-year">{{ paper.year }}</span>
                    <span class="meta-cited">{{ paper.cited }} 引用</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 右侧第一列 -->
        <div class="grid-column">
          <!-- 模块3: 期刊来源统计 -->
          <div class="module module-journal">
            <div class="module-header">
              <h3 class="module-title">期刊来源统计</h3>
              <div class="module-subtitle">共 {{ journalStats.length }} 个来源期刊</div>
            </div>
            <div class="journal-list">
              <div v-if="journalStats.length === 0" class="empty-tip">暂无期刊来源数据</div>
              <div v-else>
                <div v-for="(journal, idx) in journalStats" :key="journal.name" class="journal-item">
                  <div class="journal-header">
                    <span class="journal-rank">{{ idx + 1 }}</span>
                    <span class="journal-name">{{ journal.name }}</span>
                  </div>
                  <div class="journal-stats">
                    <div class="journal-bar">
                      <div class="bar" :style="{ width: Math.min(journal.count * 15, 100) + '%' }"></div>
                    </div>
                    <div class="journal-count">{{ journal.count }} 篇</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 模块5: 学校对比数据 -->
          <div class="module module-compare">
            <div class="module-header">
              <h3 class="module-title">学校对比分析</h3>
              <div class="module-subtitle">排名相近的 {{ comparableSchools.length }} 所学校</div>
            </div>
            <div class="schools-compare">
              <div v-if="comparableSchools.length === 0" class="empty-tip">暂无对比学校数据</div>
              <div v-else>
                <div v-for="school in comparableSchools" :key="school.id" class="school-item">
                  <div class="school-header">
                    <span class="school-name">{{ school.name }}</span>
                    <span class="school-rank" :class="school.isHigher ? 'higher' : 'lower'">
                      {{ school.isHigher ? '↑' : '↓' }} 相差 {{ school.rankDiff }} 名
                    </span>
                  </div>
                  <div class="school-stats">
                    <div class="stat-item">
                      <span class="stat-label">排名</span>
                      <span class="stat-value">{{ school.rank }}</span>
                    </div>
                    <div class="stat-item">
                      <span class="stat-label">论文数</span>
                      <span class="stat-value">{{ school.paperCount }}</span>
                    </div>
                    <div class="stat-item">
                      <span class="stat-label">被引数</span>
                      <span class="stat-value">{{ school.citedCount }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.page-container {
  min-height: 100vh;
  background-color: #f5f5f5;
  font-family:
    -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
}

.main-content {
  padding: 20px;
  max-width: 1400px;
  margin: 0 auto;
}

/* 页面标题 */
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.header-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.header-controls {
  display: flex;
  align-items: center;
  gap: 16px;
}





.page-title {
  font-size: 20px;
  font-weight: 600;
  color: #333;
  margin: 0;
}

.page-desc {
  font-size: 13px;
  color: #666;
  margin: 0;
}

.select-wrapper {
  position: relative;
  width: 240px;
}

.custom-select {
  width: 100%;
  height: 36px;
  padding: 0 28px 0 12px;
  font-size: 14px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  background-color: white;
  appearance: none;
  cursor: pointer;
  outline: none;
  transition: all 0.2s;
}

.custom-select:hover {
  border-color: #1e4a7e;
}

.select-arrow {
  position: absolute;
  right: 0;
  top: 0;
  bottom: 0;
  width: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  color: #666;
}

.select-arrow svg {
  width: 12px;
  height: 12px;
  fill: currentColor;
}

/* 基础统计卡片 */
.stats-cards {
  display: flex;
  gap: 16px;
  margin-bottom: 24px;
  flex-wrap: wrap;
}

.stats-card {
  flex: 1;
  min-width: 200px;
  background-color: white;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  padding: 20px;
  display: flex;
  align-items: center;
  gap: 16px;
  transition: all 0.2s;
}

.stats-card:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  transform: translateY(-2px);
}

.stats-icon {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}

.stats-icon-rank {
  background-color: #e6f7ff;
  color: #1890ff;
}

.stats-icon-paper {
  background-color: #f6ffed;
  color: #52c41a;
}

.stats-icon-cite {
  background-color: #fff2e8;
  color: #fa8c16;
}

.stats-icon-avg {
  background-color: #f9f0ff;
  color: #722ed1;
}

.stats-icon-matches {
  background-color: #f0f9ff;
  color: #36cfc9;
}

.stats-content {
  flex: 1;
}

.stats-value {
  font-size: 28px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  margin-bottom: 4px;
}

.stats-icon-rank + .stats-content .stats-value {
  color: #1890ff;
}

.stats-icon-paper + .stats-content .stats-value {
  color: #52c41a;
}

.stats-icon-cite + .stats-content .stats-value {
  color: #fa8c16;
}

.stats-icon-avg + .stats-content .stats-value {
  color: #722ed1;
}

.stats-icon-matches + .stats-content .stats-value {
  color: #36cfc9;
}

.stats-label {
  font-size: 13px;
  color: #666;
}

/* 模块网格布局 */
.module-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-bottom: 20px;
}

.grid-column {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* 模块通用样式 */
.module {
  background-color: white;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  padding: 20px;
}

.module-header {
  margin-bottom: 16px;
}

.module-title {
  font-size: 16px;
  font-weight: 600;
  color: #333;
  margin: 0 0 4px 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.module-subtitle {
  font-size: 12px;
  color: #999;
}

.empty-tip {
  text-align: center;
  color: #999;
  font-size: 13px;
  padding: 40px 20px;
}

/* 年份分布 */
.module-year .year-distribution-chart {
  min-height: 280px;
}

.module-year .chart-container {
  display: flex;
  flex-direction: column;
  height: 280px;
  padding: 10px 0;
}

.module-year .chart-y-axis {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 30px;
  width: 30px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding-right: 8px;
}

.module-year .y-label {
  font-size: 10px;
  color: #999;
  text-align: right;
  position: relative;
}

.module-year .chart-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  margin-left: 35px;
  position: relative;
}

.module-year .bars-container {
  flex: 1;
  display: flex;
  align-items: flex-end;
  justify-content: space-around;
  gap: 8px;
  padding-bottom: 10px;
}

.module-year .bar-wrapper {
  flex: 1;
  max-width: 40px;
  height: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  position: relative;
}

.module-year .bar {
  width: 70%;
  background: linear-gradient(180deg, #1890ff 0%, #40a9ff 100%);
  border-radius: 4px 4px 0 0;
  min-height: 4px;
  transition: all 0.3s;
  cursor: pointer;
  position: relative;
}

.module-year .bar-value {
  position: absolute;
  top: -20px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 11px;
  font-weight: 600;
  color: #1890ff;
}

.module-year .bar:hover {
  background: linear-gradient(180deg, #096dd9 0%, #1890ff 100%);
}

.module-year .bar-tooltip {
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.85);
  color: white;
  padding: 8px 12px;
  border-radius: 4px;
  font-size: 12px;
  white-space: nowrap;
  display: flex;
  flex-direction: column;
  gap: 4px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s;
  z-index: 10;
}

.module-year .tooltip-year {
  font-weight: 600;
  font-size: 14px;
  color: #1890ff;
}

.module-year .bar-wrapper:hover .bar-tooltip {
  opacity: 1;
}

.module-year .line-container {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
}

.module-year .line-chart {
  width: 100%;
  height: 100%;
}

.module-year .chart-x-axis {
  display: flex;
  justify-content: space-around;
  padding-top: 8px;
  border-top: 1px solid #f0f0f0;
}

.module-year .x-label {
  font-size: 12px;
  color: #666;
  flex: 1;
  text-align: center;
}

.module-year .chart-legend {
  display: flex;
  justify-content: center;
  gap: 24px;
  padding-top: 12px;
  border-top: 1px solid #f0f0f0;
  margin-top: 8px;
}

.module-year .legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #666;
}

.module-year .legend-color {
  width: 16px;
  height: 8px;
  border-radius: 2px;
}

.module-year .legend-bar {
  background: linear-gradient(180deg, #1890ff 0%, #40a9ff 100%);
}

.module-year .legend-line {
  background: #52c41a;
}

.year-item {
  border-bottom: 1px solid #f0f0f0;
  padding-bottom: 16px;
}

.year-item:last-child {
  border-bottom: none;
}

.year-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.year-label {
  font-size: 14px;
  font-weight: 500;
  color: #333;
}

.year-count {
  font-size: 12px;
  color: #999;
}

.year-bars {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bar-item {
  display: flex;
  align-items: center;
  gap: 12px;
}

.bar-label {
  width: 50px;
  font-size: 12px;
  color: #666;
  flex-shrink: 0;
}

.bar-container {
  flex: 1;
  height: 8px;
  background-color: #f0f0f0;
  border-radius: 4px;
  overflow: hidden;
}

.bar {
  height: 100%;
  background-color: #1890ff;
  border-radius: 4px;
  transition: width 0.3s;
}

.bar-citations {
  background-color: #52c41a;
}

.bar-value {
  width: 40px;
  font-size: 12px;
  font-weight: 500;
  color: #333;
  text-align: right;
}

/* 期刊来源统计 */
.module-journal .journal-list {
  max-height: 400px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  scrollbar-width: thin;
  scrollbar-color: #d9d9d9 transparent;
}

.journal-list::-webkit-scrollbar {
  width: 4px;
}

.journal-list::-webkit-scrollbar-track {
  background: transparent;
}

.journal-list::-webkit-scrollbar-thumb {
  background-color: #d9d9d9;
  border-radius: 4px;
}

.journal-item {
  border-bottom: 1px solid #f0f0f0;
  padding-bottom: 12px;
}

.journal-item:last-child {
  border-bottom: none;
}

.journal-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.journal-rank {
  width: 20px;
  height: 20px;
  background-color: #f0f0f0;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 600;
  color: #666;
}

.journal-name {
  flex: 1;
  font-size: 14px;
  color: #333;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.journal-stats {
  display: flex;
  align-items: center;
  gap: 12px;
}

.journal-bar {
  flex: 1;
  height: 8px;
  background-color: #f0f0f0;
  border-radius: 4px;
  overflow: hidden;
}

.journal-count {
  width: 50px;
  font-size: 12px;
  color: #999;
  text-align: right;
}

/* 最新论文列表 */
.module-papers .papers-list {
  max-height: 400px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: #d9d9d9 transparent;
}

.module-papers .papers-list::-webkit-scrollbar {
  width: 4px;
}

.module-papers .papers-list::-webkit-scrollbar-track {
  background: transparent;
}

.module-papers .papers-list::-webkit-scrollbar-thumb {
  background-color: #d9d9d9;
  border-radius: 4px;
}

.module-papers .papers-scroll {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.paper-item {
  border-bottom: 1px solid #f0f0f0;
  padding-bottom: 16px;
  cursor: default;
}

.paper-item.has-link {
  cursor: pointer;
  transition: background-color 0.2s;
}

.paper-item.has-link:hover {
  background-color: #f9f9f9;
  margin: 0 -8px;
  padding-left: 8px;
  padding-right: 8px;
  border-radius: 4px;
}

.paper-item:last-child {
  border-bottom: none;
}

.paper-title {
  font-size: 14px;
  font-weight: 500;
  color: #333;
  margin-bottom: 8px;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.paper-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: #999;
}

.meta-source {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 学校对比分析 */
.module-compare .schools-compare {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.school-item {
  background-color: #fafafa;
  border-radius: 8px;
  padding: 16px;
  border: 1px solid #f0f0f0;
}

.school-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.school-name {
  font-size: 14px;
  font-weight: 500;
  color: #333;
}

.school-rank {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: 500;
}

.school-rank.higher {
  color: #52c41a;
  background-color: #f6ffed;
}

.school-rank.lower {
  color: #fa8c16;
  background-color: #fff2e8;
}

.school-stats {
  display: flex;
  gap: 16px;
}

.stat-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stat-label {
  font-size: 11px;
  color: #999;
}

.stat-value {
  font-size: 16px;
  font-weight: 600;
  color: #333;
  font-variant-numeric: tabular-nums;
}

/* 响应式 */
@media (max-width: 1200px) {
  .module-grid {
    grid-template-columns: 1fr;
  }

  .stats-card {
    min-width: 180px;
  }
}

@media (max-width: 768px) {
  .stats-cards {
    flex-direction: column;
  }

  .stats-card {
    min-width: 0;
  }

  .school-stats {
    flex-direction: column;
    gap: 8px;
  }

  .stat-item {
    flex-direction: row;
    justify-content: space-between;
  }
}

.author-papers {
  font-size: 13px;
  color: #1e4a7e;
  font-weight: 500;
}

.author-citations {
  font-size: 12px;
  color: #999;
}

/* 发文趋势 */
.trend-chart {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.chart-bars {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  height: 160px;
  padding: 0 8px;
}

.bar-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.bar-wrapper {
  width: 100%;
  height: 120px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.bar {
  width: 70%;
  background-color: #1e4a7e;
  border-radius: 3px 3px 0 0;
  min-height: 4px;
  transition: height 0.3s;
  opacity: 0.8;
}

.bar:hover {
  opacity: 1;
}

.bar-label {
  font-size: 11px;
  color: #999;
}

.bar-value {
  font-size: 11px;
  color: #1e4a7e;
  font-weight: 500;
}

.trend-summary {
  display: flex;
  justify-content: space-around;
  padding-top: 16px;
  border-top: 1px solid #f0f0f0;
}

.summary-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.summary-label {
  font-size: 12px;
  color: #999;
}

.summary-value {
  font-size: 16px;
  font-weight: 600;
  color: #333;
  font-variant-numeric: tabular-nums;
}

.summary-value.up {
  color: #389e0d;
}

/* 期刊分布 */
.journal-stats {
  display: flex;
  gap: 24px;
}

.core-ratio {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100px;
  flex-shrink: 0;
}

.ratio-circle {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  border: 4px solid #1e4a7e;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.ratio-value {
  font-size: 20px;
  font-weight: 600;
  color: #1e4a7e;
}

.ratio-label {
  font-size: 11px;
  color: #666;
}

.journal-list {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.journal-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 0;
  border-bottom: 1px solid #f5f5f5;
}

.journal-item:last-child {
  border-bottom: none;
}

.journal-name {
  flex: 1;
  font-size: 13px;
  color: #333;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.journal-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 2px;
  font-weight: 500;
}

.journal-tag.core {
  color: #1e4a7e;
  background-color: #e6f7ff;
}

.journal-tag.normal {
  color: #666;
  background-color: #f5f5f5;
}

.journal-count {
  font-size: 12px;
  color: #999;
  min-width: 50px;
  text-align: right;
}

/* 合作网络 */
.collaboration-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.collab-item {
  display: flex;
  align-items: center;
  gap: 12px;
}

.collab-name {
  width: 140px;
  font-size: 13px;
  color: #333;
  flex-shrink: 0;
}

.collab-bar {
  flex: 1;
  height: 8px;
  background-color: #f0f0f0;
  border-radius: 4px;
  overflow: hidden;
}

.collab-progress {
  height: 100%;
  background-color: #52c41a;
  border-radius: 4px;
  transition: width 0.3s;
}

.collab-count {
  width: 70px;
  font-size: 12px;
  color: #666;
  text-align: right;
  flex-shrink: 0;
}


</style>
