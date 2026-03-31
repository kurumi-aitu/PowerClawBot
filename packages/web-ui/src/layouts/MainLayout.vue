<template>
  <el-container class="main-layout">
    <el-aside width="200px" class="sidebar">
      <div class="logo">
        <h2>Power Claw Bot</h2>
      </div>
      <el-menu
        :default-active="activeMenu"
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
          <span>{{ t(`menu.${route.name?.toString().toLowerCase()}`) }}</span>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="header">
        <div class="header-content">
          <h3>{{ currentTitle }}</h3>
          <div class="header-actions">
            <el-switch
              v-model="isDark"
              @change="themeStore.toggleTheme"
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
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useThemeStore } from '../stores/theme';
import { Moon, Sunny } from '@element-plus/icons-vue';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const themeStore = useThemeStore();

const isDark = computed(() => themeStore.isDark);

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
}

.logo {
  padding: 20px;
  text-align: center;
  border-bottom: 1px solid var(--el-border-color);
}

.logo h2 {
  margin: 0;
  font-size: 18px;
  background: linear-gradient(45deg, #409eff, #67c23a);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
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
</style>
