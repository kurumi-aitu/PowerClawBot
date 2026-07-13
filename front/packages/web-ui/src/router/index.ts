import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useUserStore } from '../stores/index.js';

/** 标识初始化是否完成（由 App.vue 设置） */
let isAppInitialized = false;

/** 设置初始化状态（供 App.vue 调用） */
export const setAppInitialized = (value: boolean) => {
  isAppInitialized = value;
};

const routes: RouteRecordRaw[] = [
    {
        path: '/login',
        name: 'Login',
        component: () => import('../views/Login/index.vue'),
        meta: { title: '登录', requiresAuth: false }
    },
    // 注册页面已禁用
    // {
    //     path: '/register',
    //     name: 'Register',
    //     component: () => import('../views/Register/index.vue'),
    //     meta: { title: '注册', requiresAuth: false }
    // },
    {
        path: '/',
        redirect: '/chat',
        meta: { requiresAuth: true }
    },
    {
        path: '/chat',
        name: 'Chat',
        component: () => import('../views/Chat/index.vue'),
        meta: { title: '聊天', icon: 'ChatDotRound', requiresAuth: true }
    },
    {
        path: '/dashboard',
        name: 'Dashboard',
        component: () => import('../views/Dashboard/index.vue'),
        meta: { title: '全局使用概览', icon: 'DataAnalysis', requiresAuth: true }
    },
    {
        path: '/agents',
        name: 'Agents',
        component: () => import('../views/Agents/index.vue'),
        meta: { title: '智能体管理', icon: 'User', requiresAuth: true }
    },
    {
        path: '/agent-groups',
        name: 'AgentGroups',
        component: () => import('../views/AgentGroups/index.vue'),
        meta: { title: '智能体组编排', icon: 'Collection', requiresAuth: true }
    },
    {
        path: '/skills',
        name: 'Skills',
        component: () => import('../views/Skills/index.vue'),
        meta: { title: '技能管理', icon: 'MagicStick', requiresAuth: true }
    },
    {
        path: '/tools',
        name: 'Tools',
        component: () => import('../views/Tools/index.vue'),
        meta: { title: '工具管理', icon: 'Tools', requiresAuth: true }
    },
    {
        path: '/models',
        name: 'Models',
        component: () => import('../views/Models/index.vue'),
        meta: { title: 'AI模型配置', icon: 'Connection', requiresAuth: true }
    },
    {
        path: '/jobs',
        name: 'JobTimeline',
        component: () => import('../views/JobTimeline/index.vue'),
        meta: { title: '任务列表', icon: 'List', requiresAuth: true }
    },
    {
        path: '/logs',
        name: 'Logs',
        component: () => import('../views/LogsView/index.vue'),
        meta: { title: '日志管理', icon: 'Document', requiresAuth: true, requiresAdmin: true }
    },
    {
        path: '/user-agent-mapping',
        name: 'UserAgentMapping',
        component: () => import('../views/UserAgentMapping/index.vue'),
        meta: {
            title: '用户Agent匹配',
            icon: 'Link',
            requiresAuth: true,
            requiresAdmin: true  // 仅管理员可访问
        }
    },
    {
        path: '/knowledge',
        name: 'Knowledge',
        component: () => import('../views/Knowledge/index.vue'),
        meta: { title: '知识库', icon: 'Collection', requiresAuth: true }
    },
    // Workspace 功能已移至聊天页面的侧边栏
    // {
    //     path: '/workspace',
    //     name: 'Workspace',
    //     component: () => import('../views/Workspace/index.vue'),
    //     meta: { title: '当前会话工作目录', icon: 'Folder', requiresAuth: true }
    // },
    {
        path: '/settings',
        name: 'Settings',
        component: () => import('../views/Settings/index.vue'),
        meta: { title: '设置', icon: 'Setting', requiresAuth: true }
    }
];

const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes
});

// 路由守卫
router.beforeEach((to, from, next) => {
    // 初始化完成前，允许所有路由通过（避免初始化期间误重定向到登录页）
    if (!isAppInitialized) {
        next();
        return;
    }

    const userStore = useUserStore();
    const requiresAuth = to.matched.some(record => record.meta.requiresAuth);
    const requiresAdmin = to.matched.some(record => record.meta.requiresAdmin);

    // 如果页面需要认证但用户未登录
    if (requiresAuth && !userStore.isLoggedIn) {
        next({
            path: '/login',
            query: { redirect: to.fullPath }
        });
    }
    // 如果页面需要管理员权限但用户不是管理员
    else if (requiresAdmin && !userStore.isAdmin) {
        ElMessage.error('该页面仅管理员可访问');
        next('/');
    }
    // 如果已登录用户访问登录或注册页面，重定向到首页
    else if ((to.path === '/login' || to.path === '/register') && userStore.isLoggedIn) {
        next('/');
    }
    // 其他情况正常跳转
    else {
        next();
    }
});

export default router;
