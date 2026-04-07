<template>
  <div class="school-list">
    <div class="header flex items-center justify-between mb-6">
      <h2 class="text-2xl font-bold">公安院校列表</h2>
      <div class="stats text-sm text-gray-500">
        共 {{ schools.length }} 所院校
      </div>
    </div>

    <div v-if="loading" class="text-center py-8">
      <div class="spinner inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      <p class="mt-2 text-gray-600">加载院校数据中...</p>
    </div>

    <div v-else-if="error" class="error-message bg-red-50 border border-red-200 rounded-md p-4 mb-6">
      <div class="flex items-center">
        <svg class="w-5 h-5 text-red-500 mr-2" fill="currentColor" viewBox="0 0 20 20">
          <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L10 10.586 7.707 8.293a1 1 0 00-1.414 1.414l2.293 2.293-2.293 2.293a1 1 0 101.414 1.414L10 13.414l2.293 2.293a1 1 0 001.414-1.414l-2.293-2.293 2.293-2.293z" clip-rule="evenodd"/>
        </svg>
        <p class="text-red-700">{{ error }}</p>
      </div>
      <button @click="loadSchools" class="mt-2 px-4 py-2 bg-red-100 text-red-700 rounded-md hover:bg-red-200 text-sm">
        重试
      </button>
    </div>

    <div v-else>
      <div class="search-bar mb-4">
        <input 
          v-model="searchQuery"
          type="text"
          placeholder="搜索院校名称..."
          class="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div v-if="filteredSchools.length === 0" class="text-center py-8 text-gray-500">
        未找到符合条件的院校
      </div>

      <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div 
          v-for="school in filteredSchools" 
          :key="school.id"
          class="school-card bg-white rounded-lg border border-gray-200 p-4 hover:shadow-lg transition-shadow duration-200"
        >
          <h3 class="text-lg font-semibold text-gray-800 mb-2">{{ school.name }}</h3>
          <div class="school-meta text-sm text-gray-600 mb-3">
            <div class="flex items-center mb-1">
              <span class="tag bg-blue-100 text-blue-800 px-2 py-1 rounded mr-2">{{ school.category }}</span>
              <span class="tag bg-green-100 text-green-800 px-2 py-1 rounded">{{ school.region }}</span>
            </div>
            <div class="text-xs text-gray-500">
              最后更新: {{ formatDate(school.latest_update) }}
            </div>
          </div>
          <div class="school-stats grid grid-cols-3 gap-2 text-center text-xs mb-3">
            <div class="stat-item">
              <div class="stat-value font-bold">{{ school.paper_count }}</div>
              <div class="stat-label text-gray-500">论文数</div>
            </div>
            <div class="stat-item">
              <div class="stat-value font-bold">{{ school.cited_count }}</div>
              <div class="stat-label text-gray-500">被引数</div>
            </div>
            <div class="stat-item">
              <div class="stat-value font-bold">{{ school.core_paper_count }}</div>
              <div class="stat-label text-gray-500">核心论文</div>
            </div>
          </div>
          <div class="actions flex space-x-2">
            <button 
              @click="viewSchool(school)"
              class="flex-1 px-3 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 text-sm transition-colors"
            >
              查看详情
            </button>
            <button 
              @click="startCrawl(school)"
              class="px-3 py-2 bg-green-500 text-white rounded-md hover:bg-green-600 text-sm transition-colors"
              :disabled="crawlingStatus[school.id]"
            >
              <span v-if="crawlingStatus[school.id]">
                <span class="spinner inline-block animate-spin rounded-full h-3 w-3 border-b-2 border-white mr-1"></span>
                爬取中
              </span>
              <span v-else>爬取数据</span>
            </button>
          </div>
        </div>
      </div>

      <div v-if="activeCrawlTask" class="crawl-status mt-6 p-4 bg-blue-50 border border-blue-200 rounded-md">
        <div class="flex items-center justify-between">
          <div class="flex items-center">
            <svg class="w-5 h-5 text-blue-500 mr-2 animate-pulse" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M12.395 2.553a1 1 0 00:1.45-.385c.345.23.614.558.822.88.214.33.403.713.57 1.116.334.804.614 1.768.84 2.734a31.365 31.365 0 01.713 2.905l.042.012a2 2 0 011.828 2.827l-.068.185a2 2 0 01-1.616 1.185l-.171.016c-.275.026-.55.05-.825.068a30.947 30.947 0 01-1.855-.064 2 2 0 01-1.721-.982l-.044-.066a2 2 0 01.106-2.227l.088-.132a2 2 0 012.178-.741l.112.033c.338.102.677.198 1.017.289a6.41 6.41 0 00-1.4-2.32 6.384 6.384 0 00-1.932-1.41 6.423 6.423 0 00-2.068-.592A6.404 6.404 0 008.019 4.75a6.433 6.433 0 00-2.13.478 6.457 6.457 0 00-1.925 1.317 6.482 6.482 0 00-1.44 2.128 6.522 6.522 0 00-.362 2.396c0 .398.034.796.102 1.192a2 2 0 01-1.069 2.185l-.154.067a2 2 0 01-1.454-.028 2 2 0 01-1.076-1.078l-.045-.1a2 2 0 01.276-1.991l.122-.144a2 2 0 011.792-.574c.308.054.618.1.928.136a31.147 31.147 0 011.862.064 2 2 0 011.925 1.524l.068.204a2 2 0 01-.21 1.851l-.114.174a2 2 0 01-1.628.829l-.196.011c-.281 0-.562.015-.843.032a31.507 31.507 0 01-1.894-.063 2 2 0 01-1.763-1.052l-.045-.083a2 2 0 01.09-2.202l.093-.132a2 2 0 012.176-.738l.105.034c.336.108.674.205 1.014.292.167-1.06.396-2.12.687-3.18.147-.536.318-1.067.513-1.59a.945.945 0 01.04-.067c.151-.265.327-.517.526-.756l.047-.057c.286-.334.614-.644.982-.928a1 1 0 00.282-.565 1 1 0 00-.13-.682z" clip-rule="evenodd"/>
            </svg>
            <div>
              <p class="font-medium text-blue-800">正在爬取数据...</p>
              <p class="text-sm text-blue-600">{{ activeCrawlTask.schoolName }}</p>
            </div>
          </div>
          <div class="progress-bar">
            <div class="w-48 bg-gray-200 rounded-full h-2">
              <div 
                class="bg-blue-600 h-2 rounded-full transition-all duration-300" 
                :style="{ width: activeCrawlTask.progress + '%' }"
              ></div>
            </div>
            <span class="text-xs text-blue-600 mt-1">{{ activeCrawlTask.progress }}%</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { apiClient } from '@/api/client'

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

interface CrawlStatus {
  [key: string]: boolean
}

interface ActiveCrawlTask {
  schoolId: string
  schoolName: string
  progress: number
  taskId?: string
}

const schools = ref<School[]>([])
const loading = ref(false)
const error = ref('')
const searchQuery = ref('')
const crawlingStatus = ref<CrawlStatus>({})
const activeCrawlTask = ref<ActiveCrawlTask | null>(null)

const filteredSchools = computed(() => {
  if (!searchQuery.value) return schools.value
  const query = searchQuery.value.toLowerCase()
  return schools.value.filter(school => 
    school.name.toLowerCase().includes(query) ||
    school.region.toLowerCase().includes(query) ||
    school.category.toLowerCase().includes(query)
  )
})

const formatDate = (dateString: string) => {
  if (!dateString) return '未知'
  const date = new Date(dateString)
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
}

const loadSchools = async () => {
  loading.value = true
  error.value = ''
  
  try {
    const response = await apiClient.getSchools()
    if (response.data) {
      schools.value = response.data
    } else if (response.error) {
      error.value = `加载失败: ${response.error}`
    }
  } catch (err) {
    error.value = `加载院校数据时出错: ${err instanceof Error ? err.message : '未知错误'}`
    console.error('加载院校数据失败:', err)
  } finally {
    loading.value = false
  }
}

const startCrawl = async (school: School) => {
  try {
    crawlingStatus.value[school.id] = true
    activeCrawlTask.value = {
      schoolId: school.id,
      schoolName: school.name,
      progress: 0
    }
    
    // 启动爬虫
    const response = await apiClient.runSpider(school.name)
    
    if (response.data?.success && response.data.taskId) {
      activeCrawlTask.value.taskId = response.data.taskId
      
      // 启动进度监控
      setTimeout(() => monitorCrawlProgress(response.data.taskId!), 2000)
      
      // 模拟进度更新
      simulateProgressUpdate(school.id, response.data.taskId)
    } else {
      error.value = response.data?.message || '启动爬虫失败'
      crawlingStatus.value[school.id] = false
      activeCrawlTask.value = null
    }
  } catch (err) {
    error.value = `启动爬虫失败: ${err instanceof Error ? err.message : '未知错误'}`
    crawlingStatus.value[school.id] = false
    activeCrawlTask.value = null
  }
}

const simulateProgressUpdate = (schoolId: string, taskId: string) => {
  let progress = 0
  const interval = setInterval(() => {
    if (activeCrawlTask.value && activeCrawlTask.value.taskId === taskId) {
      progress += Math.random() * 15
      if (progress >= 100) {
        progress = 100
        clearInterval(interval)
        setTimeout(() => {
          crawlingStatus.value[schoolId] = false
          activeCrawlTask.value = null
          // 重新加载数据
          loadSchools()
        }, 1000)
      }
      activeCrawlTask.value.progress = Math.min(progress, 100)
    } else {
      clearInterval(interval)
    }
  }, 1000)
}

const monitorCrawlProgress = async (taskId: string) => {
  // 这里可以添加实际的任务进度监控逻辑
  console.log(`开始监控任务 ${taskId} 进度`)
}

const viewSchool = (school: School) => {
  // 跳转到学校详情页面
  console.log('查看学校:', school.name)
  alert(`查看 ${school.name} 的详情（页面待实现）`)
}

onMounted(() => {
  loadSchools()
})
</script>

<style scoped>
.school-list {
  max-width: 1200px;
  margin: 0 auto;
}

.school-card {
  transition: all 0.3s ease;
}

.school-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
}

.tag {
  font-size: 0.75rem;
  font-weight: 500;
}

.stat-item {
  padding: 6px 4px;
  border-radius: 4px;
  background-color: #f8fafc;
}

.stat-value {
  font-size: 1.1rem;
  color: #1e40af;
}

.stat-label {
  font-size: 0.7rem;
}

.spinner {
  border: 2px solid #f3f3f3;
  border-top: 2px solid #3498db;
}

.progress-bar {
  min-width: 200px;
}
</style>