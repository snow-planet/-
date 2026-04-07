<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { realDataService } from '@/data/real-data-service'
import { apiClient, spiderApi } from '@/api/client'

// 数据响应式变量
const schools = ref<any[]>([])
const papers = ref<any[]>([])
const rankings = ref<any[]>([])
const statistics = ref<any>({})

function getTimeAgo(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  
  if (diffDays === 0) return '今天'
  if (diffDays === 1) return '昨天'
  if (diffDays < 7) return `${diffDays}天前`
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}周前`
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}个月前`
  return `${Math.floor(diffDays / 365)}年前`
}

// 获取格式化日期（YYYY-MM-DD）
function getFormattedDate(date?: Date): string {
  const targetDate = date || new Date()
  const year = targetDate.getFullYear()
  const month = String(targetDate.getMonth() + 1).padStart(2, '0')
  const day = String(targetDate.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// 刷新定时器用于更新状态
let statusTimer: number | null = null

// 更新爬虫状态
async function updateSpiderStatus() {
  try {
    const status = await realDataService.getSpiderStatus()
    crawlerStatus.value.status = status.isRunning ? 'running' : status.lastRun ? 'completed' : 'idle'
    
    if (status.lastRun) {
      const runDate = new Date(status.lastRun)
      crawlerStatus.value.lastRunTime = runDate.toLocaleString('zh-CN')
    }
    
    // 更新状态消息
    if (status.message && status.message !== spiderStatusMessage.value) {
      spiderStatusMessage.value = status.message
      crawlerStatus.value.logs.unshift({
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        level: status.isRunning ? 'info' : 'info',
        message: status.message
      })
    }
  } catch (error) {
    console.error('更新爬虫状态失败:', error)
  }
}

// 加载数据
onMounted(async () => {
  try {
    console.log('🔄 开始加载数据...')
    console.log('使用的服务: realDataService')
    
    // 检查后端连接
    const connectionStatus = await realDataService.checkConnection()
    console.log('后端连接状态:', connectionStatus)
    
    if (!connectionStatus.connected) {
      crawlerStatus.value.logs.unshift({
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        level: 'error',
        message: `后端连接失败: ${connectionStatus.error || '未知错误'}`
      })
      console.error('❌ 后端连接失败:', connectionStatus.error)
    } else {
      console.log('✅ 后端连接成功!')
    }
    
    // 加载数据
    const data = await realDataService.getData()
    console.log('📊 返回数据:', {
      schools: data.schools.length,
      papers: data.papers.length,
      rankings: data.rankings.length,
      statistics: data.statistics
    })
    
    schools.value = data.schools
    papers.value = data.papers
    rankings.value = data.rankings
    statistics.value = data.statistics
    
    // 初始化最后同步时间（使用今天的日期）
    updateLastSyncTime()
    
    console.log('✅ 数据赋值完成')
    console.log('   schools:', schools.value.length)
    console.log('   papers:', papers.value.length)
    console.log('   rankings:', rankings.value.length)
    console.log('   statistics:', statistics.value)
    
    // 调试：详细检查论文和排名数据
    if (papers.value.length > 0) {
      console.log('📄 论文示例（前5个）:', papers.value.slice(0, 5).map(p => ({
        id: p.id,
        title: p.title?.substring(0, 40) + '...',
        school_name: p.school_name,
        school_id: p.school_id,
        publish_date: p.publish_date,
        has_school_id: !!p.school_id
      })))
      
      // 检查所有包含"广西"的论文
      const guangxiPapers = papers.value.filter(p => {
        const schoolName = p.school_name || ''
        return schoolName.includes('广西')
      })
      console.log('🔍 包含"广西"的论文数量:', guangxiPapers.length)
      if (guangxiPapers.length > 0) {
        console.log('广西论文详情:', guangxiPapers.slice(0, 5).map(p => ({
          title: p.title?.substring(0, 40) + '...',
          school_name: p.school_name,
          school_id: p.school_id
        })))
      }
    }
    
    // 调试：检查排名数据中的学校
    if (rankings.value.length > 0) {
      console.log('🏫 排名中的学校（前10个）:', rankings.value.slice(0, 10).map((r, i) => ({
        rank: i + 1,
        name: r.school?.name,
        id: r.school?.id,
        paper_count: r.paper_count
      })))
      
      // 特别查找广西警察学院
      const guangxiSchools = rankings.value.filter(r => {
        const name = r.school?.name || ''
        return name.includes('广西')
      })
      console.log('🔍 排名中包含"广西"的学校:', guangxiSchools.length)
      if (guangxiSchools.length > 0) {
        console.log('广西学校详情:', guangxiSchools.map(r => ({
          name: r.school?.name,
          id: r.school?.id,
          rank: r.rank
        })))
      }
    }
    
    // 更新月度统计
    monthlyStats.value.currentMonth = statistics.value.month_papers || 0
    monthlyStats.value.recent7Days = Math.floor((statistics.value.month_papers || 0) / 4)
    
    // 获取并更新爬虫状态
    await updateSpiderStatus()
    
    // 设置定时器定期更新状态
    statusTimer = setInterval(updateSpiderStatus, 5000)
    
    console.log('✅ 数据加载完成:', realDataService.getDataSourceInfo())
    
    // 记录日志
    if (data.schools.length > 0) {
      crawlerStatus.value.logs.unshift({
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        level: 'info',
        message: `加载了 ${data.schools.length} 所学校数据`
      })
    } else {
      crawlerStatus.value.logs.unshift({
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        level: 'warn',
        message: '没有可用数据，请点击"运行爬虫"开始爬取'
      })
    }
    
    // 加载广西警察学院最新论文
    await loadSchoolLatestPaper()
    
    // 加载爬虫执行记录
    await loadSpiderLogs()
    
  } catch (error) {
    console.error('❌ 加载数据失败:', error)
    crawlerStatus.value.logs.unshift({
      time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      level: 'error',
      message: '数据加载失败: ' + (error instanceof Error ? error.message : '未知错误')
    })
  }
})

// 组件卸载时清理
onUnmounted(() => {
  if (statusTimer) {
    clearInterval(statusTimer)
    statusTimer = null
  }
})

// 当前关注学校（直接从rankings获取）
const focusSchoolId = ref('12')
const focusRanking = computed(() => {
  if (rankings.value.length === 0) return null
  return rankings.value.find((r) => String(r.school?.id) === String(focusSchoolId.value))
})
const focusSchool = computed(() => {
  if (focusRanking.value?.school) {
    return {
      ...focusRanking.value.school,
      paper_count: focusRanking.value.paper_count,
      cited_count: focusRanking.value.cited_count,
      avg_cited: focusRanking.value.avg_cited
    }
  }
  return null
})

// 爬虫状态
const crawlerStatus = ref({
  lastRunTime: '从未运行',
  nextScheduledRun: '无计划',
  todayUpdated: 0,
  status: 'idle' as 'idle' | 'running' | 'completed' | 'error',
  logs: [],
})

// 爬虫状态消息
const spiderStatusMessage = ref('空闲')

// 月度数据（真实统计）
const monthlyStats = ref({
  currentMonth: 0,
  lastMonth: 0,
  change: 0,
  recent7Days: 0,
})

// 爬虫执行记录
const spiderLogs = ref<any[]>([])

function formatLogTime(dateStr: string) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleString('zh-CN')
}

function getStatusText(status: string) {
  const map: Record<string, string> = {
    pending: '等待中',
    running: '运行中',
    completed: '已完成',
    failed: '失败'
  }
  return map[status] || status
}

async function loadSpiderLogs() {
  try {
    const res = await spiderApi.getTasks({ limit: 10 })
    if (res.data?.success) {
      spiderLogs.value = res.data.data || []
    }
  } catch (e) {
    console.error('加载爬虫记录失败:', e)
  }
}

// 本院最新动态 - 广西警察学院最新论文
const selectedSchoolLatestPaper = ref<any>(null)

async function loadSchoolLatestPaper() {
  try {
    const res = await apiClient.getPapers({ 
      limit: 100, 
      schoolId: 12 
    })
    if (res.data && res.data.length > 0) {
      const sorted = res.data.sort((a, b) => 
        new Date(b.publish_date).getTime() - new Date(a.publish_date).getTime()
      )
      const latest = sorted[0]
      selectedSchoolLatestPaper.value = {
        id: latest.id,
        title: latest.title,
        authors: latest.authors || '',
        source: latest.source || '',
        date: latest.publish_date,
        cited: latest.cited_count || 0,
        timeAgo: latest.publish_date ? getTimeAgo(latest.publish_date) : '未知时间',
        url: latest.paper_url || latest.url || ''
      }
    }
  } catch (e) {
    console.error('加载本校最新论文失败:', e)
  }
}

// 最新论文排行（数据库中所有论文中最新的5篇）
const latestPapers = computed(() => {
  if (papers.value.length === 0) return []
  
  return papers.value
    .slice()
    .sort((a, b) => new Date(b.publish_date).getTime() - new Date(a.publish_date).getTime())
    .slice(0, 5)
    .map(paper => ({
      id: paper.id,
      title: paper.title,
      school_name: paper.school_name || '未知学校',
      authors: paper.authors || '',
      source: paper.source || '',
      date: paper.publish_date,
      cited: paper.cited_count || 0,
      timeAgo: getTimeAgo(paper.publish_date),
      school_id: paper.school_id,
      url: paper.url || ''
    }))
})

// 全局统计备选值（当后端统计为空时使用）
const totalPapersCount = computed(() => {
  if (statistics.value.total_papers !== undefined) return statistics.value.total_papers
  // 如果后端没有统计，从论文列表计算
  return papers.value.length
})

const totalSchoolsCount = computed(() => {
  if (statistics.value.total_schools !== undefined) return statistics.value.total_schools
  return schools.value.length
})

const totalCitedCount = computed(() => {
  if (statistics.value.total_cited !== undefined) return statistics.value.total_cited
  // 从论文列表中计算被引总数
  return papers.value.reduce((sum, paper) => sum + (paper.cited_count || 0), 0)
})

// 其他学校动态（一周内最新论文 - 可滚动查看，最多10条）
const otherSchoolDynamics = computed(() => {
  const dynamics: Array<{
    type: 'new_paper'
    schoolId: string
    schoolName: string
    content: string
    time: string
    detail?: string
  }> = []
  
  const currentSchoolName = focusRanking.value?.school?.name?.trim() || ''
  
  // 获取一周前日期
  const now = new Date()
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  
  // 获取其他学校一周内的最新论文
  if (papers.value.length > 0 && currentSchoolName) {
    const otherPapers = papers.value
      .filter((p) => {
        const pName = p.school_name?.trim() || ''
        return pName !== currentSchoolName && p.publish_date >= weekAgo
      })
      .sort((a, b) => new Date(b.publish_date).getTime() - new Date(a.publish_date).getTime())
      .slice(0, 10)
      .map((paper) => ({
        type: 'new_paper' as const,
        schoolId: String(paper.school_id),
        schoolName: paper.school_name,
        content: '发表新论文',
        time: getTimeAgo(paper.publish_date),
        detail: paper.title,
      }))
    
    dynamics.push(...otherPapers)
  }
  
  // 如果没有一周内的，显示最新10条
  const currentSchoolName2 = focusRanking.value?.school?.name?.trim() || ''
  if (dynamics.length === 0 && papers.value.length > 0 && currentSchoolName2) {
    const otherPapers = papers.value
      .filter((p) => (p.school_name?.trim() || '') !== currentSchoolName2)
      .sort((a, b) => new Date(b.publish_date).getTime() - new Date(a.publish_date).getTime())
      .slice(0, 10)
      .map((paper) => ({
        type: 'new_paper' as const,
        schoolId: String(paper.school_id),
        schoolName: paper.school_name,
        content: '发表新论文',
        time: getTimeAgo(paper.publish_date),
        detail: paper.title,
      }))
    
    dynamics.push(...otherPapers)
  }
  
  return dynamics
})

// 刷新数据
const isRefreshing = ref(false)

// 运行真实爬虫
const runSpider = async () => {
  try {
    isRefreshing.value = true
    crawlerStatus.value.status = 'running'
    
    // 更新最后同步时间
    updateLastSyncTime()
    
    crawlerStatus.value.logs.unshift({
      time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      level: 'info',
      message: '正在启动真实Python爬虫...'
    })
    
    // 运行真实爬虫
    const result = await realDataService.runSpider()
    
    if (result.success) {
      crawlerStatus.value.logs.unshift({
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        level: 'info',
        message: `爬虫任务已启动: ${result.message || '请求已发送到后端'}`
      })
      
      // 开始轮询状态更新
      let retryCount = 0
      const checkCompletion = async () => {
        try {
          const status = await realDataService.getSpiderStatus()
          if (!status.isRunning && retryCount < 30) { // 最多等待30秒
            // 爬虫完成，刷新数据
            crawlerStatus.value.status = 'completed'
            crawlerStatus.value.logs.unshift({
              time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
              level: 'info',
              message: '爬虫任务完成，正在刷新数据...'
            })
            await refreshData()
          } else if (retryCount >= 30) {
            crawlerStatus.value.logs.unshift({
              time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
              level: 'warn',
              message: '爬虫状态检查超时，请手动刷新数据'
            })
            crawlerStatus.value.status = 'idle'
          } else {
            // 继续检查
            retryCount++
            setTimeout(checkCompletion, 1000)
          }
        } catch (error) {
          console.error('检查爬虫状态失败:', error)
        }
      }
      
      // 开始检查
      setTimeout(checkCompletion, 2000)
      
    } else {
      crawlerStatus.value.status = 'error'
      crawlerStatus.value.logs.unshift({
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        level: 'error',
        message: `启动爬虫失败: ${result.message || '未知错误'}`
      })
    }
  } catch (error) {
    crawlerStatus.value.status = 'error'
    crawlerStatus.value.logs.unshift({
      time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      level: 'error',
      message: '运行爬虫失败: ' + (error instanceof Error ? error.message : '未知错误')
    })
  } finally {
    isRefreshing.value = false
  }
}



// 动态最后同步时间（可在爬虫运行时更新）
const lastSyncDate = ref<string>(getFormattedDate())

// 更新最后同步时间
const updateLastSyncTime = () => {
  lastSyncDate.value = getFormattedDate()
  console.log('🔄 更新最后同步时间:', lastSyncDate.value)
}

// 刷新真实数据
const refreshData = async () => {
  try {
    isRefreshing.value = true
    
    crawlerStatus.value.logs.unshift({
      time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      level: 'info',
      message: '开始获取最新数据'
    })
    
    // 从真实服务刷新数据
    const data = await realDataService.refreshData()
    schools.value = data.schools
    papers.value = data.papers
    rankings.value = data.rankings
    statistics.value = data.statistics
    
    // 更新月度统计
    monthlyStats.value.currentMonth = statistics.value.month_papers || 0
    monthlyStats.value.recent7Days = Math.floor((statistics.value.month_papers || 0) / 4)
    
    // 更新爬虫状态
    await updateSpiderStatus()
    
    // 更新最后同步时间
    updateLastSyncTime()
    
    crawlerStatus.value.logs.unshift({
      time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      level: 'info',
      message: data.schools.length > 0 
        ? `数据更新完成，共加载${data.schools.length}所学校数据`
        : '无可用数据，请点击"运行爬虫"开始爬取'
    })
    
    // 如果没有数据，提示运行爬虫
    if (data.schools.length === 0) {
      crawlerStatus.value.logs.unshift({
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        level: 'warn',
        message: '系统未发现数据，请先运行爬虫'
      })
    }
    
    // 刷新本校最新论文
    await loadSchoolLatestPaper()
    
    // 刷新爬虫记录
    await loadSpiderLogs()
    
  } catch (error) {
    console.error('刷新数据失败:', error)
    crawlerStatus.value.status = 'error'
    crawlerStatus.value.logs.unshift({
      time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      level: 'error',
      message: '数据刷新失败: ' + (error instanceof Error ? error.message : '未知错误')
    })
  } finally {
    isRefreshing.value = false
  }
}



// 检查数据状态
const checkDataStatus = () => {
  console.log('数据状态:', {
    papers: papers.value.length,
    schools: rankings.value.length
  })
}
</script>

<template>
  <div class="page-container">
    <Header :last-sync="lastSyncDate || '无数据'" />

    <main class="main-content">
      <!-- 全局统计概览 -->
      <div class="stats-overview">
        <div class="overview-card">
          <div class="overview-icon" style="background: #e3f2fd;">
            <svg viewBox="0 0 24 24" fill="#1e4a7e">
              <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/>
            </svg>
          </div>
          <div class="overview-content">
            <div class="overview-value">{{ totalPapersCount }}</div>
            <div class="overview-label">论文总数</div>
          </div>
        </div>
        
        <div class="overview-card">
          <div class="overview-icon" style="background: #f3e5f5;">
            <svg viewBox="0 0 24 24" fill="#7b1fa2">
              <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
            </svg>
          </div>
          <div class="overview-content">
            <div class="overview-value">{{ totalSchoolsCount }}</div>
            <div class="overview-label">院校数量</div>
          </div>
        </div>
        
        <div class="overview-card">
          <div class="overview-icon" style="background: #fff3e0;">
            <svg viewBox="0 0 24 24" fill="#f57c00">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
            </svg>
          </div>
          <div class="overview-content">
            <div class="overview-value">{{ totalCitedCount.toLocaleString() }}</div>
            <div class="overview-label">被引总数</div>
          </div>
        </div>
      </div>

      <!-- 布局重构：新设计 -->
      <div class="dashboard-grid">
        <!-- 模块二：本校学术指标 -->
        <div class="module school-metrics">
          <div class="module-header">
            <h2 class="module-title">本校学术指标</h2>
          </div>

          <div v-if="focusRanking" class="metrics-grid">
            <div class="metric-card highlight">
              <div class="metric-label">全国排名</div>
              <div class="metric-value large">第 {{ focusRanking.rank }} 名</div>
            </div>

            <div class="metric-card">
              <div class="metric-label">论文总数</div>
              <div class="metric-value">{{ (focusRanking.paper_count || 0).toLocaleString() }}</div>
            </div>

            <div class="metric-card accent">
              <div class="metric-label">被引总数</div>
              <div class="metric-value">{{ (focusRanking.cited_count || 0).toLocaleString() }}</div>
            </div>
          </div>
          
          <div v-else class="metrics-empty">
            <p>暂无数据，请刷新页面</p>
          </div>
        </div>

        <!-- 模块三：本院最新动态 -->
        <div class="module school-latest-papers">
          <div class="module-header">
            <h2 class="module-title">本院最新动态</h2>
            <span class="module-subtitle">广西警察学院</span>
          </div>

          <div class="latest-papers-content">
            <div v-if="selectedSchoolLatestPaper" class="papers-list">
              <div class="paper-item">
                <div class="paper-header">
                  <span class="paper-time">{{ selectedSchoolLatestPaper.date }}</span>
                </div>
                <a 
                  v-if="selectedSchoolLatestPaper.url" 
                  :href="selectedSchoolLatestPaper.url" 
                  target="_blank" 
                  class="paper-title-link"
                >
                  {{ selectedSchoolLatestPaper.title }}
                </a>
                <div v-else class="paper-title">{{ selectedSchoolLatestPaper.title }}</div>
                <div class="paper-meta">
                  <span v-if="selectedSchoolLatestPaper.authors">{{ selectedSchoolLatestPaper.authors }}</span>
                  <span v-if="selectedSchoolLatestPaper.authors && selectedSchoolLatestPaper.source" class="separator">|</span>
                  <span v-if="selectedSchoolLatestPaper.source">{{ selectedSchoolLatestPaper.source }}</span>
                  <span v-if="(selectedSchoolLatestPaper.authors || selectedSchoolLatestPaper.source)" class="separator">|</span>
                  <span class="citation-count">被引 {{ selectedSchoolLatestPaper.cited }}</span>
                </div>
              </div>
            </div>
            <div v-else class="empty-tip">
              <span>暂无最新论文</span>
            </div>
          </div>
        </div>

        <!-- 模块四：最新论文排行 -->
        <div class="module latest-papers">
          <div class="module-header">
            <h2 class="module-title">最新论文排行</h2>
            <span class="module-subtitle">所有院校最新论文</span>
          </div>

          <div class="latest-papers-content">
            <div v-if="latestPapers.length > 0" class="papers-list">
              <div v-for="(paper, index) in latestPapers" :key="paper.id" class="paper-item">
                <div class="paper-rank">{{ index + 1 }}</div>
                <div class="paper-details">
                  <div class="paper-school">{{ paper.school_name }}</div>
                  <a v-if="paper.url" :href="paper.url" target="_blank" class="paper-title-link">{{ paper.title }}</a>
                  <div v-else class="paper-title">{{ paper.title }}</div>
                  <div class="paper-meta">
                    <span v-if="paper.authors">{{ paper.authors }}</span>
                    <span v-if="paper.authors && paper.source" class="separator">|</span>
                    <span v-if="paper.source">{{ paper.source }}</span>
                    <span v-if="(paper.authors || paper.source)" class="separator">|</span>
                    <span class="citation-count">被引 {{ paper.cited }}</span>
                    <span class="paper-date">{{ paper.date }}</span>
                  </div>
                </div>
              </div>
            </div>
            <div v-else class="empty-tip">
              <span>暂无论文数据</span>
            </div>
          </div>
        </div>

        <!-- 模块五：数据更新状态 -->
        <div class="module crawler-status">
          <div class="module-header">
            <h2 class="module-title">数据更新状态</h2>
            <a href="/spider" class="spider-link-btn">查看详情</a>
          </div>

          <div class="status-content">
            <div class="status-logs">
              <div class="logs-title">爬虫执行记录</div>
              <div v-if="spiderLogs.length > 0">
                <div v-for="log in spiderLogs" :key="log.id" class="log-item">
                  <span class="log-time">{{ formatLogTime(log.created_at) }}</span>
                  <span class="log-level">{{ log.task_type === 'cnki' ? '知网' : log.task_type }}</span>
                  <span class="log-message">{{ log.school_name || '全部学校' }} - {{ getStatusText(log.status) }}</span>
                </div>
              </div>
              <div v-else class="empty-tip">
                <span>暂无爬虫记录</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 移除旧的双模块布局 -->

      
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

/* 新的网格布局 */
.dashboard-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-bottom: 20px;
}

.dashboard-grid .module {
  height: 100%;
}

/* 全局统计概览样式 */
.stats-overview {
  display: flex;
  gap: 20px;
  margin-bottom: 20px;
}

.overview-card {
  flex: 1;
  background-color: white;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  padding: 20px;
  display: flex;
  align-items: center;
  gap: 16px;
}

.overview-icon {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.overview-icon svg {
  width: 24px;
  height: 24px;
}

.overview-content {
  flex: 1;
}

.overview-value {
  font-size: 28px;
  font-weight: 700;
  color: #333;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.overview-label {
  font-size: 13px;
  color: #666;
  margin-top: 4px;
}

/* 模块通用样式 */
.module {
  background-color: white;
  border-radius: 4px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  overflow: hidden;
}

.module-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid #e8e8e8;
}

.module-title {
  font-size: 16px;
  font-weight: 600;
  color: #333;
  margin: 0;
}

.module-subtitle {
  font-size: 13px;
  color: #666;
}

/* 第一行布局 */
.top-row {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 20px;
  margin-bottom: 20px;
}

/* 本校指标模块 */
.school-metrics {
  display: flex;
  flex-direction: column;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  padding: 20px;
  flex: 1;
}

.metric-card {
  background-color: #fafafa;
  border: 1px solid #e8e8e8;
  border-radius: 4px;
  padding: 16px;
  text-align: center;
}

.metric-card.highlight {
  background-color: #f0f5ff;
  border-color: #1e4a7e;
}

.metric-card.accent {
  background-color: #f6ffed;
  border-color: #b7eb8f;
}

.metric-label {
  font-size: 13px;
  color: #666;
  margin-bottom: 8px;
}

.metric-value {
  font-size: 22px;
  font-weight: 600;
  color: #333;
  font-variant-numeric: tabular-nums;
}

.metric-value.large {
  font-size: 28px;
  color: #1e4a7e;
}

.metric-trend {
  font-size: 12px;
  margin-top: 6px;
  font-weight: 500;
}

.metric-trend.up {
  color: #cf1322;
}
.metric-trend.down {
  color: #389e0d;
}

.metric-compare {
  font-size: 12px;
  margin-top: 6px;
  font-weight: 500;
}

.metric-compare.up {
  color: #389e0d;
}
.metric-compare.down {
  color: #cf1322;
}

/* 下拉选择 */
.select-wrapper {
  position: relative;
  width: 200px;
}

.custom-select {
  width: 100%;
  height: 32px;
  padding: 0 28px 0 12px;
  font-size: 13px;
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

/* 爬虫状态模块 */
.crawler-status {
  display: flex;
  flex-direction: column;
}

.status-content {
  padding: 20px;
  flex: 1;
}

.status-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 0;
  border-bottom: 1px solid #f0f0f0;
}

.status-item:last-of-type {
  border-bottom: none;
}

.status-label {
  font-size: 13px;
  color: #666;
}

.status-value {
  font-size: 13px;
  color: #333;
  font-weight: 500;
}

.status-value.accent {
  color: #1e4a7e;
  font-size: 16px;
  font-weight: 600;
}

.refresh-btn {
  padding: 6px 16px;
  font-size: 13px;
  color: white;
  background-color: #1e4a7e;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
}

.refresh-btn:hover:not(:disabled) {
  background-color: #153a63;
}

.refresh-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.spider-link-btn {
  padding: 6px 16px;
  font-size: 13px;
  color: #1e4a7e;
  background-color: white;
  border: 1px solid #1e4a7e;
  border-radius: 4px;
  text-decoration: none;
  cursor: pointer;
  transition: all 0.2s;
}

.spider-link-btn:hover {
  background-color: #1e4a7e;
  color: white;
}

/* 日志 */
.status-logs {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid #f0f0f0;
}

.logs-title {
  font-size: 12px;
  color: #999;
  margin-bottom: 10px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.log-item {
  display: flex;
  gap: 10px;
  font-size: 12px;
  padding: 6px 0;
  color: #666;
}

.log-time {
  color: #999;
  font-variant-numeric: tabular-nums;
  min-width: 60px;
}

.log-level {
  text-transform: uppercase;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 2px;
  font-weight: 500;
  color: #1e4a7e;
  background-color: #e6f7ff;
  min-width: 36px;
  text-align: center;
}

.log-message {
  flex: 1;
  color: #333;
}

/* 动态模块 */
.dynamics-module {
  margin-bottom: 20px;
}

.dynamics-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0;
}

.dynamics-section {
  padding: 20px;
}

.dynamics-section.my-school {
  border-right: 1px solid #e8e8e8;
}

.section-title {
  font-size: 15px;
  font-weight: 600;
  color: #333;
  margin: 0 0 16px 0;
  padding-bottom: 12px;
  border-bottom: 2px solid #1e4a7e;
}

.other-schools .section-title {
  border-bottom-color: #666;
}

/* 活动列表 */
.activity-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 其他学校动态区域可滚动 */
.other-schools .activity-list {
  max-height: 400px;
  overflow-y: auto;
  padding-right: 8px;
}

/* 滚动条样式 */
.other-schools .activity-list::-webkit-scrollbar {
  width: 6px;
}

.other-schools .activity-list::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 3px;
}

.other-schools .activity-list::-webkit-scrollbar-thumb {
  background: #ccc;
  border-radius: 3px;
}

.other-schools .activity-list::-webkit-scrollbar-thumb:hover {
  background: #999;
}

.activity-item {
  padding: 14px;
  background-color: #fafafa;
  border-radius: 4px;
  border-left: 3px solid #d9d9d9;
}

.activity-item:hover {
  background-color: #f5f5f5;
}

/* 本院论文样式 */
.my-school .activity-item {
  border-left-color: #1e4a7e;
}

.activity-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.db-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 2px;
  font-weight: 500;
  color: #1e4a7e;
  background-color: #e6f7ff;
  border: 1px solid #91d5ff;
}

.time-tag {
  font-size: 12px;
  color: #999;
  margin-left: auto;
}

.activity-title {
  font-size: 14px;
  color: #333;
  font-weight: 500;
  line-height: 1.5;
  margin-bottom: 8px;
}

.activity-meta {
  font-size: 12px;
  color: #666;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.activity-meta .separator {
  color: #ccc;
}

/* 其他学校动态样式 */
.dynamic-item {
  border-left-color: #d9d9d9;
}

.dynamic-header {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.school-name {
  font-size: 13px;
  font-weight: 600;
  color: #333;
}

.dynamic-type {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 2px;
  font-weight: 500;
}

.dynamic-type.rank_up {
  color: #389e0d;
  background-color: #d9f7be;
}

.dynamic-type.rank_down {
  color: #cf1322;
  background-color: #ffccc7;
}

.dynamic-type.new_paper {
  color: #1e4a7e;
  background-color: #e6f7ff;
}

.dynamic-detail {
  font-size: 12px;
  color: #666;
  line-height: 1.5;
  padding-left: 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.empty-tip {
  text-align: center;
  color: #999;
  font-size: 13px;
  padding: 40px 20px;
}

/* 新模块样式：本院最新动态 */
.school-latest-papers {
  display: flex;
  flex-direction: column;
}

.latest-papers-content {
  padding: 20px;
  flex: 1;
}

.papers-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.paper-item {
  padding: 16px;
  background-color: #fafafa;
  border-radius: 4px;
  border-left: 3px solid #1e4a7e;
}

.paper-header {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 8px;
}

.paper-time {
  font-size: 12px;
  color: #999;
}

.paper-date {
  font-size: 12px;
  color: #999;
}

.paper-title {
  font-size: 14px;
  color: #333;
  font-weight: 500;
  line-height: 1.5;
  margin-bottom: 8px;
}

.paper-title-link {
  font-size: 14px;
  color: #1e4a7e;
  font-weight: 500;
  line-height: 1.5;
  margin-bottom: 8px;
  text-decoration: none;
  cursor: pointer;
  display: block;
}

.paper-title-link:hover {
  text-decoration: underline;
  color: #2c5ea3;
}

.paper-meta {
  font-size: 12px;
  color: #666;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.paper-meta .separator {
  color: #ccc;
}

.citation-count {
  font-weight: 500;
  color: #1e4a7e;
}

/* 新模块样式：最新论文排行 */
.latest-papers {
  display: flex;
  flex-direction: column;
}

.latest-papers .latest-papers-content {
  padding: 20px;
  flex: 1;
}

.latest-papers .papers-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.latest-papers .paper-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px;
  background-color: #fafafa;
  border-radius: 4px;
  border-left: 3px solid #d9d9d9;
}

.latest-papers .paper-item:hover {
  background-color: #f5f5f5;
}

.latest-papers .paper-item:nth-child(1) {
  border-left-color: #ffd700;
}

.latest-papers .paper-item:nth-child(2) {
  border-left-color: #c0c0c0;
}

.latest-papers .paper-item:nth-child(3) {
  border-left-color: #cd7f32;
}

.latest-papers .paper-item:nth-child(4) {
  border-left-color: #1e4a7e;
}

.latest-papers .paper-item:nth-child(5) {
  border-left-color: #7b1fa2;
}

.paper-rank {
  font-size: 24px;
  font-weight: 700;
  color: #666;
  min-width: 40px;
  text-align: center;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.paper-details {
  flex: 1;
}

.paper-school {
  font-size: 13px;
  font-weight: 600;
  color: #333;
  margin-bottom: 4px;
}

.latest-papers .paper-title {
  font-size: 13px;
  color: #333;
  font-weight: 500;
  line-height: 1.4;
  margin-bottom: 6px;
}

.latest-papers .paper-meta {
  font-size: 11px;
  color: #666;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.latest-papers .paper-meta .separator {
  color: #ccc;
}

.latest-papers .paper-time {
  font-size: 11px;
  color: #999;
  margin-left: auto;
}

/* 响应式 */
@media (max-width: 1200px) {
  .dashboard-grid {
    grid-template-columns: 1fr;
  }

  .top-row {
    grid-template-columns: 1fr;
  }

  .metrics-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .dynamics-grid {
    grid-template-columns: 1fr;
  }

  .dynamics-section.my-school {
    border-right: none;
    border-bottom: 1px solid #e8e8e8;
  }
}

@media (max-width: 768px) {
  .metrics-grid {
    grid-template-columns: 1fr;
  }

  .main-content {
    padding: 12px;
  }

  .dashboard-grid {
    gap: 12px;
  }

  .stats-overview {
    flex-direction: column;
    gap: 12px;
  }

  .metrics-grid {
    grid-template-columns: 1fr;
  }

  .dynamic-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }

  .time-tag {
    margin-left: 0;
  }
}
</style>
