<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'

interface Props {
  lastSync?: string
}

const props = withDefaults(defineProps<Props>(), {
  lastSync: (() => {
    const today = new Date()
    const year = today.getFullYear()
    const month = String(today.getMonth() + 1).padStart(2, '0')
    const day = String(today.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  })(),
})

const route = useRoute()
const router = useRouter()

const navItems = [
  { href: '/', label: '数据总览' },
  { href: '/ranking', label: '院校排名' },
  { href: '/papers', label: '论文检索' },
  { href: '/compare', label: '对比分析' },
  { href: '/spider', label: '爬虫控制' },
]

const isActive = (href: string) => {
  if (href === '/') {
    return route.path === href
  }
  return route.path.startsWith(href)
}

const navigateTo = (href: string) => {
  router.push(href)
}
</script>

<template>
  <header class="header">
    <!-- 顶部信息栏 -->
    <div class="header-top">
      <span class="header-brand">广西警察学院</span>
      <span class="header-update">数据最后更新：{{ props.lastSync }}</span>
    </div>

    <!-- 主导航栏 -->
    <div class="header-main">
      <!-- 左侧：标题 -->
      <div class="header-title-section">
        <div class="header-divider"></div>
        <div class="header-title-wrap">
          <h1 class="header-title">公安科技项目监测平台</h1>
          <p class="header-subtitle">全国公安院校学术成果监测系统</p>
        </div>
      </div>

      <!-- 中间：导航菜单 -->
      <nav class="header-nav">
        <button
          v-for="item in navItems"
          :key="item.href"
          @click="navigateTo(item.href)"
          :class="['nav-item', { 'nav-item-active': isActive(item.href) }]"
        >
          {{ item.label }}
        </button>
      </nav>

      <!-- 右侧：用户信息 -->
      <div class="header-user">
        <svg
          class="user-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
        <span>管理员</span>
      </div>
    </div>
  </header>
</template>

<style scoped>
.header {
  background-color: #1e4a7e;
  color: white;
}

/* 顶部信息栏 */
.header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  height: 40px;
  background-color: #1e4a7e;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.header-brand {
  font-size: 14px;
  font-weight: 500;
}

.header-update {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.8);
}

/* 主导航栏 */
.header-main {
  display: flex;
  align-items: center;
  gap: 32px;
  height: 56px;
  padding: 0 24px;
}

/* 标题区域 */
.header-title-section {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-right: 32px;
  border-right: 1px solid rgba(255, 255, 255, 0.2);
}

.header-divider {
  width: 3px;
  height: 24px;
  background-color: rgba(255, 255, 255, 0.3);
}

.header-title {
  font-size: 18px;
  font-weight: bold;
  margin: 0;
  line-height: 1.2;
}

.header-subtitle {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
  margin: 2px 0 0 0;
}

/* 导航菜单 */
.header-nav {
  display: flex;
  align-items: center;
  gap: 4px;
}

.nav-item {
  padding: 8px 20px;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.9);
  background: transparent;
  border: none;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.2s;
}

.nav-item:hover {
  color: white;
  background-color: rgba(255, 255, 255, 0.1);
}

.nav-item-active {
  background-color: white !important;
  color: #1e4a7e !important;
  font-weight: 500;
}

/* 用户信息 */
.header-user {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.9);
  cursor: pointer;
}

.user-icon {
  width: 16px;
  height: 16px;
}

/* 响应式 */
@media (max-width: 768px) {
  .header-main {
    flex-wrap: wrap;
    height: auto;
    padding: 12px 24px;
  }

  .header-title-section {
    border-right: none;
    padding-right: 0;
  }

  .header-nav {
    order: 3;
    width: 100%;
    margin-top: 12px;
  }
}
</style>
