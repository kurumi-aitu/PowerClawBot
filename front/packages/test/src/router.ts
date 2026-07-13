import { createRouter, createWebHistory } from 'vue-router';
import { useUserStore } from '@xyxandwxx/agent-chat';

/** 标识初始化是否完成（由 App.vue 设置） */
let isAppInitialized = false;

/** 设置初始化状态（供 App.vue 调用） */
export const setAppInitialized = (value: boolean) => {
  isAppInitialized = value;
};

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'Login',
      component: () => import('./views/Login.vue')
    },
    {
      path: '/',
      name: 'Chat',
      component: () => import('./views/Chat.vue'),
      meta: { requiresAuth: true }
    }
  ]
});

// 路由守卫：未登录跳转到登录页
router.beforeEach((to) => {
  // 初始化完成前，允许所有路由通过
  if (!isAppInitialized) {
    return;
  }

  const userStore = useUserStore();

  if (to.meta.requiresAuth && !userStore.isLoggedIn) {
    return { name: 'Login' };
  }
  if (to.name === 'Login' && userStore.isLoggedIn) {
    return { name: 'Chat' };
  }
});

export default router;
