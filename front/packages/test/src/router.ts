import { createRouter, createWebHistory } from 'vue-router';
import { getTokenStorageConfig } from '@xyxandwxx/agent-chat';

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
  const { accessTokenKey } = getTokenStorageConfig();
  const token = localStorage.getItem(accessTokenKey);
  if (to.meta.requiresAuth && !token) {
    return { name: 'Login' };
  }
  if (to.name === 'Login' && token) {
    return { name: 'Chat' };
  }
});

export default router;
