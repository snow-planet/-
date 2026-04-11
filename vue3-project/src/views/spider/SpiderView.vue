<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { spiderApi } from '@/api/client'
import { apiClient } from '@/api/client'

const tasks = ref<any[]>([])
const stats = ref<any>(null)
const loading = ref(true)
const currentPage = ref(1)
const totalPages = ref(1)
const statusFilter = ref('')
const activeTasks = ref<any[]>([])
let activeTimer: number | null = null

const showStartDialog = ref(false)
const showLogDialog = ref(false)
const selectedTask = ref<any>(null)
const taskLogs = ref<any[]>([])

const startForm = ref({
  task_type: 'cnki',
  update_type: 'all', // 'all': 所有学校, 'selected': 选择学校
  school_id: '',
  max_pages: null // null表示无限制
})

const schools = ref<any[]>([])
const pythonStatus = ref<{ success: boolean; version: string; error?: string } | null>(null)
const clientStatus = ref<{ connected: boolean; hasCookies: boolean }>({ connected: false, hasCookies: false })

onMounted(async () => {
  await loadPythonStatus()
  await loadClientStatus()
  await loadSchools()
  await loadTasks()
  await loadStats()
  await loadActiveTasks()
  activeTimer = setInterval(loadActiveTasks, 3000)
})

async function loadPythonStatus() {
  try {
    const res = await spiderApi.testPython()
    if (res.data?.success) {
      pythonStatus.value = res.data.data
    } else {
      pythonStatus.value = { success: false, version: '', error: '检测失败' }
    }
  } catch (e) {
    pythonStatus.value = { success: false, version: '', error: '连接失败' }
  }
}

async function loadClientStatus() {
  try {
    const res = await spiderApi.getClientStatus()
    if (res.data?.success) {
      clientStatus.value = res.data.data
    }
  } catch (e) {
    clientStatus.value = { connected: false, hasCookies: false }
  }
}

async function handleTriggerLogin() {
  try {
    const res = await spiderApi.triggerLogin()
    if (res.data?.success) {
      alert('已触发本地客户端，请查看本地浏览器完成登录')
    }
  } catch (e) {
    alert('触发失败，请确保本地客户端已启动')
  }
}

onUnmounted(() => {
  if (activeTimer) clearInterval(activeTimer)
})

async function loadSchools() {
  try {
    const res = await apiClient.getSchools()
    schools.value = res.data || []
  } catch (e) {
    console.error('加载学校失败:', e)
  }
}

async function loadTasks() {
  try {
    loading.value = true
    const res = await spiderApi.getTasks({
      page: currentPage.value,
      limit: 15,
      status: statusFilter.value || undefined
    })
    if (res.data?.success) {
      tasks.value = res.data.data || []
      totalPages.value = res.data.pagination?.totalPages || 1
    }
  } catch (e) {
    console.error('加载任务失败:', e)
  } finally {
    loading.value = false
  }
}

async function loadStats() {
  try {
    const res = await spiderApi.getStats()
    if (res.data?.success) {
      stats.value = res.data.data
    }
  } catch (e) {
    console.error('加载统计失败:', e)
  }
}

async function loadActiveTasks() {
  try {
    const res = await spiderApi.getActiveTasks()
    if (res.data?.success) {
      activeTasks.value = res.data.data || []
    }
  } catch (e) {
    console.error('加载运行中任务失败:', e)
  }
}

async function handleStartTask() {
  if (!pythonStatus.value?.success) {
    alert('Python环境未就绪，无法启动爬虫，请检查后端服务')
    return
  }
  try {
    const taskData: any = {
      task_type: startForm.value.task_type,
      update_type: startForm.value.update_type
    }
    
    // 如果是选择学校模式才添加school_id
    if (startForm.value.update_type === 'selected' && startForm.value.school_id) {
      taskData.school_id = parseInt(startForm.value.school_id)
    }
    
    // 如果指定了页数才添加max_pages
    if (startForm.value.max_pages && startForm.value.max_pages > 0) {
      taskData.max_pages = startForm.value.max_pages
    }
    
    const res = await spiderApi.createTask(taskData)
    if (res.data?.success) {
      const taskId = res.data.data.taskId
      await spiderApi.startTask(taskId)
      showStartDialog.value = false
      startForm.value = { task_type: 'cnki', update_type: 'all', school_id: '', max_pages: null }
      await loadTasks()
      await loadActiveTasks()
    }
  } catch (e) {
    console.error('启动任务失败:', e)
  }
}

function handleUpdateTypeChange() {
  if (startForm.value.update_type === 'all') {
    startForm.value.school_id = ''
  }
}

async function handleStopTask(taskId: number) {
  try {
    await spiderApi.stopTask(taskId)
    await loadTasks()
    await loadActiveTasks()
  } catch (e) {
    console.error('停止任务失败:', e)
  }
}

async function handleDeleteTask(taskId: number) {
  if (!confirm('确定要删除这个任务吗？')) return
  try {
    await spiderApi.deleteTask(taskId)
    await loadTasks()
  } catch (e) {
    console.error('删除任务失败:', e)
  }
}

async function viewTaskLogs(task: any) {
  selectedTask.value = task
  try {
    const res = await spiderApi.getTaskLogs(task.id)
    if (res.data?.success) {
      taskLogs.value = res.data.data || []
    }
  } catch (e) {
    console.error('加载日志失败:', e)
  }
  showLogDialog.value = true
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

function getStatusClass(status: string) {
  const map: Record<string, string> = {
    pending: 'status-pending',
    running: 'status-running',
    completed: 'status-completed',
    failed: 'status-failed'
  }
  return map[status] || ''
}

function formatDate(dateStr: string) {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('zh-CN')
}

function formatDuration(start: string, end: string) {
  if (!start || !end) return '-'
  const diff = new Date(end).getTime() - new Date(start).getTime()
  const minutes = Math.floor(diff / 60000)
  const seconds = Math.floor((diff % 60000) / 1000)
  return `${minutes}分${seconds}秒`
}
</script>

<template>
  <div class="page-container">
    <main class="main-content">
      <div class="page-header">
        <h1 class="page-title">爬虫控制台</h1>
        <p class="page-desc">管理爬虫任务，监控爬取进度</p>
      </div>

      <div class="stats-cards">
        <div class="stat-card">
          <div class="stat-value">{{ stats?.stats?.find(s => s.status === 'completed')?.count || 0 }}</div>
          <div class="stat-label">已完成</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{{ stats?.stats?.find(s => s.status === 'running')?.count || 0 }}</div>
          <div class="stat-label">运行中</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{{ stats?.stats?.find(s => s.status === 'failed')?.count || 0 }}</div>
          <div class="stat-label">失败</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{{ stats?.stats?.find(s => s.status === 'pending')?.count || 0 }}</div>
          <div class="stat-label">等待中</div>
        </div>
      </div>

      <div class="env-status" :class="pythonStatus?.success ? 'env-ok' : 'env-error'">
        <span class="env-label">Python环境:</span>
        <span v-if="pythonStatus?.success" class="env-value">{{ pythonStatus.version }}</span>
        <span v-else class="env-value">{{ pythonStatus?.error || '未连接' }}</span>
      </div>

      <div class="env-status" :class="clientStatus?.connected ? 'env-ok' : 'env-error'">
        <span class="env-label">本地客户端:</span>
        <span v-if="clientStatus?.connected" class="env-value">
          {{ clientStatus?.hasCookies ? '已登录 ✅' : '已连接(未登录)' }}
        </span>
        <span v-else class="env-value">未连接</span>
        <button v-if="clientStatus?.connected && !clientStatus?.hasCookies" class="btn-text" @click="handleTriggerLogin">登录</button>
      </div>

      <div class="action-bar">
        <button class="btn-primary" @click="showStartDialog = true">
          <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
            <path d="M8 5v14l11-7z"/>
          </svg>
          开始爬虫
        </button>
        <select v-model="statusFilter" class="filter-select" @change="loadTasks">
          <option value="">全部状态</option>
          <option value="pending">等待中</option>
          <option value="running">运行中</option>
          <option value="completed">已完成</option>
          <option value="failed">失败</option>
        </select>
      </div>

      <div class="tasks-table">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>任务类型</th>
              <th>学校</th>
              <th>状态</th>
              <th>进度</th>
              <th>创建时间</th>
              <th>耗时</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="task in tasks" :key="task.id">
              <td>{{ task.id }}</td>
              <td>
                <span class="task-type">{{ 
                  task.task_type === 'cnki' ? '知网' : 
                  task.task_type === 'wos_crawl' ? 'Web of Science' : 
                  task.task_type 
                }}</span>
              </td>
              <td>{{ task.school_name || '-' }}</td>
              <td>
                <span class="status-badge" :class="getStatusClass(task.status)">
                  {{ getStatusText(task.status) }}
                </span>
              </td>
              <td>
                <div class="progress-bar">
                  <div class="progress-fill" :style="{ width: task.progress + '%' }"></div>
                </div>
                <span class="progress-text">{{ task.progress || 0 }}%</span>
              </td>
              <td>{{ formatDate(task.created_at) }}</td>
              <td>{{ formatDuration(task.start_time, task.end_time) }}</td>
              <td>
                <div class="action-btns">
                  <button class="btn-text" @click="viewTaskLogs(task)">日志</button>
                  <button 
                    v-if="task.status === 'running'" 
                    class="btn-text btn-stop"
                    @click="handleStopTask(task.id)"
                  >停止</button>
                  <button class="btn-text btn-delete" @click="handleDeleteTask(task.id)">删除</button>
                </div>
              </td>
            </tr>
            <tr v-if="tasks.length === 0 && !loading">
              <td colspan="8" class="empty-cell">暂无任务数据</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="pagination">
        <button 
          class="pagination-btn" 
          :disabled="currentPage === 1"
          @click="currentPage--; loadTasks()"
        >上一页</button>
        <span class="pagination-info">第 {{ currentPage }} / {{ totalPages }} 页</span>
        <button 
          class="pagination-btn" 
          :disabled="currentPage >= totalPages"
          @click="currentPage++; loadTasks()"
        >下一页</button>
      </div>
    </main>

    <div v-if="showStartDialog" class="modal-overlay" @click="showStartDialog = false">
      <div class="modal" @click.stop>
        <div class="modal-header">
          <h3>开始爬虫</h3>
          <button class="modal-close" @click="showStartDialog = false">&times;</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>爬虫类型</label>
            <select v-model="startForm.task_type" class="form-control">
              <option value="cnki">知网(CNKI)</option>
              <option value="wos_crawl">Web of Science</option>
            </select>
          </div>
          <div class="form-group">
            <label>更新范围</label>
            <select v-model="startForm.update_type" class="form-control" @change="handleUpdateTypeChange">
              <option value="all">所有学校（完整更新）</option>
              <option value="selected">选择学校（增量更新）</option>
            </select>
            <p class="form-hint" v-if="startForm.update_type === 'all'">⚠️ 将爬取所有学校的所有论文数据（无页数限制）</p>
            <p class="form-hint" v-if="startForm.update_type === 'selected'">⚠️ 只更新选中的学校数据</p>
          </div>
          <div class="form-group" v-if="startForm.update_type === 'selected'">
            <label>选择学校</label>
            <select v-model="startForm.school_id" class="form-control" required>
              <option value="">请选择学校</option>
              <option v-for="school in schools" :key="school.id" :value="school.id">
                {{ school.name }}
              </option>
            </select>
          </div>
          <div class="form-group">
            <label>爬取页数限制（可选）</label>
            <input 
              v-model.number="startForm.max_pages" 
              type="number" 
              class="form-control" 
              min="1" 
              placeholder="留空表示无限制"
            />
            <p class="form-hint">建议：完整更新建议留空，测试时可设置1-2页</p>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" @click="showStartDialog = false">取消</button>
          <button class="btn-primary" @click="handleStartTask">确认开始</button>
        </div>
      </div>
    </div>

    <div v-if="showLogDialog" class="modal-overlay" @click="showLogDialog = false">
      <div class="modal modal-lg" @click.stop>
        <div class="modal-header">
          <h3>任务日志 - #{{ selectedTask?.id }}</h3>
          <button class="modal-close" @click="showLogDialog = false">&times;</button>
        </div>
        <div class="modal-body">
          <div class="log-list">
            <div 
              v-for="(log, idx) in taskLogs" 
              :key="idx" 
              class="log-item"
              :class="'log-' + log.log_level"
            >
              <span class="log-time">{{ formatDate(log.created_at) }}</span>
              <span class="log-level">{{ log.log_level }}</span>
              <span class="log-message">{{ log.message }}</span>
            </div>
            <div v-if="taskLogs.length === 0" class="empty-cell">暂无日志</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.page-container {
  min-height: 100vh;
  background-color: #f5f5f5;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.main-content {
  padding: 20px;
  max-width: 1400px;
  margin: 0 auto;
}

.page-header {
  margin-bottom: 24px;
}

.page-title {
  font-size: 24px;
  font-weight: 600;
  color: #333;
  margin: 0 0 8px 0;
}

.page-desc {
  font-size: 14px;
  color: #666;
  margin: 0;
}

.stats-cards {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 16px;
}

.env-status {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-radius: 4px;
  margin-bottom: 24px;
  font-size: 14px;
}

.env-status.env-ok {
  background: #f6ffed;
  border: 1px solid #b7eb8f;
}

.env-status.env-error {
  background: #fff1f0;
  border: 1px solid #ffa39e;
}

.env-label {
  font-weight: 500;
}

.env-value {
  font-weight: 600;
}

.env-ok .env-value {
  color: #52c41a;
}

.env-error .env-value {
  color: #f5222d;
}

.stat-card {
  background: white;
  border-radius: 8px;
  padding: 20px;
  text-align: center;
  box-shadow: 0 1px 3px rgba(0,0,0,0.1);
}

.stat-value {
  font-size: 32px;
  font-weight: 700;
  color: #1e4a7e;
}

.stat-label {
  font-size: 14px;
  color: #666;
  margin-top: 4px;
}

.action-bar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  background: #1e4a7e;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.2s;
}

.btn-primary:hover {
  background: #153a63;
}

.btn-secondary {
  padding: 10px 20px;
  background: #f5f5f5;
  color: #333;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
}

.filter-select {
  padding: 8px 12px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  font-size: 14px;
}

.tasks-table {
  background: white;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0,0,0,0.1);
}

table {
  width: 100%;
  border-collapse: collapse;
}

th, td {
  padding: 12px 16px;
  text-align: left;
  border-bottom: 1px solid #f0f0f0;
}

th {
  background: #fafafa;
  font-weight: 600;
  font-size: 13px;
  color: #666;
}

td {
  font-size: 13px;
}

.task-type {
  padding: 2px 8px;
  background: #e6f7ff;
  color: #1e4a7e;
  border-radius: 3px;
  font-size: 12px;
}

.status-badge {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 3px;
  font-size: 12px;
  font-weight: 500;
}

.status-pending {
  background: #fafafa;
  color: #666;
}

.status-running {
  background: #fff7e6;
  color: #fa8c16;
}

.status-completed {
  background: #f6ffed;
  color: #52c41a;
}

.status-failed {
  background: #fff1f0;
  color: #f5222d;
}

.progress-bar {
  width: 80px;
  height: 6px;
  background: #f0f0f0;
  border-radius: 3px;
  overflow: hidden;
  display: inline-block;
  vertical-align: middle;
}

.progress-fill {
  height: 100%;
  background: #1e4a7e;
  transition: width 0.3s;
}

.progress-text {
  font-size: 12px;
  color: #666;
  margin-left: 8px;
}

.action-btns {
  display: flex;
  gap: 8px;
}

.btn-text {
  padding: 4px 8px;
  background: none;
  border: none;
  color: #1e4a7e;
  cursor: pointer;
  font-size: 12px;
}

.btn-text:hover {
  text-decoration: underline;
}

.btn-stop {
  color: #fa8c16;
}

.btn-delete {
  color: #f5222d;
}

.empty-cell {
  text-align: center;
  color: #999;
  padding: 40px !important;
}

.pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 16px;
  margin-top: 20px;
}

.pagination-btn {
  padding: 8px 16px;
  border: 1px solid #d9d9d9;
  background: white;
  border-radius: 4px;
  cursor: pointer;
}

.pagination-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pagination-info {
  font-size: 14px;
  color: #666;
}

.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal {
  background: white;
  border-radius: 8px;
  width: 400px;
  max-width: 90%;
}

.modal-lg {
  width: 600px;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid #f0f0f0;
}

.modal-header h3 {
  margin: 0;
  font-size: 16px;
}

.modal-close {
  background: none;
  border: none;
  font-size: 24px;
  cursor: pointer;
  color: #999;
}

.modal-body {
  padding: 20px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 16px 20px;
  border-top: 1px solid #f0f0f0;
}

.form-group {
  margin-bottom: 16px;
}

.form-group label {
  display: block;
  font-size: 14px;
  color: #333;
  margin-bottom: 8px;
}

.form-control {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  font-size: 14px;
}

.log-list {
  max-height: 400px;
  overflow-y: auto;
}

.log-item {
  display: flex;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid #f5f5f5;
  font-size: 13px;
}

.log-time {
  color: #999;
  min-width: 150px;
}

.log-level {
  text-transform: uppercase;
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 2px;
  min-width: 40px;
  text-align: center;
}

.log-info .log-level {
  background: #e6f7ff;
  color: #1e4a7e;
}

.log-error .log-level {
  background: #fff1f0;
  color: #f5222d;
}

.log-warning .log-level {
  background: #fff7e6;
  color: #fa8c16;
}

.log-message {
  flex: 1;
  color: #333;
}

@media (max-width: 768px) {
  .stats-cards {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
