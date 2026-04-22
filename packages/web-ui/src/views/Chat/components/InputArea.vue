<template>
  <div class="input-area">
    <div v-if="connectionError" class="error-banner">
      <el-alert :title="connectionError" type="error" :closable="false" show-icon />
    </div>

    <!-- 文件列表 -->
    <div v-if="uploadedFiles.length > 0" class="uploaded-files">
      <el-tag
        v-for="(file, index) in uploadedFiles"
        :key="index"
        closable
        @close="removeFile(index)"
        class="file-tag"
      >
        <el-icon><Document /></el-icon>
        <span>{{ file.name }}</span>
        <span class="file-size">({{ formatFileSize(file.size) }})</span>
      </el-tag>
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
      <!-- 文件上传按钮 -->
      <el-upload
        ref="uploadRef"
        :auto-upload="false"
        :show-file-list="false"
        :on-change="handleFileChange"
        :before-upload="beforeUpload"
        multiple
      >
        <el-button class="upload-btn" :disabled="!isConnected || uploading">
          <el-icon><Paperclip /></el-icon>
          <span>{{ t('chat.attach_file') }}</span>
        </el-button>
      </el-upload>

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
        :disabled="!isConnected || (!inputMessage.trim() && uploadedFiles.length === 0) || uploading"
        :loading="uploading"
      >
        <el-icon><Promotion /></el-icon>
        <span>{{ uploading ? t('chat.uploading') : t('chat.send') }}</span>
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
import { DocumentAdd, Promotion, CircleClose, Paperclip, Document } from '@element-plus/icons-vue';
import { ElMessage, type UploadFile } from 'element-plus';
import { uploadApi } from '@/api/index.js';
import type { DocumentInfo, RunAgentInfo } from '@xyxandwxx/common';

interface Props {
  isConnected: boolean;
  isLoading: boolean;
  connectionError?: string | null;
}

defineProps<Props>();

const emit = defineEmits<{
  send: [message: string, documents: DocumentInfo[], targetAgent?: string | RunAgentInfo];
  newConversation: [];
  terminate: [];
}>();

const { t } = useI18n();
const inputMessage = ref('');
const uploadedFiles = ref<Array<{ name: string; size: number; file: File }>>([]);
const uploading = ref(false);
const uploadRef = ref();

// 最大文件大小：10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/**
 * 格式化文件大小
 */
const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
};

/**
 * 文件上传前的校验
 */
const beforeUpload = (file: File): boolean => {
  if (file.size > MAX_FILE_SIZE) {
    ElMessage.error(t('chat.file_size_exceeded', { name: file.name }));
    return false;
  }
  return true;
};

/**
 * 处理文件选择
 */
const handleFileChange = (file: UploadFile) => {
  if (!file.raw) return;

  // 检查文件大小
  if (file.raw.size > MAX_FILE_SIZE) {
    ElMessage.error(t('chat.file_size_exceeded', { name: file.name }));
    return;
  }

  // 添加到上传列表
  uploadedFiles.value.push({
    name: file.name,
    size: file.raw.size,
    file: file.raw
  });
};

/**
 * 移除文件
 */
const removeFile = (index: number) => {
  uploadedFiles.value.splice(index, 1);
};

/**
 * 发送消息
 */
const handleSend = async () => {
  if (!inputMessage.value.trim() && uploadedFiles.value.length === 0) return;

  let documents: DocumentInfo[] = [];

  // 如果有文件，先上传
  if (uploadedFiles.value.length > 0) {
    uploading.value = true;
    try {
      const files = uploadedFiles.value.map(item => item.file);
      const result = await uploadApi.uploadFiles(files);

      if (result.success && result.data) {
        // 直接使用返回的 DocumentInfo 数组
        documents = result.data;
      } else {
        ElMessage.error(t('chat.upload_failed') + ': ' + (result.message || t('common.error')));
        uploading.value = false;
        return;
      }
    } catch (error) {
      console.error('[InputArea] 文件上传失败:', error);
      ElMessage.error(t('chat.upload_failed') + ': ' + (error instanceof Error ? error.message : String(error)));
      uploading.value = false;
      return;
    } finally {
      uploading.value = false;
    }
  }

  // 发送消息
  emit('send', inputMessage.value, documents);

  // 清空输入框和文件列表
  inputMessage.value = '';
  uploadedFiles.value = [];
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

.upload-btn {
  height: 48px;
  border-radius: 8px;
  font-size: 15px;
  padding: 0 24px;
  transition: all 0.3s ease;
}

.upload-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.uploaded-files {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
  padding: 12px;
  background-color: var(--el-fill-color-lighter);
  border-radius: 8px;
}

.file-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
}

.file-size {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin-left: 4px;
}
</style>
