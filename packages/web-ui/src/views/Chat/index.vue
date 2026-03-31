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
    <div class="messages-area">
      <div
        v-for="(msg, index) in chatStore.messages"
        :key="index"
        :class="['message', msg.type]"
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
        :placeholder="t('chat.input_placeholder')"
        @keydown.ctrl.enter="sendMessage"
      />
      <el-button type="primary" @click="sendMessage" :disabled="!chatStore.isConnected">
        {{ t('chat.send') }}
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { useChatStore } from '../../stores/chat';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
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
const md = new MarkdownIt();

onMounted(async () => {
  chatStore.connect();

  // Load agents list from API
  try {
    const response = await axios.get('/api/agents');
    agents.value = response.data;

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
  padding: 10px;
  border-radius: 8px;
}

.message.user {
  background-color: #e3f2fd;
}

.message.assistant {
  background-color: #f5f5f5;
}

.message.error {
  background-color: #ffebee;
}

.message-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 5px;
  font-size: 12px;
  color: #666;
}

/* Input Area Styles */
.input-area {
  padding: 20px;
  border-top: 1px solid var(--el-border-color);
  display: flex;
  gap: 10px;
}
</style>
