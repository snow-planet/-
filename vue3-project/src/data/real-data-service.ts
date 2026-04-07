// 真实数据服务 - 只连接真实后端，无任何虚假数据
import { apiClient } from '@/api/client'
import type { School, Paper, RankingItem, Statistics } from '@/types'

export interface LoadedData {
  schools: School[]
  papers: Paper[]
  rankings: RankingItem[]
  statistics: Statistics
}

interface BackendStatus {
  success: boolean
  status: string
  timestamp: string
  version: string
  server?: string
  spiderStatus?: any
  config?: any
}

export class RealDataService {
  private cachedData: LoadedData | null = null
  private cacheTimestamp: number = 0
  private readonly CACHE_DURATION = 2 * 60 * 1000 // 2分钟缓存
  private backendStatus: BackendStatus | null = null
  
  // 连接状态
  private connectionStatus = {
    connected: false,
    lastCheck: 0,
    error: '',
    message: ''
  }

  constructor() {
    // 立即检查连接
    this.checkConnection()
  }

  // 检查后端连接
  async checkConnection() {
    try {
      const result = await apiClient.checkConnection()
      this.connectionStatus = {
        connected: result.connected,
        lastCheck: Date.now(),
        error: result.error || '',
        message: result.message || ''
      }
      
      if (result.connected) {
        const status = await apiClient.getServerStatus()
        if (status.data) {
          this.backendStatus = status.data
        }
      }
      
      return this.connectionStatus
    } catch (error) {
      this.connectionStatus = {
        connected: false,
        lastCheck: Date.now(),
        error: error instanceof Error ? error.message : '检查连接失败',
        message: '后端连接失败'
      }
      return this.connectionStatus
    }
  }

  // 从后端API加载真实数据
  async loadFromBackendAPI(): Promise<LoadedData> {
    try {
      console.log('🔗 从真实后端API加载数据...')
      
      // 获取学校摘要（真实数据）
      const schoolsResponse = await apiClient.getSchoolsSummary()
      if (!schoolsResponse.data) {
        throw new Error('无法获取学校数据: ' + (schoolsResponse.error || '未知错误'))
      }
      
      const schools = schoolsResponse.data
      console.log(`📚 加载了 ${schools.length} 所学校数据`)
      
      // 获取统计数据（真实数据）
      const statsResponse = await apiClient.getStatistics()
      if (!statsResponse.data) {
        throw new Error('无法获取统计数据')
      }
      
      const statistics = statsResponse.data
      
      console.log('📊 统计数据:', statistics)
      
      // 生成排名项目
      const rankings: any[] = schools.map(item => ({
        rank: item.rank || 0,
        school: item.school,
        change: item.change || 0,
        paper_count: item.paper_count || 0,
        cited_count: Number(item.cited_count) || 0,
        avg_cited: Number(item.avg_cited) || 0
      }))
      
      console.log('📊 排名数据示例:', rankings.slice(0, 3))

      // 获取部分论文数据用于展示
      let papers: any[] = []
      try {
        // 获取足够多的论文数据以覆盖所有学校
        const papersResponse = await apiClient.getPapers({ limit: 500, sortBy: 'publish_date', sortOrder: 'DESC' })
        if (papersResponse.data) {
          papers = papersResponse.data.map((p: any) => ({
            id: p.id,
            title: p.title,
            authors: p.authors,
            source: p.source,
            publish_date: p.publish_date,
            cited_count: p.cited_count,
            school_name: p.school_name,
            school_id: p.school_id,
            url: p.url
          }))
          console.log(`📄 加载了 ${papers.length} 篇论文数据`)
        }
      } catch (e) {
        console.warn('获取论文数据失败:', e)
      }

      return {
        schools,
        papers,
        rankings,
        statistics
      }
      
    } catch (error) {
      console.error('从后端API加载数据失败:', error)
      throw error
    }
  }

  // 加载无数据状态
  private getEmptyData(): LoadedData {
    console.log('⚠️  使用空数据状态')
    return {
      schools: [],
      papers: [],
      rankings: [],
      statistics: {
        total_papers: 0,
        total_schools: 0,
        total_cited: 0,
        year_papers: 0,
        month_papers: 0,
        cnki_papers: 0,
        wos_papers: 0,
        last_sync: new Date().toLocaleString('zh-CN')
      }
    }
  }

  // 主数据加载方法
  async loadData(): Promise<LoadedData> {
    // 检查缓存
    const now = Date.now()
    if (this.cachedData && now - this.cacheTimestamp < this.CACHE_DURATION) {
      console.log('🔄 使用缓存数据')
      return this.cachedData
    }

    try {
      // 检查连接状态
      await this.checkConnection()
      
      if (!this.connectionStatus.connected) {
        console.log('❌ 后端连接失败，返回空数据')
        const emptyData = this.getEmptyData()
        this.cachedData = emptyData
        this.cacheTimestamp = now
        return emptyData
      }
      
      // 从真实后端API加载
      const data = await this.loadFromBackendAPI()
      this.cachedData = data
      this.cacheTimestamp = now
      
      return data
      
    } catch (error) {
      console.error('加载数据失败:', error)
      
      // 后端连接失败，返回空数据
      const emptyData = this.getEmptyData()
      this.cachedData = emptyData
      this.cacheTimestamp = now
      return emptyData
    }
  }

  async getData(): Promise<LoadedData> {
    return this.loadData()
  }

  async refreshData(): Promise<LoadedData> {
    console.log('🔄 强制刷新数据')
    this.cachedData = null
    this.cacheTimestamp = 0
    return this.getData()
  }

  // 运行真实爬虫
  async runSpider(schoolName?: string) {
    try {
      console.log(`🕷️  请求运行爬虫: ${schoolName || '所有学校'}`)
      const response = await apiClient.runSpider(schoolName)
      
      if (response.error) {
        return {
          success: false,
          message: response.error,
          taskId: null
        }
      }
      
      return {
        success: response.data?.success || false,
        message: response.data?.message || '请求已发送',
        taskId: response.data?.taskId
      }
    } catch (error) {
      console.error('运行爬虫失败:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : '未知错误',
        taskId: null
      }
    }
  }

  // 获取爬虫状态
  async getSpiderStatus() {
    try {
      const response = await apiClient.getSpiderStatus()
      return response.data || {
        isRunning: false,
        lastRun: null,
        currentTask: null,
        message: '无法获取状态'
      }
    } catch (error) {
      return {
        isRunning: false,
        lastRun: null,
        currentTask: null,
        message: '获取状态失败'
      }
    }
  }

  // 检查是否有数据
  hasData(): boolean {
    return this.cachedData !== null && this.cachedData.schools.length > 0
  }

  // 获取数据源信息
  getDataSourceInfo() {
    const hasData = this.hasData()
    return {
      hasData,
      dataCount: hasData ? this.cachedData!.schools.length : 0,
      backendConnected: this.connectionStatus.connected,
      lastCheck: new Date(this.connectionStatus.lastCheck).toLocaleString(),
      error: this.connectionStatus.error,
      message: this.connectionStatus.message,
      dataSource: 'real-backend-api'
    }
  }

  // 获取连接状态
  getConnectionStatus() {
    return { ...this.connectionStatus }
  }
}

// 创建真实数据服务实例
export const realDataService = new RealDataService()