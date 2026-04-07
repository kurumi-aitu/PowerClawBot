<template>
  <div class="chat-container">
    <!-- Chat Header with Agent Selector -->
    <div class="chat-header">
      <div class="header-content">
        <span class="agent-label">{{ t('chat.current_agent') }}</span>
        <el-select
          v-model="chatStore.currentAgent"
          class="agent-selector"
          :placeholder="t('chat.select_agent')"
        >
          <el-option
            v-for="agent in agents"
            :key="agent.name"
            :label="agent.name === 'main' ? `${agent.name} (Default)` : agent.name"
            :value="agent.name"
          />
        </el-select>
      </div>
    </div>

    <!-- Messages Area -->
    <div class="messages-area" ref="messagesContainer">
      <div v-if="filteredMessages.length === 0" class="empty-state">
        <el-empty :description="t('chat.empty_message')" />
      </div>
      <div
        v-for="(msg, index) in filteredMessages"
        :key="msg.id || index"
        :class="['message-wrapper', msg.type]"
      >
        <div
          :class="['message', msg.type, { 'message-selected': selectedMessageIndex === index }]"
          @click="selectMessage(index)"
        >
        <div class="message-header">
          <span class="message-agent">{{ getMessageLabel(msg) }}</span>
          <span class="message-time">{{ formatTime(msg.timestamp) }}</span>
        </div>
        <div class="message-content" v-html="renderMarkdown(msg.content)"></div>
        <div v-if="msg.isStreaming" class="streaming-indicator">
          <span class="dot"></span>
          <span class="dot"></span>
          <span class="dot"></span>
        </div>
        </div>
      </div>
      <!-- 加载指示器 -->
      <div v-if="chatStore.isLoading" class="loading-message">
        <el-skeleton :rows="2" animated />
      </div>
    </div>

    <!-- Input Area -->
    <div class="input-area">
      <div v-if="chatStore.connectionError" class="error-banner">
        <el-alert :title="chatStore.connectionError" type="error" :closable="false" show-icon />
      </div>
      <el-input
        v-model="inputMessage"
        type="textarea"
        :rows="3"
        class="chat-input"
        :placeholder="t('chat.input_placeholder')"
        @keydown.ctrl.enter="sendMessage"
        :disabled="!chatStore.isConnected || chatStore.isLoading"
      />
      <div class="button-group">
        <el-button
          class="new-conversation-btn"
          @click="startNewConversation"
          :disabled="!chatStore.isConnected"
        >
          <el-icon><DocumentAdd /></el-icon>
          <span>{{ t('chat.new_conversation') }}</span>
        </el-button>
        <el-button
          type="primary"
          class="send-btn"
          @click="sendMessage"
          :disabled="!chatStore.isConnected || !inputMessage.trim() || chatStore.isLoading"
          :loading="chatStore.isLoading"
        >
          <el-icon><Promotion /></el-icon>
          <span>{{ t('chat.send') }}</span>
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, nextTick, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useChatStore, type ChatMessage } from '../../stores/chat.js';
import { useUserStore } from '../../stores/user.js';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import { DocumentAdd, Promotion } from '@element-plus/icons-vue';
import MarkdownIt from 'markdown-it';

const { t } = useI18n();
const router = useRouter();
const chatStore = useChatStore();
const userStore = useUserStore();
const inputMessage = ref('');
const agents = computed(() => chatStore.agents);
const selectedMessageIndex = ref<number | null>(null);
const messagesContainer = ref<HTMLElement | null>(null);
const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true
});

/**
 * 根据当前选中的 agent 过滤消息
 * 直接使用 store 中的 currentMessages 计算属性
 */
const filteredMessages = computed(() => {
  const target = chatStore.currentMessages.filter(msg => (msg.type === 'assistant' || msg.type === 'user') && (msg.content && msg.content !== ''));
  // console.log('filteredMessages:', target);
  return target;
});

/**
 * 监听当前 agent 的消息列表变化，自动滚动到底部
 */
watch(() => chatStore.currentMessages, () => {
  scrollToBottom();
}, { deep: true });

/**
 * 监听 agent 切换，自动滚动到底部
 */
watch(() => chatStore.currentAgent, () => {
  scrollToBottom();
});

/**
 * 监听认证错误码，自动跳转到登录页
 */
watch(() => chatStore.authErrorCode, (code) => {
  if (code === 'TOKEN_EXPIRED' || code === 'TOKEN_INVALID' || code === 'TOKEN_MISSING') {
    ElMessage.error(t('chat.session_expired'));
    // 清除用户状态
    userStore.logout();
    // 跳转到登录页
    setTimeout(() => {
      router.push({ name: 'Login' });
    }, 1500);
  }
});

/**
 * 滚动消息容器到底部
 */
const scrollToBottom = () => {
  nextTick(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
    }
  });
};

onMounted(async () => {
  // 连接由 App.vue 统一管理，这里只需要确保滚动
  // agents 列表会在认证成功后通过 sessionHistory 消息自动加载
  scrollToBottom();
});

/**
 * 发送消息到当前选中的 agent
 */
const sendMessage = () => {
  if (!inputMessage.value.trim()) return;
  if (!chatStore.isConnected) {
    ElMessage.warning(t('chat.not_connected'));
    return;
  }

  chatStore.sendMessage(inputMessage.value, chatStore.currentAgent);
  inputMessage.value = '';
  selectedMessageIndex.value = null;
};

/**
 * 选中指定索引的消息
 */
const selectMessage = (index: number) => {
  selectedMessageIndex.value = index;
};

/**
 * 开始新的会话对话
 * 会清空当前所有消息并创建新的 sessionId
 */
const startNewConversation = async () => {
  // 检查当前 agent 是否有消息
  if (chatStore.currentMessages.length === 0) {
    ElMessage.info(t('chat.already_empty'));
    return;
  }

  try {
    await ElMessageBox.confirm(
      t('chat.new_conversation_confirm'),
      t('common.warning'),
      {
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
        type: 'warning',
      }
    );

    // 显示加载提示
    const loadingMessage = ElMessage({
      message: t('chat.creating_new_session'),
      type: 'info',
      duration: 0,
      icon: 'Loading'
    });

    try {
      // 调用 store 的方法开始新会话
      await chatStore.startNewSession();
      inputMessage.value = '';
      selectedMessageIndex.value = null;

      // 关闭加载提示
      loadingMessage.close();
      ElMessage.success(t('chat.new_session_created'));

      // 滚动到顶部（因为是新会话）
      scrollToBottom();
    } catch (error) {
      // 关闭加载提示
      loadingMessage.close();
      const errorMessage = error instanceof Error ? error.message : t('chat.new_session_failed');
      ElMessage.error(errorMessage);
      console.error('[Chat] Failed to start new session:', error);
    }
  } catch {
    // 用户取消
  }
};

/**
 * 将 Markdown 内容渲染为 HTML
 */
const renderMarkdown = (content: string) => {
  if (!content) return '';
  return md.render(content);
};

/**
 * 格式化时间戳为本地时间字符串
 */
const formatTime = (timestamp: string) => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return date.toLocaleTimeString();
};

/**
 * 获取消息的显示标签
 * 根据消息类型返回相应的翻译文本
 */
const getMessageLabel = (msg: ChatMessage) => {
  switch (msg.type) {
    case 'user':
      return t('chat.message_type.user');
    case 'assistant':
      return msg.agent || t('chat.message_type.assistant');
    case 'error':
      return t('chat.message_type.error');
    case 'system':
      return t('chat.message_type.system');
    default:
      return msg.type;
  }
};
</script>

<style scoped>
.chat-container {
  height: 100%;
  display: flex;
  flex-direction: column;
}

/* Chat Header Styles */
.chat-header {
  padding: 16px 20px;
  border-bottom: 1px solid var(--el-border-color);
  background-color: var(--el-bg-color);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-content {
  display: flex;
  align-items: center;
  gap: 12px;
}

.agent-label {
  font-size: 14px;
  font-weight: 500;
  color: var(--el-text-color-regular);
}

.agent-selector {
  width: 200px;
}

.agent-selector :deep(.el-input__wrapper) {
  border-radius: 16px;
  border: 2px solid var(--el-border-color);
  padding: 8px 16px;
  transition: all 0.3s ease;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.06);
}

.agent-selector:hover :deep(.el-input__wrapper) {
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
}

.agent-selector :deep(.el-input__wrapper.is-focus) {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 2px var(--el-color-primary-light-8);
}

/* Messages Area Styles */
.messages-area {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.empty-state {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Message Wrapper - controls alignment */
.message-wrapper {
  display: flex;
  margin-bottom: 20px;
}

.message-wrapper.user {
  justify-content: flex-end;
}

.message-wrapper.assistant {
  justify-content: flex-start;
}

.message-wrapper.error {
  justify-content: flex-start;
}

.message-wrapper.system {
  justify-content: center;
}

.message {
  display: inline-block;
  max-width: 80%;
  width: fit-content;
  padding: 16px 20px;
  border-radius: 20px;
  cursor: pointer;
  transition: all 0.2s ease;
  border: 3px solid;
  box-shadow:
    0 4px 6px rgba(0, 0, 0, 0.1),
    0 2px 4px rgba(0, 0, 0, 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.message:hover {
  transform: translateY(-2px);
  box-shadow:
    0 10px 15px rgba(0, 0, 0, 0.15),
    0 4px 6px rgba(0, 0, 0, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.message.message-selected {
  border-color: var(--el-color-primary);
  box-shadow:
    0 0 0 2px var(--el-color-primary-light-8),
    0 10px 20px rgba(64, 158, 255, 0.25),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

.message.user {
  background: linear-gradient(135deg, var(--el-color-primary) 0%, var(--el-color-primary-light-3) 100%);
  border-color: var(--el-color-primary-light-5);
  border-bottom-right-radius: 6px;
  color: #fff;
}

.message.assistant {
  background: linear-gradient(135deg, var(--el-fill-color) 0%, var(--el-fill-color-light) 100%);
  border-color: var(--el-border-color-darker);
  border-bottom-left-radius: 6px;
}

.message.error {
  background: linear-gradient(135deg, var(--el-color-error-light-8) 0%, var(--el-color-error-light-9) 100%);
  border-color: var(--el-color-error-light-5);
  border-bottom-left-radius: 6px;
}

.message.system {
  background: linear-gradient(135deg, var(--el-color-info-light-8) 0%, var(--el-color-info-light-9) 100%);
  border-color: var(--el-color-info-light-5);
  text-align: center;
  max-width: 60%;
}

.message-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 12px;
  color: #666;
  gap: 16px;
}

.dark .message-header {
  color: #999;
}

.message.user .message-header {
  color: rgba(255, 255, 255, 0.85);
}

.message-agent {
  font-weight: 500;
  color: var(--el-color-primary);
}

.message.user .message-agent {
  color: rgba(255, 255, 255, 0.95);
}

.message-content {
  line-height: 1.6;
  padding: 0 8px;
}

.message.user .message-content {
  color: #fff;
}

.message-content :deep(p) {
  margin: 0 0 8px 0;
}

.message-content :deep(p:last-child) {
  margin-bottom: 0;
}

.message-content :deep(code) {
  background-color: var(--el-fill-color);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: monospace;
}

.message-content :deep(pre) {
  background-color: var(--el-fill-color);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
}

.message-content :deep(pre code) {
  background: none;
  padding: 0;
}

/* Streaming Indicator */
.streaming-indicator {
  display: flex;
  gap: 4px;
  margin-top: 8px;
  padding: 4px 0;
}

.streaming-indicator .dot {
  width: 6px;
  height: 6px;
  background-color: var(--el-color-primary);
  border-radius: 50%;
  animation: bounce 1.4s infinite ease-in-out both;
}

.streaming-indicator .dot:nth-child(1) {
  animation-delay: -0.32s;
}

.streaming-indicator .dot:nth-child(2) {
  animation-delay: -0.16s;
}

@keyframes bounce {
  0%, 80%, 100% {
    transform: scale(0);
  }
  40% {
    transform: scale(1);
  }
}

/* Loading Message */
.loading-message {
  display: flex;
  justify-content: flex-start;
  padding: 12px 16px;
  max-width: 80%;
}

/* Input Area Styles */
.input-area {
  padding: 20px;
  border-top: 1px solid var(--el-border-color);
  display: flex;
  gap: 12px;
  flex-direction: column;
  background-color: var(--el-bg-color);
}

.error-banner {
  margin-bottom: 8px;
}

.chat-input :deep(.el-textarea__inner) {
  border-radius: 16px;
  border: 3px solid var(--el-border-color-darker);
  padding: 16px 20px;
  background: linear-gradient(135deg, var(--el-fill-color-lighter) 0%, var(--el-bg-color) 100%);
  box-shadow:
    0 4px 6px rgba(0, 0, 0, 0.08),
    0 2px 4px rgba(0, 0, 0, 0.04),
    inset 0 1px 0 rgba(255, 255, 255, 0.15);
  transition: all 0.3s ease;
  font-size: 15px;
  line-height: 1.6;
}

.chat-input:hover :deep(.el-textarea__inner) {
  border-color: var(--el-color-primary-light-5);
  box-shadow:
    0 8px 12px rgba(0, 0, 0, 0.12),
    0 4px 6px rgba(0, 0, 0, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
  transform: translateY(-1px);
}

.chat-input:focus-within :deep(.el-textarea__inner) {
  border-color: var(--el-color-primary);
  box-shadow:
    0 0 0 3px var(--el-color-primary-light-8),
    0 8px 16px rgba(64, 158, 255, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
  transform: translateY(-1px);
}

.chat-input :deep(.el-textarea__inner::placeholder) {
  color: var(--el-text-color-placeholder);
  font-size: 14px;
}

.button-group {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
}

.new-conversation-btn {
  height: 48px;
  border-radius: 8px;
  font-size: 15px;
  padding: 0 24px;
  transition: all 0.3s ease;
}

.new-conversation-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.send-btn {
  height: 48px;
  border-radius: 8px;
  font-size: 15px;
  padding: 0 32px;
  transition: all 0.3s ease;
  font-weight: 500;
}

.send-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 4px 16px rgba(64, 158, 255, 0.4);
}

.send-btn:active:not(:disabled) {
  transform: translateY(0);
}
</style>
