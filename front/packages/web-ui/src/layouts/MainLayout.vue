<template>
  <el-container class="main-layout">
    <el-aside :width="isCollapsed ? '64px' : '200px'" class="sidebar">
      <div
        class="logo"
        role="button"
        tabindex="0"
        :aria-label="isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
        :aria-expanded="!isCollapsed"
        @click="toggleSidebar"
        @keydown.enter="toggleSidebar"
        @keydown.space.prevent="toggleSidebar"
      >
        <div class="logo-content">
          <img src="/logo.jpg" alt="PowerClawBot Logo" class="logo-icon" />
          <transition name="fade">
            <h2 v-show="!isCollapsed" class="logo-text">PowerClawBot</h2>
          </transition>
        </div>
      </div>

      <el-menu
        :default-active="activeMenu"
        :collapse="isCollapsed"
        router
        :background-color="isDark ? '#1f1f1f' : '#ffffff'"
        :text-color="isDark ? '#ffffff' : '#303133'"
      >
        <el-menu-item
          v-for="route in menuRoutes"
          :key="route.path"
          :index="route.path"
        >
          <el-icon><component :is="route.meta.icon" /></el-icon>
          <template #title>
            <span>{{ t(`menu.${typeof route.name === 'string' ? route.name.toLowerCase() : 'unknown'}`) }}</span>
          </template>
        </el-menu-item>
      </el-menu>

      <div
        class="collapse-trigger"
        role="button"
        tabindex="0"
        :aria-label="isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
        :aria-expanded="!isCollapsed"
        @click="toggleSidebar"
        @keydown.enter="toggleSidebar"
        @keydown.space.prevent="toggleSidebar"
      >
        <el-icon>
          <Expand v-if="isCollapsed" />
          <Fold v-else />
        </el-icon>
      </div>
    </el-aside>

    <el-container>
      <el-header class="header">
        <div class="header-content">
          <h3>{{ currentTitle }}</h3>
          <div class="header-actions">
            <el-tooltip :content="connectionStatus.text" placement="bottom">
              <div class="connection-status">
                <span class="status-dot" :style="{ backgroundColor: connectionStatus.color }"></span>
                <span class="status-text">{{ connectionStatus.text }}</span>
              </div>
            </el-tooltip>
            <el-button
              type="primary"
              size="small"
              plain
              @click="openVibeCoding"
            >
              {{ t('menu.vibecoding') }}
            </el-button>
            <span class="version-text">v{{ version }}</span>
            <div class="theme-toggle-wrapper" @click="handleThemeToggle">
              <span class="bulb-icon" :class="{ 'bulb-on': !isDark, 'bulb-off': isDark }">
                💡
              </span>
            </div>
            <el-dropdown @command="handleUserCommand">
              <div class="user-info">
                <el-avatar :size="32" :style="{ backgroundColor: userStore.isAdmin ? '#409eff' : '#67c23a' }">
                  {{ userStore.user?.username?.charAt(0).toUpperCase() }}
                </el-avatar>
                <span class="username">{{ userStore.user?.username }}</span>
              </div>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item disabled>
                    <div class="user-role">
                      <el-tag :type="userStore.isAdmin ? 'primary' : 'success'" size="small">
                        {{ userStore.isAdmin ? t('user.admin') : t('user.user') }}
                      </el-tag>
                    </div>
                  </el-dropdown-item>
                  <el-dropdown-item command="changePassword">
                    <el-icon><Lock /></el-icon>
                    修改密码
                  </el-dropdown-item>
                  <el-dropdown-item divided command="logout">
                    <el-icon><SwitchButton /></el-icon>
                    {{ t('user.logout') }}
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
        </div>
      </el-header>

      <!-- Theme Ripple Overlay -->
      <transition name="ripple">
        <div
          v-if="themeStore.isAnimating && themeStore.rippleOrigin"
          class="theme-ripple-overlay"
          :style="rippleStyle"
        />
      </transition>

      <el-main class="main-content">
        <router-view />
      </el-main>
    </el-container>
  </el-container>

  <!-- 修改密码对话框 -->
  <el-dialog
    v-model="changePasswordVisible"
    title="修改密码"
    width="420px"
    :close-on-click-modal="false"
  >
    <el-form
      ref="passwordFormRef"
      :model="passwordForm"
      :rules="passwordRules"
      label-width="100px"
    >
      <el-form-item label="当前密码" prop="oldPassword">
        <el-input
          v-model="passwordForm.oldPassword"
          type="password"
          placeholder="请输入当前密码"
          show-password
        />
      </el-form-item>
      <el-form-item label="新密码" prop="newPassword">
        <el-input
          v-model="passwordForm.newPassword"
          type="password"
          placeholder="请输入新密码"
          show-password
        />
      </el-form-item>
      <el-form-item label="确认密码" prop="confirmPassword">
        <el-input
          v-model="passwordForm.confirmPassword"
          type="password"
          placeholder="请确认新密码"
          show-password
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="changePasswordVisible = false">取消</el-button>
      <el-button type="primary" :loading="changePasswordLoading" @click="submitChangePassword">
        确认修改
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, reactive, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus';
import { useThemeStore } from '../stores/theme.js';
import { useChatStore } from '../stores/index.js';
import { useUserStore } from '../stores/index.js';
import { Expand, Fold, SwitchButton, Lock } from '@element-plus/icons-vue';
import { configApi, usersApi } from '../api/index.js';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const themeStore = useThemeStore();
const chatStore = useChatStore();
const userStore = useUserStore();

const isDark = computed(() => themeStore.isDark);
const isCollapsed = ref(false);
const version = ref('2026.04.11');

// 连接状态计算（优先显示 HTTP 健康状态）
const connectionStatus = computed(() => {
  if (chatStore.isConnected) {
    return { text: t('status.connected'), color: '#67c23a', icon: '🟢' };
  } else {
    return { text: t('status.disconnected'), color: '#f56c6c', icon: '🔴' };
  }
});

// 加载版本号
onMounted(async () => {
  try {
    const res = await configApi.get();
    if (res.success && res.data?.version) {
      version.value = res.data.version;
    }
  } catch (error) {
    console.error('Failed to load version:', error);
  }

  // WebSocket 连接由 App.vue 统一管理
});

const toggleSidebar = () => {
  isCollapsed.value = !isCollapsed.value;
};

const handleThemeToggle = (event: MouseEvent) => {
  themeStore.toggleTheme(event);
};

// 计算扩散动画样式
const rippleStyle = computed(() => {
  if (!themeStore.rippleOrigin) return {};

  const { x, y } = themeStore.rippleOrigin;
  const maxRadius = Math.sqrt(
    Math.pow(window.innerWidth, 2) + Math.pow(window.innerHeight, 2)
  );

  return {
    left: `${x}px`,
    top: `${y}px`,
    '--max-radius': `${maxRadius}px`
  };
});

const menuRoutes = computed(() => {
  return router.getRoutes().filter(r => {
    // 过滤掉登录和注册页面
    if (!r.meta?.title || r.meta?.title === '登录' || r.meta?.title === '注册') {
      return false;
    }
    // 如果路由需要管理员权限，检查当前用户是否是管理员
    if (r.meta?.requiresAdmin && !userStore.isAdmin) {
      return false;
    }
    return true;
  });
});

const activeMenu = computed(() => route.path);

const currentTitle = computed(() => {
  return route.meta?.title || '';
});

// 打开 Vibe Coding 页面，携带当前用户 token
const openVibeCoding = () => {
  const token = userStore.token;
  if (!token) return;

  const isDev = import.meta.env.DEV;
  let url: string;
  if (isDev) {
    // 开发环境跳转到 vibe-coding 的独立端口
    url = `http://localhost:5174?token=${encodeURIComponent(token)}`;
  } else {
    // 生产环境使用同域路径
    url = `/vibecoding?token=${encodeURIComponent(token)}`;
  }
  window.open(url, '_blank');
};

// 处理用户下拉菜单命令
const handleUserCommand = async (command: string) => {
  if (command === 'logout') {
    try {
      await ElMessageBox.confirm(
        t('user.logoutConfirm'),
        t('user.logoutTitle'),
        {
          confirmButtonText: t('user.confirm'),
          cancelButtonText: t('user.cancel'),
          type: 'warning'
        }
      );

      await userStore.logout();
      ElMessage.success(t('user.logoutSuccess'));
      router.push('/login');
    } catch (error: any) {
      if (error !== 'cancel') {
        console.error('Logout error:', error);
      }
    }
  } else if (command === 'changePassword') {
    changePasswordVisible.value = true;
    passwordForm.oldPassword = '';
    passwordForm.newPassword = '';
    passwordForm.confirmPassword = '';
  }
};

// 修改密码相关
const changePasswordVisible = ref(false);
const changePasswordLoading = ref(false);
const passwordFormRef = ref<FormInstance>();

const passwordForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: ''
});

const validateConfirmPassword = (rule: any, value: any, callback: any) => {
  if (value === '') {
    callback(new Error('请再次输入新密码'));
  } else if (value !== passwordForm.newPassword) {
    callback(new Error('两次输入的密码不一致'));
  } else {
    callback();
  }
};

const passwordRules: FormRules = {
  oldPassword: [
    { required: true, message: '请输入当前密码', trigger: 'blur' },
    { min: 6, message: '密码至少需要6个字符', trigger: 'blur' }
  ],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码至少需要6个字符', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请确认新密码', trigger: 'blur' },
    { validator: validateConfirmPassword, trigger: 'blur' }
  ]
};

const submitChangePassword = async () => {
  if (!passwordFormRef.value) return;

  try {
    const valid = await passwordFormRef.value.validate();
    if (!valid) return;

    changePasswordLoading.value = true;
    const response = await usersApi.changePassword({
      oldPassword: passwordForm.oldPassword,
      newPassword: passwordForm.newPassword
    });

    if (!response.success) {
      throw new Error(response.error || '修改密码失败');
    }

    ElMessage.success('密码修改成功，请重新登录');
    changePasswordVisible.value = false;

    // 强制登出并跳转到登录页
    await userStore.logout();
    router.push('/login');
  } catch (error: any) {
    console.error('Change password error:', error);
    ElMessage.error(error.message || '修改密码失败，请稍后重试');
  } finally {
    changePasswordLoading.value = false;
  }
};
</script>

<style scoped>
.main-layout {
  height: 100vh;
}

.sidebar {
  border-right: 1px solid var(--el-border-color);
  transition: width 0.3s ease;
  position: relative;
}

.logo {
  padding: 20px;
  text-align: center;
  border-bottom: 1px solid var(--el-border-color);
  cursor: pointer;
  user-select: none;
}

.logo-content {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.logo-icon {
  width: 36px;
  height: 36px;
  object-fit: contain;
  flex-shrink: 0;
}

.logo-text {
  margin: 0;
  font-size: 18px;
  background: linear-gradient(45deg, #ff6b35, #f7931e);
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  white-space: nowrap;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.collapse-trigger {
  position: absolute;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border-radius: 50%;
  background-color: var(--el-fill-color-light);
  transition: all 0.3s ease;
}

.collapse-trigger:hover {
  background-color: var(--el-fill-color);
  transform: translateX(-50%) scale(1.1);
}

.collapse-trigger .el-icon {
  font-size: 18px;
}

.header {
  border-bottom: 1px solid var(--el-border-color);
  display: flex;
  align-items: center;
}

.header-content {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-actions {
  display: flex;
  gap: 15px;
  align-items: center;
}

.connection-status {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 12px;
  background-color: var(--el-fill-color-light);
  transition: all 0.3s ease;
}

.connection-status:hover {
  background-color: var(--el-fill-color);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

.status-text {
  font-size: 12px;
  color: var(--el-text-color-regular);
  font-weight: 500;
}

.version-text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-weight: 500;
}

.theme-toggle-wrapper {
  cursor: pointer;
  padding: 8px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s ease;
  background-color: var(--el-fill-color-light);
}

.theme-toggle-wrapper:hover {
  background-color: var(--el-fill-color);
  transform: scale(1.1);
}

.bulb-icon {
  font-size: 20px;
  display: inline-block;
  transition: all 0.3s ease;
  filter: grayscale(0);
}

.bulb-icon.bulb-on {
  filter: brightness(1.5) drop-shadow(0 0 8px rgba(255, 193, 7, 0.6));
}

.bulb-icon.bulb-off {
  filter: grayscale(0.8) brightness(0.7);
}

.main-content {
  background-color: var(--el-bg-color-page);
}

.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
  border-radius: 20px;
  cursor: pointer;
  transition: all 0.3s ease;
  background-color: var(--el-fill-color-light);
}

.user-info:hover {
  background-color: var(--el-fill-color);
}

.username {
  font-size: 14px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.user-role {
  display: flex;
  justify-content: center;
  padding: 4px 0;
}

/* Theme Ripple Animation */
.theme-ripple-overlay {
  position: fixed;
  border-radius: 50%;
  background: var(--el-bg-color);
  pointer-events: none;
  z-index: 9999;
  transform: translate(-50%, -50%);
  width: 0;
  height: 0;
}

.ripple-enter-active {
  animation: ripple-expand 0.6s ease-out;
}

.ripple-leave-active {
  opacity: 0;
}

@keyframes ripple-expand {
  0% {
    width: 0;
    height: 0;
    opacity: 1;
  }
  100% {
    width: calc(var(--max-radius) * 2);
    height: calc(var(--max-radius) * 2);
    opacity: 0;
  }
}
</style>
