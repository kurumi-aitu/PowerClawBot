<template>
  <div class="chat-container">
    <!-- Messages Area (Group Chat Style) -->
    <div class="messages-area" ref="messagesContainer">
      <div v-if="allMessages.length === 0" class="empty-state">
        <el-empty :description="t('chat.empty_message')" />
      </div>
      <div
        v-for="(msg, index) in allMessages"
        :key="msg.id || index"
        :class="['message-wrapper', msg.type === 'user' && msg.from !== 'agent' ? 'user' : 'agent']"
      >
        <!-- Agent Avatar (for assistant messages and agent-to-agent messages) -->
        <div v-if="msg.type === 'assistant' || (msg.type === 'user' && msg.from === 'agent')" class="message-avatar">
          <AgentIcon :emoji="getAgentIcon(msg.from === 'agent' ? (msg.fromAgent || '') : (msg.agent || ''))" size="medium" />
        </div>

        <div
          :class="['message-bubble', msg.type === 'user' && msg.from !== 'agent' ? 'user' : (msg.type === 'assistant' || msg.from === 'agent' ? 'assistant' : msg.type), { 'message-selected': selectedMessageIndex === index }]"
          @click="selectMessage(index)"
        >
          <div class="message-header">
            <span class="message-sender">{{ getMessageSender(msg) }}</span>
            <span class="message-time">{{ formatTime(msg.timestamp) }}</span>
          </div>
          <div class="message-content" v-html="renderMessageContent(msg)"></div>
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
import AgentIcon from '../../components/AgentIcon.vue';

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
 * 获取所有消息（群聊模式），不再按 agent 过滤
 * 合并所有 agent 的消息并按时间排序
 */
const allMessages = computed(() => {
  const allMsgs: ChatMessage[] = [];

  // 收集所有 agent 的消息
  for (const agentName in chatStore.messages) {
    const agentMessages = chatStore.messages[agentName];
    allMsgs.push(...agentMessages.filter(msg =>
      (msg.type === 'assistant' || msg.type === 'user') &&
      msg.content &&
      msg.content !== ''
    ));
  }

  // 按时间戳排序
  allMsgs.sort((a, b) => {
    const timeA = new Date(a.timestamp).getTime();
    const timeB = new Date(b.timestamp).getTime();
    return timeA - timeB;
  });

  return allMsgs;
});

/**
 * 监听所有消息变化，自动滚动到底部
 */
watch(() => chatStore.messages, () => {
  scrollToBottom();
}, { deep: true });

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
 * 发送消息（群聊模式，发送到 main agent）
 */
const sendMessage = () => {
  if (!inputMessage.value.trim()) return;
  if (!chatStore.isConnected) {
    ElMessage.warning(t('chat.not_connected'));
    return;
  }

  // 群聊模式下，所有消息发送到 main agent
  chatStore.sendMessage(inputMessage.value, 'main');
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
  // 检查是否有消息
  if (allMessages.value.length === 0) {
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
 * 获取消息发送者名称
 */
const getMessageSender = (msg: ChatMessage) => {
  if (msg.type === 'user') {
    // 用户消息
    if (msg.from === 'agent' && msg.fromAgent) {
      // Agent 间消息
      return msg.fromAgent;
    }
    return t('chat.message_type.user');
  } else if (msg.type === 'assistant') {
    // 智能体消息，显示 agent 名称
    return msg.agent || t('chat.message_type.assistant');
  } else if (msg.type === 'error') {
    return t('chat.message_type.error');
  } else if (msg.type === 'system') {
    return t('chat.message_type.system');
  }
  return msg.type;
};

/**
 * 获取 agent 的图标
 */
const getAgentIcon = (agentName: string): string => {
  const agent = chatStore.agents.find(a => a.name === agentName);
  // 从 agent.description 或其他地方获取 icon，这里暂时返回默认图标
  // TODO: 需要在 Agent 接口中添加 icon 字段
  return '🤖';
};

/**
 * 渲染消息内容
 * 对于 agent 间消息，添加 @agent 前缀
 */
const renderMessageContent = (msg: ChatMessage): string => {
  if (!msg.content) return '';

  let content = msg.content;

  // 如果是 agent 发给另一个 agent 的消息
  if (msg.type === 'user' && msg.from === 'agent' && msg.fromAgent) {
    // 添加 @agent 前缀
    content = `@${msg.agent}\n${content}`;
  }

  return md.render(content);
};
</script>

<style scoped>
.chat-container {
  height: 100%;
  display: flex;
  flex-direction: column;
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

/* Message Wrapper - WeChat Style Group Chat */
.message-wrapper {
  display: flex;
  margin-bottom: 16px;
  gap: 8px;
  width: 100%;
  max-width: 100%;
}

.message-wrapper.user {
  justify-content: flex-end;
  padding-left: 80px;
}

.message-wrapper.agent {
  justify-content: flex-start;
  padding-right: 80px;
}

/* Agent Avatar (only for agent messages) */
.message-avatar {
  flex-shrink: 0;
  margin-top: 4px;
  align-self: flex-start;
}

/* Message Bubble */
.message-bubble {
  display: flex;
  flex-direction: column;
  max-width: 70%;
  min-width: 100px;
  padding: 10px 14px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
  word-wrap: break-word;
  overflow-wrap: break-word;
  width: fit-content;
}

.message-bubble:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
}

.message-bubble.message-selected {
  box-shadow: 0 0 0 2px var(--el-color-primary), 0 2px 8px rgba(64, 158, 255, 0.3);
}

/* User Message (right side, blue) */
.message-bubble.user {
  background: linear-gradient(135deg, var(--el-color-primary) 0%, var(--el-color-primary-light-3) 100%);
  color: #fff;
  border-bottom-right-radius: 2px;
  align-self: flex-end;
}

/* Agent Message (left side, gray) */
.message-bubble.assistant {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
  border-bottom-left-radius: 2px;
  align-self: flex-start;
}

/* Error Message */
.message-bubble.error {
  background: var(--el-color-error-light-9);
  color: var(--el-color-error);
  border: 1px solid var(--el-color-error-light-5);
  border-bottom-left-radius: 2px;
  align-self: flex-start;
}

/* Message Header */
.message-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
  font-size: 12px;
  gap: 12px;
}

.message-sender {
  font-weight: 600;
  font-size: 13px;
}

.message-bubble.user .message-sender {
  color: rgba(255, 255, 255, 0.95);
}

.message-bubble.assistant .message-sender {
  color: var(--el-color-primary);
}

.message-time {
  font-size: 11px;
  opacity: 0.7;
  white-space: nowrap;
}

.message-bubble.user .message-time {
  color: rgba(255, 255, 255, 0.85);
}

/* Message Content */
.message-content {
  line-height: 1.6;
  word-wrap: break-word;
  overflow-wrap: break-word;
  width: 100%;
  min-width: 0;
}

.message-bubble.user .message-content {
  color: #fff;
}

.message-bubble.assistant .message-content {
  color: var(--el-text-color-primary);
}

.message-content :deep(p) {
  margin: 0 0 8px 0;
  word-wrap: break-word;
  overflow-wrap: break-word;
}

.message-content :deep(p:last-child) {
  margin-bottom: 0;
}

/* 列表样式 */
.message-content :deep(ol),
.message-content :deep(ul) {
  margin: 8px 0;
  padding-left: 24px;
  word-wrap: break-word;
  overflow-wrap: break-word;
}

.message-content :deep(ol) {
  list-style-type: decimal;
}

.message-content :deep(ul) {
  list-style-type: disc;
}

.message-content :deep(li) {
  margin: 4px 0;
  word-wrap: break-word;
  overflow-wrap: break-word;
}

/* 代码样式 */
.message-content :deep(code) {
  background-color: rgba(0, 0, 0, 0.1);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'Courier New', Consolas, monospace;
  font-size: 0.9em;
  word-wrap: break-word;
  overflow-wrap: break-word;
}

.message-bubble.user .message-content :deep(code) {
  background-color: rgba(255, 255, 255, 0.2);
}

.message-content :deep(pre) {
  background-color: var(--el-fill-color);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 8px 0;
  max-width: 100%;
}

.message-bubble.user .message-content :deep(pre) {
  background-color: rgba(0, 0, 0, 0.2);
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
