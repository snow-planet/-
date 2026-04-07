<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { apiClient } from '@/api/client'

const searchQuery = ref('')
const schoolFilter = ref('all')
const dateRange = ref('all')

const dateRangeOptions = [
  { value: 'all', label: '全部' },
  { value: '1month', label: '一个月内' },
  { value: '1year', label: '一年内' },
  { value: '3years', label: '近三年内' }
]

function getDateRange(dateRange: string): { startDate: string; endDate: string } | null {
  const now = new Date()
  const endDate = now.toISOString().split('T')[0]
  
  if (dateRange === 'all' || !dateRange) {
    return null
  }
  
  const startDate = new Date(now)
  
  if (dateRange === '1month') {
    startDate.setMonth(startDate.getMonth() - 1)
  } else if (dateRange === '1year') {
    startDate.setFullYear(startDate.getFullYear() - 1)
  } else if (dateRange === '3years') {
    startDate.setFullYear(startDate.getFullYear() - 3)
  }
  
  return {
    startDate: startDate.toISOString().split('T')[0],
    endDate
  }
}

const papersData = ref<any[]>([])
const schoolsList = ref<any[]>([])
const loading = ref(true)
const error = ref('')
const totalPapers = ref(0)
const currentPage = ref(1)
const pageSize = ref(15)

onMounted(async () => {
  await loadData()
})

async function loadData() {
  try {
    loading.value = true
    const schoolsRes = await apiClient.getSchools()
    schoolsList.value = schoolsRes.data || []
    
    const dateRangeParams = getDateRange(dateRange.value)
    
    const papersRes = await apiClient.getPapers({ 
      limit: pageSize.value, 
      page: currentPage.value,
      keyword: searchQuery.value || undefined,
      schoolId: schoolFilter.value !== 'all' ? parseInt(schoolFilter.value) : undefined,
      sortBy: 'publish_date',
      sortOrder: 'desc',
      startDate: dateRangeParams?.startDate,
      endDate: dateRangeParams?.endDate
    })
    papersData.value = papersRes.data || []
    totalPapers.value = papersRes.pagination?.total || 0
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加载数据失败'
  } finally {
    loading.value = false
  }
}

async function handleSearch() {
  currentPage.value = 1
  await loadData()
}

async function handlePageChange(page: number) {
  currentPage.value = page
  await loadData()
}

watch(dateRange, () => {
  currentPage.value = 1
  loadData()
})

watch(schoolFilter, () => {
  currentPage.value = 1
  loadData()
})
</script>

<template>
  <div class="page-container">
    <main class="main-content">
      <!-- 搜索区域 -->
      <div class="search-card">
        <!-- 搜索框 -->
        <div class="search-row">
          <div class="search-input-wrapper">
            <svg class="search-icon" viewBox="0 0 20 20" fill="currentColor">
              <path
                fill-rule="evenodd"
                d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                clip-rule="evenodd"
              />
            </svg>
            <input
              v-model="searchQuery"
              type="text"
              class="search-input"
              placeholder="搜索论文标题、作者、期刊..."
              @keyup.enter="handleSearch"
            />
          </div>
          <button class="btn-primary" @click="handleSearch">搜索</button>
        </div>

        <!-- 筛选条件 -->
        <div class="filter-row">
          <span class="filter-label">筛选：</span>

          <div class="filter-group">
            <div class="select-wrapper">
              <select v-model="schoolFilter" class="filter-select">
                <option value="all">全部院校</option>
                <option v-for="school in schoolsList" :key="school.id" :value="school.id">
                  {{ school.name }}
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

          <div class="filter-group">
            <div class="select-wrapper">
              <select v-model="dateRange" class="filter-select" @change="handleSearch">
                <option v-for="option in dateRangeOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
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
      </div>

      <!-- 结果统计栏 -->
      <div class="results-bar">
        <span class="results-count">
          共 <strong>{{ totalPapers }}</strong> 篇论文，当前显示 <strong>{{ papersData.length }}</strong> 篇
        </span>
      </div>

      <!-- 加载状态 -->
      <div v-if="loading" class="loading-state">
        <div class="loading-spinner"></div>
        <p>加载中...</p>
      </div>

      <!-- 错误状态 -->
      <div v-else-if="error" class="error-state">
        <p>⚠️ {{ error }}</p>
      </div>

      <!-- 论文列表 -->
      <div class="papers-list">
        <div v-for="(paper, index) in papersData" :key="paper.id" class="paper-item">
          <div class="paper-header">
            <span class="paper-index">{{ (currentPage - 1) * pageSize + index + 1 }}</span>
            <h3 class="paper-title">
              <a :href="paper.paper_url" target="_blank" class="paper-link">
                {{ paper.title }}
              </a>
            </h3>
          </div>
          <div class="paper-meta">
            <span class="meta-item">{{ paper.school_category }}</span>
            <span class="meta-separator">·</span>
            <span class="meta-item">{{ paper.school_name }}</span>
            <span class="meta-separator">·</span>
            <span class="meta-item">{{ paper.school_region }}</span>
            <span class="meta-separator">·</span>
            <span class="meta-item">{{ paper.source }}</span>
            <span class="meta-separator">·</span>
            <span class="meta-item">{{ paper.publish_date }}</span>
            <span class="meta-separator">·</span>
            <span class="meta-item meta-cited">被引 {{ paper.cited_count }}</span>
          </div>
        </div>
      </div>

      <!-- 分页组件 -->
      <div class="pagination-wrapper">
        <div class="pagination-info">
          共 {{ totalPapers }} 条记录，第 {{ currentPage }}/{{ Math.ceil(totalPapers / pageSize) }} 页
        </div>
        <div class="pagination-controls">
          <button 
            class="pagination-btn" 
            :disabled="currentPage === 1"
            @click="handlePageChange(1)"
          >
            首页
          </button>
          <button 
            class="pagination-btn" 
            :disabled="currentPage === 1"
            @click="handlePageChange(currentPage - 1)"
          >
            上一页
          </button>
          <span class="pagination-current">{{ currentPage }}</span>
          <button 
            class="pagination-btn" 
            :disabled="currentPage >= Math.ceil(totalPapers / pageSize)"
            @click="handlePageChange(currentPage + 1)"
          >
            下一页
          </button>
          <button 
            class="pagination-btn" 
            :disabled="currentPage >= Math.ceil(totalPapers / pageSize)"
            @click="handlePageChange(Math.ceil(totalPapers / pageSize))"
          >
            末页
          </button>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
/* 基础样式 */
.page-container {
  min-height: 100vh;
  background-color: #f5f5f5;
  font-family:
    -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
}

/* 主内容区 */
.main-content {
  margin: 0 auto;
}

/* 页面标题 */
.page-header {
  margin-bottom: 20px;
}

.page-title {
  font-size: 20px;
  font-weight: bold;
  color: #333;
  margin: 0 0 6px 0;
}

.page-desc {
  font-size: 13px;
  color: #666;
  margin: 0;
}

/* 搜索卡片 */
.search-card {
  background-color: white;
  border-radius: 4px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  padding: 20px;
  margin-bottom: 16px;
}

/* 搜索行 */
.search-row {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.search-input-wrapper {
  flex: 1;
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 12px;
  width: 18px;
  height: 18px;
  color: #999;
}

.search-input {
  width: 100%;
  height: 40px;
  padding: 0 12px 0 38px;
  font-size: 14px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  outline: none;
  transition: all 0.2s;
}

.search-input:hover {
  border-color: #1e4a7e;
}

.search-input:focus {
  border-color: #1e4a7e;
  box-shadow: 0 0 0 2px rgba(30, 74, 126, 0.1);
}

.btn-primary {
  padding: 0 24px;
  height: 40px;
  font-size: 14px;
  font-weight: 500;
  color: white;
  background-color: #1e4a7e;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-primary:hover {
  background-color: #153a63;
}

/* 筛选行 */
.filter-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.filter-label {
  font-size: 13px;
  color: #666;
}

.filter-group {
  display: flex;
  align-items: center;
}

.select-wrapper {
  position: relative;
  min-width: 120px;
}

.filter-select {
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

.filter-select:hover {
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

/* 日期选择 */
.date-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.date-label {
  font-size: 13px;
  color: #666;
  white-space: nowrap;
}

.date-input-wrapper {
  position: relative;
  width: 130px;
}

.date-input {
  width: 100%;
  height: 32px;
  padding: 0 28px 0 10px;
  font-size: 13px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  outline: none;
  transition: all 0.2s;
}

.date-input:hover,
.date-input:focus {
  border-color: #1e4a7e;
}

.date-icon {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: #999;
  pointer-events: none;
}

.date-separator {
  color: #999;
  font-size: 13px;
}

/* 复选框 */
.checkbox-wrapper {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  margin-left: 8px;
}

.checkbox-input {
  width: 14px;
  height: 14px;
  cursor: pointer;
  accent-color: #1e4a7e;
}

.checkbox-text {
  font-size: 13px;
  color: #666;
  user-select: none;
}

/* 结果栏 */
.results-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.results-count {
  font-size: 14px;
  color: #666;
}

.results-count strong {
  color: #333;
  font-weight: 600;
}

.btn-export {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  font-size: 13px;
  color: #666;
  background-color: white;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-export:hover {
  color: #1e4a7e;
  border-color: #1e4a7e;
}

.export-icon {
  width: 14px;
  height: 14px;
}

/* 论文列表 */
.papers-list {
  background-color: white;
  border-radius: 4px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  overflow: hidden;
}

.paper-item {
  padding: 16px 20px;
  border-bottom: 1px solid #f0f0f0;
  transition: background-color 0.2s;
}

.paper-item:hover {
  background-color: #fafafa;
}

.paper-item:last-child {
  border-bottom: none;
}

.paper-header {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 8px;
}

.paper-index {
  font-size: 14px;
  color: #999;
  min-width: 20px;
  font-variant-numeric: tabular-nums;
}

.paper-database {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 500;
  border-radius: 3px;
  white-space: nowrap;
}

.tag-cnki {
  color: #1e4a7e;
  background-color: #e6f7ff;
  border: 1px solid #91d5ff;
}

.tag-wos {
  color: #531dab;
  background-color: #f9f0ff;
  border: 1px solid #d3adf7;
}

.paper-title {
  flex: 1;
  margin: 0;
  font-size: 15px;
  font-weight: 500;
  line-height: 1.5;
}

.paper-link {
  color: #333;
  text-decoration: none;
  transition: color 0.2s;
}

.paper-link:hover {
  color: #1e4a7e;
  text-decoration: underline;
}

.paper-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 30px;
  flex-wrap: wrap;
}

.meta-item {
  font-size: 13px;
  color: #666;
}

.meta-separator {
  color: #ccc;
  font-size: 13px;
}

.meta-cited {
  color: #999;
}

/* 响应式 */
@media (max-width: 768px) {
  .filter-row {
    flex-direction: column;
    align-items: flex-start;
  }

  .date-group {
    flex-wrap: wrap;
  }

  .paper-meta {
    padding-left: 0;
    margin-top: 8px;
  }
}

/* 分页样式 */
.pagination-wrapper {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px;
  margin-top: 20px;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0,0,0,0.1);
}

.pagination-info {
  color: #666;
  font-size: 14px;
}

.pagination-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pagination-btn {
  padding: 6px 12px;
  border: 1px solid #ddd;
  background: #fff;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.2s;
}

.pagination-btn:hover:not(:disabled) {
  background: #f5f5f5;
  border-color: #1e4a7e;
}

.pagination-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pagination-current {
  padding: 6px 12px;
  background: #1e4a7e;
  color: #fff;
  border-radius: 4px;
  font-size: 14px;
}
</style>
