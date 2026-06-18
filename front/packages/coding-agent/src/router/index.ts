import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '@xyxandwxx/agent-chat'

/** 标识初始化是否完成 */
let isAppInitialized = false

/** 设置初始化状态（供 main.ts 调用） */
export const setAppInitialized = (value: boolean) => {
  isAppInitialized = value
}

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
router.beforeEach((to, _from, next) => {
  // 初始化完成前，允许所有路由通过
  if (!isAppInitialized) {
    next()
    return
  }

  const userStore = useUserStore()

  if (to.meta.requiresAuth && !userStore.isLoggedIn) {
    next('/login')
  } else if (to.name === 'Login' && userStore.isLoggedIn) {
    next('/')
  } else {
    next()
  }
})

export default router
