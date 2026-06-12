<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useChatStore } from '@xyxandwxx/agent-chat'
import AppHeader from '../components/AppHeader.vue'
import ChatPanel from '../components/ChatPanel.vue'
import WorkspacePanel from '../components/WorkspacePanel.vue'
import { useWorkspaceStore } from '../stores/workspace'

const route = useRoute()
const chatStore = useChatStore()
const workspaceStore = useWorkspaceStore()

// 左侧聊天面板是否展开
const isSidebarOpen = ref(true)

// 从路由参数获取 sessionId
const targetSessionId = computed(() => route.params.sessionId as string)

// 工作空间是否已就绪（允许聊天）
const isWorkspaceReady = computed(() => workspaceStore.isWorkspaceInited)

// 是否已经切换过会话
const hasSwitched = ref(false)

// 监听 WebSocket 连接状态，连接成功后切换到目标会话
watch(() => chatStore.isConnected, async (connected) => {
  if (connected && targetSessionId.value && !hasSwitched.value) {
    // 等待认证完成
    await waitForAuth()
    // 如果当前会话不是目标会话，则切换
    if (chatStore.sessionId !== targetSessionId.value) {
      try {
        console.log('[MainLayout] 切换到目标会话:', targetSessionId.value)
        await chatStore.changeSession(targetSessionId.value)
        hasSwitched.value = true
      } catch (error) {
        console.error('[MainLayout] 切换会话失败:', error)
      }
    } else {
      hasSwitched.value = true
    }
  }
}, { immediate: true })

// 等待认证完成
const waitForAuth = () => {
  return new Promise<void>((resolve) => {
    if (chatStore.sessionId) {
      resolve()
      return
    }
    const unwatch = watch(() => chatStore.sessionId, (id) => {
      if (id) {
        unwatch()
        resolve()
      }
    })
    // 超时保护
    setTimeout(() => {
      unwatch()
      resolve()
    }, 5000)
  })
}

// 路由参数变化时重置切换状态
watch(() => route.params.sessionId, () => {
  hasSwitched.value = false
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
