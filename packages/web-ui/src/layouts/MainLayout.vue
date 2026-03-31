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
          <span class="logo-icon" aria-hidden="true">🐱</span>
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
            <span class="version-text">v{{ version }}</span>
            <div class="theme-toggle-wrapper" @click="handleThemeToggle">
              <span class="bulb-icon" :class="{ 'bulb-on': !isDark, 'bulb-off': isDark }">
                💡
              </span>
            </div>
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
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useThemeStore } from '../stores/theme';
import { useChatStore } from '../stores/chat';
import { Expand, Fold } from '@element-plus/icons-vue';
import { configApi } from '../api/config';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const themeStore = useThemeStore();
const chatStore = useChatStore();

const isDark = computed(() => themeStore.isDark);
const isCollapsed = ref(false);
const version = ref('2026.03.31');

// 连接状态计算
const connectionStatus = computed(() => {
  if (chatStore.isConnected && chatStore.httpHealthy) {
    return { text: t('status.connected'), color: '#67c23a', icon: '🟢' };
  } else if (!chatStore.httpHealthy) {
    return { text: t('status.disconnected'), color: '#f56c6c', icon: '🔴' };
  } else {
    return { text: t('status.connecting'), color: '#e6a23c', icon: '🟡' };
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
  return router.getRoutes().filter(r => r.meta?.title);
});

const activeMenu = computed(() => route.path);

const currentTitle = computed(() => {
  return route.meta?.title || '';
});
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
  font-size: 28px;
  line-height: 1;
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
