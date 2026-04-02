import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
    {
        path: '/',
        redirect: '/chat'
    },
    {
        path: '/chat',
        name: 'Chat',
        component: () => import('../views/Chat/index.vue'),
        meta: { title: '聊天', icon: 'ChatDotRound' }
    },
    {
        path: '/dashboard',
        name: 'Dashboard',
        component: () => import('../views/Dashboard/index.vue'),
        meta: { title: '全局使用概览', icon: 'DataAnalysis' }
    },
    {
        path: '/agents',
        name: 'Agents',
        component: () => import('../views/Agents/index.vue'),
        meta: { title: '智能体管理', icon: 'User' }
    },
    {
        path: '/skills',
        name: 'Skills',
        component: () => import('../views/Skills/index.vue'),
        meta: { title: '技能管理', icon: 'MagicStick' }
    },
    {
        path: '/tools',
        name: 'Tools',
        component: () => import('../views/Tools/index.vue'),
        meta: { title: '工具管理', icon: 'Tools' }
    },
    {
        path: '/models',
        name: 'Models',
        component: () => import('../views/Models/index.vue'),
        meta: { title: 'AI模型配置', icon: 'Connection' }
    },
    {
        path: '/knowledge',
        name: 'Knowledge',
        component: () => import('../views/Knowledge/index.vue'),
        meta: { title: '知识库管理', icon: 'Collection' }
    },
    {
        path: '/logs',
        name: 'Logs',
        component: () => import('../views/Logs/index.vue'),
        meta: { title: '日志管理', icon: 'Document' }
    },
    {
        path: '/settings',
        name: 'Settings',
        component: () => import('../views/Settings/index.vue'),
        meta: { title: '设置', icon: 'Setting' }
    }
];

const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes
});

export default router;
