<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import ChatPanel from '../components/ChatPanel.vue'
import WorkspacePanel from '../components/WorkspacePanel.vue'
import AppHeader from '../components/AppHeader.vue'
import { useWorkspaceStore } from '../stores/workspace'

const route = useRoute()
const workspaceStore = useWorkspaceStore()

// 左侧聊天面板是否展开
const isSidebarOpen = ref(true)

// 从路由参数获取 sessionId
const sessionId = computed(() => route.params.sessionId as string)

// 工作空间是否已就绪（允许聊天）
const isWorkspaceReady = computed(() => workspaceStore.isWorkspaceInited)

// 初始化会话
onMounted(async () => {
  if (sessionId.value) {
    await workspaceStore.initWorkspace(sessionId.value)
  }
})

// 监听路由参数变化
watch(() => route.params.sessionId, async (newSessionId) => {
  if (newSessionId && typeof newSessionId === 'string') {
    await workspaceStore.initWorkspace(newSessionId)
  }
})
</script>

<template>
  <div class="chat-page">
    <AppHeader />

    <div class="chat-page__body">
      <!-- 左侧聊天面板（支持折叠） -->
      <div
        class="sidebar"
        :class="{ 'sidebar--collapsed': !isSidebarOpen }"
      >
        <div class="sidebar__inner">
          <ChatPanel :disabled="!isWorkspaceReady" />
        </div>
      </div>

      <!-- 右侧工作区面板 -->
      <WorkspacePanel
        :is-sidebar-open="isSidebarOpen"
        @toggle-sidebar="isSidebarOpen = !isSidebarOpen"
      />
    </div>
  </div>
</template>

<style scoped>
.chat-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  width: 100%;
  background-color: #0E1117;
  color: #c9d1d9;
  font-family: system-ui, -apple-system, sans-serif;
  overflow: hidden;
}

.chat-page__body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

/* 左侧聊天面板 */
.sidebar {
  height: 100%;
  width: 450px;
  border-right: 1px solid #30363d;
  background-color: #0E1117;
  flex-shrink: 0;
  transition: width 0.3s ease-in-out;
  overflow: hidden;
}

.sidebar--collapsed {
  width: 0;
  border-right: none;
}

/* 固定宽度防止折叠时内容压缩变形 */
.sidebar__inner {
  width: 450px;
  height: 100%;
}

@media (max-width: 1024px) {
  .sidebar {
    width: 400px;
  }
  .sidebar__inner {
    width: 400px;
  }
}
</style>
