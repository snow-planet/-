<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'

import { realDataService } from '@/data/real-data-service'

type SortField = 'rank' | 'paper_count' | 'cited_count' | 'core_ratio' | 'avg_cited'
type SortOrder = 'asc' | 'desc'

const searchQuery = ref('')
const categoryFilter = ref('all')
const regionFilter = ref('all')
const sortField = ref<SortField>('rank')
const sortOrder = ref<SortOrder>('asc')

const rankingData = ref<any[]>([])
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    const data = await realDataService.loadData()
    rankingData.value = data.rankings || []
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加载数据失败'
  } finally {
    loading.value = false
  }
})

const categories = computed(() => {
  const cats = new Set(rankingData.value.map((r) => r.school.category))
  return Array.from(cats)
})

const regions = computed(() => {
  const regs = new Set(rankingData.value.map((r) => r.school.region))
  return Array.from(regs).sort()
})

const filteredData = computed(() => {
  let data = [...rankingData.value]

  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase()
    data = data.filter(
      (r) =>
        r.school.name.toLowerCase().includes(query) ||
        r.school.region.toLowerCase().includes(query),
    )
  }

  if (categoryFilter.value !== 'all') {
    data = data.filter((r) => r.school.category === categoryFilter.value)
  }

  if (regionFilter.value !== 'all') {
    data = data.filter((r) => r.school.region === regionFilter.value)
  }

  data.sort((a, b) => {
    let aVal: number, bVal: number
    switch (sortField.value) {
      case 'paper_count':
        aVal = a.paper_count
        bVal = b.paper_count
        break
      case 'cited_count':
        aVal = a.cited_count
        bVal = b.cited_count
        break
      case 'avg_cited':
        aVal = a.avg_cited
        bVal = b.avg_cited
        break
      default:
        aVal = a.rank
        bVal = b.rank
    }
    return sortOrder.value === 'asc' ? aVal - bVal : bVal - aVal
  })

  return data
})

const handleSort = (field: SortField) => {
  if (sortField.value === field) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortField.value = field
    sortOrder.value = 'desc'
  }
}

const getSortIcon = (field: SortField) => {
  if (sortField.value !== field) return '↕'
  return sortOrder.value === 'asc' ? '↑' : '↓'
}

const exportData = () => {
  alert('导出功能开发中...')
}
</script>

<template>
  <div class="page-container">
    <main class="main-content">
      <!-- 筛选区域 -->
      <div class="filter-bar">
        <div class="filter-left">
          <div class="search-wrapper">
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
              placeholder="搜索院校名称..."
            />
          </div>

          <div class="select-wrapper">
            <select v-model="categoryFilter" class="filter-select">
              <option value="all">全部类别</option>
              <option v-for="cat in categories" :key="cat" :value="cat">
                {{ cat }}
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

          <div class="select-wrapper">
            <select v-model="regionFilter" class="filter-select">
              <option value="all">全部地区</option>
              <option v-for="reg in regions" :key="reg" :value="reg">
                {{ reg }}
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

      <!-- 统计信息 -->
      <div class="stats-bar">
        共 <strong>{{ filteredData.length }}</strong> 所院校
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

      <!-- 排名表格 -->
      <div class="table-card">
        <div class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th class="th-sortable th-center" style="width: 70px" @click="handleSort('rank')">
                  <span>排名</span>
                  <span class="sort-icon">{{ getSortIcon('rank') }}</span>
                </th>
                <th class="th-left">院校名称</th>
                <th class="th-left">类别</th>
                <th class="th-left">地区</th>
                <th class="th-sortable th-right" @click="handleSort('paper_count')">
                  <span>论文数</span>
                  <span class="sort-icon">{{ getSortIcon('paper_count') }}</span>
                </th>
                <th class="th-sortable th-right" @click="handleSort('cited_count')">
                  <span>被引次数</span>
                  <span class="sort-icon">{{ getSortIcon('cited_count') }}</span>
                </th>
                <th class="th-sortable th-right" @click="handleSort('avg_cited')">
                  <span>篇均被引</span>
                  <span class="sort-icon">{{ getSortIcon('avg_cited') }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in filteredData" :key="item.school.id" class="table-row">
                <td class="td-center">
                  <span
                    class="rank-badge"
                    :class="item.rank <= 3 ? 'rank-badge-top' : 'rank-badge-normal'"
                  >
                    {{ item.rank }}
                  </span>
                </td>
                <td>
                  {{ item.school.name }}
                </td>
                <td class="td-text">
                  {{ item.school.category.replace('院校', '') }}
                </td>
                <td class="td-text">{{ item.school.region }}</td>
                <td class="td-number td-strong">
                  {{ item.paper_count.toLocaleString() }}
                </td>
                <td class="td-number">
                  {{ item.cited_count.toLocaleString() }}
                </td>
                <td class="td-number">
                  {{ item.avg_cited }}
                </td>
              </tr>
            </tbody>
          </table>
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

/* 筛选栏 */
.filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
  background-color: white;
  border-radius: 4px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  margin-bottom: 16px;
}

.filter-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
}

/* 搜索框 */
.search-wrapper {
  position: relative;
  width: 280px;
}

.search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: #999;
}

.search-input {
  width: 100%;
  height: 36px;
  padding: 0 12px 0 36px;
  font-size: 13px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  background-color: white;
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

/* 下拉选择框 */
.select-wrapper {
  position: relative;
  min-width: 140px;
}

.filter-select {
  width: 100%;
  height: 36px;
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

/* 导出按钮 */
.btn-export {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 16px;
  height: 36px;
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
  width: 16px;
  height: 16px;
}

/* 统计栏 */
.stats-bar {
  font-size: 14px;
  color: #666;
  margin-bottom: 12px;
}

.stats-bar strong {
  color: #333;
  font-weight: 600;
}

/* 表格卡片 */
.table-card {
  background-color: white;
  border-radius: 4px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  overflow: hidden;
}

.table-wrapper {
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.data-table thead {
  background-color: #fafafa;
  border-bottom: 1px solid #e8e8e8;
}

.data-table th {
  padding: 12px 16px;
  font-weight: 500;
  color: #666;
  white-space: nowrap;
  user-select: none;
}

.th-sortable {
  cursor: pointer;
  transition: color 0.2s;
}

.th-sortable:hover {
  color: #1e4a7e;
}

.th-sortable span {
  display: inline-flex;
  align-items: center;
}

.sort-icon {
  margin-left: 4px;
  font-size: 11px;
  color: #999;
}

.th-center {
  text-align: center;
}
.th-left {
  text-align: left;
}
.th-right {
  text-align: right;
}

.data-table td {
  padding: 14px 16px;
  border-bottom: 1px solid #f0f0f0;
}

.table-row {
  transition: background-color 0.2s;
}

.table-row:hover {
  background-color: #fafafa;
}

.td-center {
  text-align: center;
}
.td-number {
  text-align: right;
  color: #666;
  font-variant-numeric: tabular-nums;
}
.td-strong {
  color: #333;
  font-weight: 500;
}
.td-text {
  color: #666;
}

/* 排名徽章 */
.rank-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 4px;
  font-size: 14px;
  font-weight: bold;
  color: white;
}

.rank-badge-top {
  background-color: #1e4a7e;
}

.rank-badge-normal {
  background-color: #999;
}

/* 变动指示 */
.change-up {
  color: #389e0d;
  font-size: 12px;
  font-weight: 500;
}

.change-down {
  color: #cf1322;
  font-size: 12px;
  font-weight: 500;
}

.change-none {
  color: #999;
  font-size: 12px;
}

/* 学校链接 */
.school-link {
  color: #333;
  font-weight: 500;
  text-decoration: none;
  transition: color 0.2s;
}

.school-link:hover {
  color: #1e4a7e;
  text-decoration: underline;
}

/* 响应式 */
@media (max-width: 768px) {
  .filter-bar {
    flex-direction: column;
    align-items: flex-start;
  }

  .filter-left {
    flex-wrap: wrap;
    width: 100%;
  }

  .search-wrapper {
    width: 100%;
  }
}
</style>
