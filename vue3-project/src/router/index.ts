import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'dashboard',
      component: () => import('@/views/dashboard/DashboardView.vue'),
    },
    {
      path: '/ranking',
      name: 'ranking',
      component: () => import('@/views/ranking/RankingView.vue'),
    },
    {
      path: '/papers',
      name: 'papers',
      component: () => import('@/views/papers/PapersView.vue'),
    },
    {
      path: '/compare',
      name: 'compare',
      component: () => import('@/views/compare/CompareView.vue'),
    },
    {
      path: '/spider',
      name: 'spider',
      component: () => import('@/views/spider/SpiderView.vue'),
    },
    
  ],
})

export default router