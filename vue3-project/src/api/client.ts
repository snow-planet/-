import type { School, Paper, RankingItem, Statistics } from '@/types'

const API_BASE_URL = 'http://localhost:3000/api'

interface ApiResponse<T = any> {
  data?: T
  error?: string
  message?: string
}

class ApiClient {
  private baseUrl: string
  
  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || API_BASE_URL
  }

  async request<T>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
    try {
      const url = `${this.baseUrl}${endpoint}`
      console.log(`🔍 API请求: ${url}`, options.method ? options.method : 'GET')
      
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        ...options,
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`❌ API错误 ${endpoint}: HTTP ${response.status}`, errorText)
        return {
          error: `HTTP ${response.status}: ${errorText}`
        }
      }

      const data = await response.json()
      console.log(`✅ API响应 ${endpoint}:`, data.success ? '成功' : '失败')
      return { data }
    } catch (error) {
      console.error(`❌ API请求失败 ${endpoint}:`, error)
      return {
        error: error instanceof Error ? error.message : '网络请求失败'
      }
    }
  }

  // 服务器状态 - 更新为新后端API
  async getServerStatus() {
    return this.request<{
      success: boolean
      status: string
      timestamp: string
      version: string
    }>('/health')
  }

  // 学校列表 - 更新为新后端API
  async getSchools() {
    const response = await this.request<{
      success: boolean
      data: Array<{
        id: number
        name: string
        category: string
        region: string
        created_at: string
        updated_at: string
      }>
    }>('/schools')
    
    // 转换为School类型
    if (response.data?.success && response.data?.data) {
      return {
        data: response.data.data.map((school: any) => ({
          id: school.id.toString(),
          name: school.name,
          category: school.category,
          region: school.region,
          paper_count: 0, // 后续查询
          cited_count: 0,
          core_paper_count: 0,
          latest_update: school.updated_at || school.created_at
        })),
        error: response.error
      }
    }
    
    return { data: [], error: response.error }
  }

  // 学校详细数据 - 更新为新后端API
  async getSchoolData(schoolId: string) {
    return this.request<{
      success: boolean
      data: {
        id: number
        name: string
        category: string
        region: string
        created_at: string
        updated_at: string
      }
    }>(`/schools/${schoolId}`)
  }

  // 学校摘要（用于排名页面）- 更新为新后端API
  async getSchoolsSummary() {
    // 先获取院校列表
    const schoolsResponse = await this.getSchools()
    
    if (schoolsResponse.data) {
      // 获取各院校的论文统计
      const rankings = await Promise.all(
        schoolsResponse.data.map(async (school, index) => {
          try {
            // 获取论文统计
            const statsResponse = await this.request<{
              success: boolean
              data: {
                basicStats: any
                paperStats: {
                  total_papers: number
                  total_cited: number
                  total_downloads: number
                  avg_cited: number
                  avg_downloads: number
                }
                yearlyStats: any[]
              }
            }>(`/schools/${school.id}/stats`)
            
            const paperStats = statsResponse.data?.data?.paperStats
            
            return {
              rank: index + 1,
              school: school,
              change: 0,
              paper_count: paperStats?.total_papers ?? 0,
              cited_count: Number(paperStats?.total_cited) || 0,
              avg_cited: Number(paperStats?.avg_cited) || 0
            }
          } catch (error) {
            return {
              rank: index + 1,
              school: school,
              change: 0,
              paper_count: 0,
              cited_count: 0,
              avg_cited: 0
            }
          }
        })
      )
      
      // 按论文数量排序
      rankings.sort((a, b) => b.paper_count - a.paper_count)
      
      // 更新排名
      rankings.forEach((item, index) => {
        item.rank = index + 1
      })
      
      return {
        data: rankings,
        error: schoolsResponse.error
      }
    }
    
    return { data: [], error: schoolsResponse.error }
  }

  // 爬虫状态 - 更新为新后端API
  async getSpiderStatus() {
    const response = await this.request<{
      success: boolean
      data: Array<{ taskId: number; pid: number; task: any }>
    }>('/spider/tasks/active')
    
    if (response.data?.success && response.data?.data) {
      const tasks = response.data.data
      const isRunning = tasks.length > 0
      
      return {
        data: {
          isRunning,
          lastRun: null,
          currentTask: isRunning ? tasks[0] : null,
          message: isRunning ? '爬虫正在运行' : '爬虫未运行'
        },
        error: response.error
      }
    }
    
    return {
      data: {
        isRunning: false,
        lastRun: null,
        currentTask: null,
        message: '获取状态失败'
      }
    }
  }

  // 获取论文列表 - 新增方法
  async getPapers(options: { limit?: number; schoolId?: number; page?: number; keyword?: string; startDate?: string; endDate?: string; sortBy?: string; sortOrder?: string } = {}) {
    const { limit = 15, schoolId, page = 1, keyword, startDate, endDate, sortBy, sortOrder } = options
    let url = `/papers?page=${page}&limit=${limit}`
    if (schoolId) {
      url += `&schoolId=${schoolId}`
    }
    if (keyword) {
      url += `&keyword=${encodeURIComponent(keyword)}`
    }
    if (startDate) {
      url += `&startDate=${startDate}`
    }
    if (endDate) {
      url += `&endDate=${endDate}`
    }
    if (sortBy) {
      url += `&sortBy=${sortBy}`
    }
    if (sortOrder) {
      url += `&sortOrder=${sortOrder}`
    }
    
    const response = await this.request<{
      success: boolean
      data: any[]
      pagination: { total: number; page: number; limit: number; totalPages: number }
    }>(url)
    
    if (response.data?.success) {
      return {
        data: response.data.data,
        pagination: response.data.pagination,
        error: response.error
      }
    }
    
    return { data: [], error: response.error }
  }

  // 运行爬虫 - 更新为新后端API
  async runSpider(schoolName?: string) {
    try {
      // 先找到学校ID
      const schoolsResponse = await this.getSchools()
      
      if (!schoolsResponse.data) {
        return {
          error: '获取学校列表失败'
        }
      }
      
      let schoolId: string | number = ""
      if (schoolName) {
        const school = schoolsResponse.data.find(s => s.name === schoolName)
        if (!school) {
          return {
            error: `未找到学校: ${schoolName}`
          }
        }
        schoolId = school.id
      }
      
      // 如果没有指定学校，使用第一个学校
      if (!schoolId && schoolsResponse.data && schoolsResponse.data.length > 0) {
        schoolId = schoolsResponse.data[0]?.id
      }
      
      if (!schoolId) {
        return {
          error: '未找到可用的学校ID'
        }
      }
      
      // 创建爬虫任务
      const createResponse = await this.request<{
        success: boolean
        data: { taskId: number }
        message: string
      }>('/spider/tasks', {
        method: 'POST',
        body: JSON.stringify({
          task_type: 'school',
          school_id: parseInt(schoolId.toString()),
          max_pages: 3 // 先爬取少量页面测试
        })
      })
      
      if (!createResponse.data?.data?.taskId) {
        return {
          error: createResponse.error || '创建任务失败'
        }
      }
      
      const taskId = createResponse.data.data.taskId
      
      // 启动任务
      const startResponse = await this.request<{
        success: boolean
        data: { taskId: number }
        message: string
      }>(`/spider/tasks/${taskId}/start`, {
        method: 'POST'
      })
      
      return {
        data: {
          success: startResponse.data?.success || false,
          message: startResponse.data?.message || '任务已启动',
          taskId: taskId.toString()
        },
        error: startResponse.error
      }
      
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : '运行爬虫失败'
      }
    }
  }

  // 统计信息 - 更新为新后端API
  async getStatistics() {
    // 获取学校数量
    const schoolsResponse = await this.getSchools()
    
    // 获取论文统计
    const papersStatsResponse = await this.request<{
      success: boolean
      data: {
        totalStats: {
          total_papers: number
          total_cited: number
          total_downloads: number
          avg_cited: number
          avg_downloads: number
        }
        yearlyStats: any[]
        schoolStats: any[]
      }
    }>('/papers/stats')
    
    const papersStats = papersStatsResponse.data?.data?.totalStats
    
    return {
      data: {
        total_papers: papersStats?.total_papers || 0,
        total_schools: schoolsResponse.data?.length || 0,
        total_cited: papersStats?.total_cited || 0,
        year_papers: 0, // 暂不计算年度数据
        month_papers: 0, // 暂不计算月度数据
        cnki_papers: papersStats?.total_papers || 0,
        wos_papers: 0, // 暂无WOS数据
        last_sync: new Date().toLocaleString('zh-CN')
      },
      error: papersStatsResponse.error || schoolsResponse.error
    }
  }

  // 检查后端连接
  async checkConnection() {
    try {
      const response = await this.request<{ success: boolean; status: string }>('/health')
      const isConnected = !response.error && response.data && (response.data as any).success
      return {
        connected: isConnected,
        message: response.error ? '后端连接失败' : '后端连接正常',
        error: response.error
      }
    } catch (error) {
      return {
        connected: false,
        message: '后端连接失败',
        error: error instanceof Error ? error.message : '未知错误'
      }
    }
  }

  // 获取论文年份分布
  async getYearlyDistribution(schoolId?: number) {
    let url = '/papers/yearly-distribution'
    if (schoolId) {
      url += `?schoolId=${schoolId}`
    }
    return this.request<{
      success: boolean
      data: Array<{ year: number; paper_count: number; total_cited: number; total_downloads: number }>
    }>(url)
  }

  // WebSocket连接
  createWebSocketConnection(onMessage: (data: any) => void) {
    const wsUrl = `ws://localhost:3001`
    
    try {
      const ws = new WebSocket(wsUrl)
      
      ws.onopen = () => {
        console.log('WebSocket连接已建立')
      }
      
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          onMessage(data)
        } catch (error) {
          console.error('解析WebSocket消息失败:', error)
        }
      }
      
      ws.onerror = (error) => {
        console.error('WebSocket连接错误:', error)
      }
      
      ws.onclose = () => {
        console.log('WebSocket连接已关闭')
      }
      
      return ws
    } catch (error) {
      console.error('创建WebSocket连接失败:', error)
      return null
    }
  }
}

// 创建单例实例
export const apiClient = new ApiClient()

// 爬虫相关API
export const spiderApi = {
  // 获取所有任务
  async getTasks(options: { page?: number; limit?: number; status?: string; taskType?: string } = {}) {
    const { page = 1, limit = 20, status, taskType } = options
    let url = `/spider/tasks?page=${page}&limit=${limit}`
    if (status) url += `&status=${status}`
    if (taskType) url += `&taskType=${taskType}`
    return apiClient.request<{ success: boolean; data: any[]; pagination: any }>(url)
  },

  // 获取任务统计
  async getStats() {
    return apiClient.request<{ success: boolean; data: any }>('/spider/tasks/stats')
  },

  // 获取运行中的任务
  async getActiveTasks() {
    return apiClient.request<{ success: boolean; data: any[] }>('/spider/tasks/active')
  },

  // 创建任务
  async createTask(task: { task_type: string; task_name?: string; school_id?: number; max_pages?: number }) {
    return apiClient.request<{ success: boolean; data: { taskId: number }; message: string }>('/spider/tasks', {
      method: 'POST',
      body: JSON.stringify(task)
    })
  },

  // 启动任务
  async startTask(taskId: number) {
    return apiClient.request<{ success: boolean; data: any; message: string }>(`/spider/tasks/${taskId}/start`, {
      method: 'POST'
    })
  },

  // 停止任务
  async stopTask(taskId: number) {
    return apiClient.request<{ success: boolean; message: string }>(`/spider/tasks/${taskId}/stop`, {
      method: 'POST'
    })
  },

  // 获取任务状态
  async getTaskStatus(taskId: number) {
    return apiClient.request<{ success: boolean; data: any }>(`/spider/tasks/${taskId}`)
  },

  // 获取任务日志
  async getTaskLogs(taskId: number, options: { page?: number; limit?: number; level?: string } = {}) {
    const { page = 1, limit = 50, level } = options
    let url = `/spider/tasks/${taskId}/logs?page=${page}&limit=${limit}`
    if (level) url += `&level=${level}`
    return apiClient.request<{ success: boolean; data: any[]; pagination: any }>(url)
  },

  // 删除任务
  async deleteTask(taskId: number) {
    return apiClient.request<{ success: boolean; message: string }>(`/spider/tasks/${taskId}`, {
      method: 'DELETE'
    })
  },

  // 测试Python环境
  async testPython() {
    return apiClient.request<{ success: boolean; data: any }>('/spider/test-python')
  },

  // 检查本地客户端状态
  async getClientStatus() {
    return apiClient.request<{ success: boolean; data: any }>('/spider/client/status')
  },

  // 触发本地客户端登录
  async triggerLogin() {
    return apiClient.request<{ success: boolean; message: string }>('/spider/trigger-login', {
      method: 'POST'
    })
  }
}