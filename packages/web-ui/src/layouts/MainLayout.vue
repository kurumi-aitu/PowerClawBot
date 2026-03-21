<template>
  <el-container class="main-layout">
    <el-aside width="240px" class="sidebar">
      <div class="logo">
        <el-icon :size="28"><ChatDotRound /></el-icon>
        <span class="logo-text">AI Workflows</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        router
        class="sidebar-menu"
        :collapse="false"
        background-color="#1a1a2e"
        text-color="#ffffff"
        active-text-color="#409eff"
      >
        <el-menu-item index="/chat">
          <el-icon><ChatDotRound /></el-icon>
          <span>聊天</span>
        </el-menu-item>
        <el-menu-item index="/settings">
          <el-icon><Setting /></el-icon>
          <span>设置</span>
        </el-menu-item>
        <el-menu-item index="/overview">
          <el-icon><DataAnalysis /></el-icon>
          <span>全局使用概览</span>
        </el-menu-item>
        <el-menu-item index="/skills">
          <el-icon><MagicStick /></el-icon>
          <span>技能管理</span>
        </el-menu-item>
        <el-menu-item index="/logs">
          <el-icon><Document /></el-icon>
          <span>日志管理</span>
        </el-menu-item>
        <el-menu-item index="/agents">
          <el-icon><User /></el-icon>
          <span>智能体管理</span>
        </el-menu-item>
        <el-menu-item index="/tools">
          <el-icon><Tools /></el-icon>
          <span>工具管理</span>
        </el-menu-item>
        <el-menu-item index="/tasks">
          <el-icon><List /></el-icon>
          <span>任务管理</span>
        </el-menu-item>
        <el-menu-item index="/knowledge">
          <el-icon><Reading /></el-icon>
          <span>知识库管理</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-container class="main-content">
      <el-header class="header">
        <div class="header-left">
          <el-breadcrumb separator="/">
            <el-breadcrumb-item>{{ currentPageTitle }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="header-right">
          <el-button type="primary" :icon="Refresh" circle @click="refreshPage" />
        </div>
      </el-header>
      <el-main class="content">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  ChatDotRound,
  Setting,
  DataAnalysis,
  MagicStick,
  Document,
  User,
  Tools,
  List,
  Reading,
  Refresh
} from '@element-plus/icons-vue'

const route = useRoute()

const activeMenu = computed(() => route.path)

const currentPageTitle = computed(() => {
  return route.meta.title as string || '首页'
})

function refreshPage() {
  location.reload()
}
</script>

<style scoped lang="scss">
.main-layout {
  width: 100%;
  height: 100vh;
  
  .sidebar {
    background-color: #1a1a2e;
    border-right: 1px solid #2d2d44;
    
    .logo {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 20px;
      color: #ffffff;
      font-size: 18px;
      font-weight: 600;
      border-bottom: 1px solid #2d2d44;
      
      .logo-text {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
      }
    }
    
    .sidebar-menu {
      border-right: none;
      height: calc(100vh - 70px);
      
      :deep(.el-menu-item) {
        margin: 4px 12px;
        border-radius: 8px;
        
        &:hover {
          background-color: rgba(64, 158, 255, 0.1);
        }
        
        &.is-active {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        }
      }
    }
  }
  
  .main-content {
    background-color: #f5f7fa;
    
    .header {
      background-color: #ffffff;
      border-bottom: 1px solid #e4e7ed;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 24px;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
      
      .header-left {
        font-size: 16px;
        font-weight: 500;
      }
      
      .header-right {
        display: flex;
        align-items: center;
        gap: 12px;
      }
    }
    
    .content {
      padding: 24px;
      overflow-y: auto;
    }
  }
}
</style>
