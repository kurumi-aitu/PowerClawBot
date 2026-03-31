<template>
  <div class="chat-container">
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
import MarkdownIt from 'markdown-it';

const { t } = useI18n();
const chatStore = useChatStore();
const inputMessage = ref('');
const md = new MarkdownIt();

onMounted(() => {
  chatStore.connect();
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

.input-area {
  padding: 20px;
  border-top: 1px solid var(--el-border-color);
  display: flex;
  gap: 10px;
}
</style>
