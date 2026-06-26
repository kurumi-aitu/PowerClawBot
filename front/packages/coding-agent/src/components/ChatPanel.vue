<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { WarningFilled, Monitor, ArrowLeft, HomeFilled } from '@element-plus/icons-vue'
import { TimelineChatLayout, useChatStore } from '@xyxandwxx/agent-chat'
import { logout } from '../api/codingAgent'
import '@xyxandwxx/agent-chat/style.css'

const props = defineProps<{
  disabled?: boolean
  sessionId?: string
}>()

const router = useRouter()
const chatStore = useChatStore()

// 是否禁用聊天
const isDisabled = computed(() => props.disabled ?? false)

// 返回上一页
const goBack = () => {
  router.back()
}

// 返回主页
const goHome = () => {
  router.push('/dashboard')
}

// 注册 token 失效回调：WebSocket 认证失败或 HTTP 401/403 时自动登出，回到登录页
const handleTokenExpired = (code: string, message: string) => {
  console.warn('[CodingAgent] Token 失效:', code, message)
  ElMessage.error('登录已过期，请重新登录')
  logout()
}

onMounted(() => {
  chatStore.setOnTokenExpired(handleTokenExpired)

  // 用路由 sessionId 连接，TimelineChatLayout 的 watcher 检测到已连接会跳过
  if (props.sessionId) {
    chatStore.connect(props.sessionId)
  }
})

// 卸载时清理 token 失效回调（传空函数避免残留引用）
onUnmounted(() => {
  chatStore.setOnTokenExpired(() => {})
})

</script>

<template>
  <div class="chat-panel">
    <!-- 头部工具栏 -->
    <header class="chat-panel__header">
      <div class="chat-panel__header-left">
        <!-- Logo -->
        <div class="chat-panel__logo">
          <el-icon :size="18" color="#fff"><Monitor /></el-icon>
        </div>
        <h1 class="chat-panel__title">AI 编程助手</h1>

        <el-divider direction="vertical" />

        <!-- 导航按钮 -->
        <el-button text size="small" @click="goBack" title="返回">
          <el-icon><ArrowLeft /></el-icon>
          <span>返回</span>
        </el-button>
        <el-button text size="small" @click="goHome" title="主页">
          <el-icon><HomeFilled /></el-icon>
          <span>主页</span>
        </el-button>
      </div>
      <div class="chat-panel__header-right">
        <!-- 连接状态 -->
        <el-tag v-if="chatStore.isConnected" type="success" size="small" effect="dark">已连接</el-tag>
        <el-tag v-else type="info" size="small" effect="dark">未连接</el-tag>
      </div>
    </header>

    <!-- TimelineChatLayout 聊天区域 -->
    <div class="chat-panel__body" :class="{ 'chat-panel__body--disabled': isDisabled }">
      <!-- 未初始化时显示提示 -->
      <div v-if="isDisabled" class="chat-panel__disabled-overlay">
        <el-icon :size="48" color="#e6a23c"><WarningFilled /></el-icon>
        <h3>工作空间未初始化</h3>
        <p>请先在右侧上传模板并初始化工作空间</p>
      </div>

      <!-- 聊天组件 -->
      <TimelineChatLayout
        v-else
        ref="chatLayoutRef"
        theme="dark"
        :is-user-default-avatar="true"
        :show-agent-info="true"
        :show-tokens-bar="true"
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
  padding: 8px 16px;
  border-bottom: 1px solid #30363d;
  background-color: #161B22;
  flex-shrink: 0;
}

.chat-panel__header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chat-panel__header-right {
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
  position: relative;
}

.chat-panel__body--disabled {
  display: flex;
  align-items: center;
  justify-content: center;
}

.chat-panel__disabled-overlay {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 32px;
  text-align: center;
}

.chat-panel__disabled-overlay h3 {
  margin: 0;
  font-size: 18px;
  color: #e6a23c;
}

.chat-panel__disabled-overlay p {
  margin: 0;
  font-size: 14px;
  color: #8b949e;
}
</style>
