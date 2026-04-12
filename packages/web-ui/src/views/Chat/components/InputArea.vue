<template>
  <div class="input-area">
    <div v-if="connectionError" class="error-banner">
      <el-alert :title="connectionError" type="error" :closable="false" show-icon />
    </div>
    <el-input
      v-model="inputMessage"
      type="textarea"
      :rows="3"
      class="chat-input"
      :placeholder="t('chat.input_placeholder')"
      @keydown.ctrl.enter="handleSend"
      :disabled="!isConnected"
    />
    <div class="button-group">
      <el-button
        class="new-conversation-btn"
        @click="handleNewConversation"
        :disabled="!isConnected"
      >
        <el-icon><DocumentAdd /></el-icon>
        <span>{{ t('chat.new_conversation') }}</span>
      </el-button>
      <el-button
        v-if="!isLoading"
        type="primary"
        class="send-btn"
        @click="handleSend"
        :disabled="!isConnected || !inputMessage.trim()"
      >
        <el-icon><Promotion /></el-icon>
        <span>{{ t('chat.send') }}</span>
      </el-button>
      <el-button
        v-else
        type="danger"
        class="send-btn"
        @click="handleTerminate"
      >
        <el-icon><CircleClose /></el-icon>
        <span>{{ t('chat.terminate') }}</span>
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { DocumentAdd, Promotion, CircleClose } from '@element-plus/icons-vue';

interface Props {
  isConnected: boolean;
  isLoading: boolean;
  connectionError?: string | null;
}

defineProps<Props>();

const emit = defineEmits<{
  send: [message: string];
  newConversation: [];
  terminate: [];
}>();

const { t } = useI18n();
const inputMessage = ref('');

const handleSend = () => {
  if (!inputMessage.value.trim()) return;
  emit('send', inputMessage.value);
  inputMessage.value = '';
};

const handleNewConversation = () => {
  emit('newConversation');
};

const handleTerminate = () => {
  emit('terminate');
};
</script>

<style scoped>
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
