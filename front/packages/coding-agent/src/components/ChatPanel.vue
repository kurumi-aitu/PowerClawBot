<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { TimelineChatLayout, useChatStore, useUserStore } from '@xyxandwxx/agent-chat'
import '@xyxandwxx/agent-chat/style.css'

const chatStore = useChatStore()
const userStore = useUserStore()
const chatLayoutRef = ref<InstanceType<typeof TimelineChatLayout> | null>(null)

// 注册 token 失效回调：WebSocket 认证失败或 HTTP 401/403 时自动登出，回到登录页
onMounted(() => {
  chatStore.setOnTokenExpired((code, message) => {
    console.warn('[CodingAgent] Token 失效:', code, message)
    ElMessage.error('登录已过期，请重新登录')
    userStore.logout()
  })
})

// 新建会话
const handleNewSession = async () => {
  chatLayoutRef.value?.newSession()
}
</script>

<template>
  <div class="chat-panel">
    <!-- 头部 -->
    <header class="chat-panel__header">
      <div class="chat-panel__header-left">
        <div class="chat-panel__logo">
          <el-icon :size="18" color="#fff"><Monitor /></el-icon>
        </div>
        <h1 class="chat-panel__title">AI 编程助手</h1>
      </div>
      <div class="chat-panel__header-right">
        <el-button
          circle
          size="small"
          :disabled="!chatStore.isConnected"
          @click="handleNewSession"
          title="新建会话"
        >
          <el-icon><Plus /></el-icon>
        </el-button>
      </div>
    </header>

    <!-- TimelineChatLayout 聊天区域 -->
    <div class="chat-panel__body">
      <TimelineChatLayout
        ref="chatLayoutRef"
        theme="dark"
        :is-user-default-avatar="true"
      />
    </div>
  </div>
</template>

<style scoped>
.chat-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.chat-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid #30363d;
  background-color: #161B22;
  flex-shrink: 0;
}

.chat-panel__header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chat-panel__logo {
  background-color: #2563eb;
  padding: 6px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.chat-panel__title {
  font-size: 14px;
  font-weight: 600;
  color: #e6edf3;
  margin: 0;
}

.chat-panel__body {
  flex: 1;
  overflow: hidden;
  min-height: 0;
}
</style>
