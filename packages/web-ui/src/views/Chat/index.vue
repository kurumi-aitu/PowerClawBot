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
      <div
        v-for="(msg, index) in chatStore.messages"
        :key="index"
        :class="['message', msg.type, { 'message-selected': selectedMessageIndex === index }]"
        @click="selectMessage(index)"
      >
        <div class="message-header">
          <span class="message-agent">{{ msg.agent || msg.type }}</span>
          <span class="message-time">{{ formatTime(msg.timestamp) }}</span>
        </div>
        <div class="message-content" v-html="renderMarkdown(msg.content)"></div>
      </div>
    </div>

    <!-- Input Area -->
    <div class="input-area">
      <el-input
        v-model="inputMessage"
        type="textarea"
        :rows="3"
        class="chat-input"
        :placeholder="t('chat.input_placeholder')"
        @keydown.ctrl.enter="sendMessage"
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
          :disabled="!chatStore.isConnected"
        >
          <el-icon><Promotion /></el-icon>
          <span>{{ t('chat.send') }}</span>
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { useChatStore } from '../../stores/chat';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import { DocumentAdd, Promotion } from '@element-plus/icons-vue';
import MarkdownIt from 'markdown-it';
import axios from 'axios';

interface Agent {
  name: string;
  description: string;
}

const { t } = useI18n();
const chatStore = useChatStore();
const inputMessage = ref('');
const agents = ref<Agent[]>([]);
const selectedMessageIndex = ref<number | null>(null);
const messagesContainer = ref<HTMLElement | null>(null);
const md = new MarkdownIt();

onMounted(async () => {
  chatStore.connect();

  // Load agents list from API
  try {
    const response = await axios.get('/api/agents');
    agents.value = response.data.data;

    console.log('Loaded agents:', agents);
    // Ensure 'main' agent exists in list
    if (!agents.value.find(a => a.name === 'main')) {
      agents.value.unshift({ name: 'main', description: 'Default agent' });
    }
  } catch (error) {
    console.error('Failed to load agents:', error);
    ElMessage.error(t('chat.load_agents_error'));
    // Fallback to 'main' agent
    agents.value = [{ name: 'main', description: 'Default agent' }];
  }
});

onUnmounted(() => {
  chatStore.disconnect();
});

const sendMessage = () => {
  if (!inputMessage.value.trim()) return;
  chatStore.sendMessage(inputMessage.value, chatStore.currentAgent);
  inputMessage.value = '';
  selectedMessageIndex.value = null;
};

const selectMessage = (index: number) => {
  selectedMessageIndex.value = index;
};

const startNewConversation = async () => {
  if (chatStore.messages.length === 0) {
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

    // 清空消息
    chatStore.messages = [];
    inputMessage.value = '';
    selectedMessageIndex.value = null;
    ElMessage.success(t('chat.conversation_cleared'));
  } catch {
    // 用户取消
  }
};

const renderMarkdown = (content: string) => {
  return md.render(content);
};

const formatTime = (timestamp: string) => {
  return new Date(timestamp).toLocaleTimeString();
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

/* Messages Area Styles */
.messages-area {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.message {
  margin-bottom: 15px;
  padding: 12px 16px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  border: 2px solid transparent;
}

.message:hover {
  transform: translateX(2px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.message.message-selected {
  border-color: var(--el-color-primary);
  box-shadow: 0 2px 12px rgba(64, 158, 255, 0.3);
}

.message.user {
  background-color: var(--el-color-primary-light-9);
}

.message.assistant {
  background-color: var(--el-fill-color-light);
}

.message.error {
  background-color: var(--el-color-error-light-9);
}

.message-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 12px;
  color: #666;
}

.dark .message-header {
  color: #999;
}

.message-content {
  line-height: 1.6;
}

/* Input Area Styles */
.input-area {
  padding: 20px;
  border-top: 1px solid var(--el-border-color);
  display: flex;
  gap: 12px;
  flex-direction: column;
}

.chat-input {
  transition: all 0.3s ease;
}

.chat-input:hover :deep(.el-textarea__inner) {
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
}

.chat-input:focus-within :deep(.el-textarea__inner) {
  box-shadow: 0 2px 16px rgba(64, 158, 255, 0.2);
  border-color: var(--el-color-primary);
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
