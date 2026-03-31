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
            <el-switch
              v-model="isDark"
              @change="themeStore.toggleTheme"
              :class="{ 'theme-animating': themeStore.isAnimating }"
              :active-action-icon="Moon"
              :inactive-action-icon="Sunny"
            />
          </div>
        </div>
      </el-header>

      <el-main class="main-content">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useThemeStore } from '../stores/theme';
import { Moon, Sunny, Expand, Fold } from '@element-plus/icons-vue';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const themeStore = useThemeStore();

const isDark = computed(() => themeStore.isDark);
const isCollapsed = ref(false);

const toggleSidebar = () => {
  isCollapsed.value = !isCollapsed.value;
};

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

.main-content {
  background-color: var(--el-bg-color-page);
}

.theme-animating {
  animation: theme-pulse 0.6s ease-in-out;
}

@keyframes theme-pulse {
  0%, 100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.2);
  }
}
</style>
