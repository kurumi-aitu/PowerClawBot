import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      redirect: '/dashboard'
    },
    {
      path: '/login',
      name: 'Login',
      component: () => import('../views/LoginPage.vue')
    },
    {
      path: '/',
      component: () => import('../views/AppLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        {
          path: 'dashboard',
          name: 'Dashboard',
          component: () => import('../views/DashboardPage.vue')
        },
        {
          path: 'projects/:projectId',
          name: 'ProjectDetail',
          component: () => import('../views/ProjectDetailPage.vue')
        },
        {
          path: 'templates',
          name: 'Templates',
          component: () => import('../views/TemplatePage.vue')
        }
      ]
    },
    {
      path: '/chat/:sessionId',
      name: 'Chat',
      component: () => import('../views/MainLayout.vue'),
      meta: { requiresAuth: true }
    }
  ]
})

// 导航守卫：未登录重定向到 /login
// 使用 localStorage 检查登录状态，与 App.vue 保持一致
router.beforeEach((to, _from, next) => {
  const isLoggedIn = !!localStorage.getItem('power_claw_access_token')
  if (to.meta.requiresAuth && !isLoggedIn) {
    next('/login')
  } else {
    next()
  }
})

export default router
