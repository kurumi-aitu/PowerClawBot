<template>
  <div class="input-area">
    <div v-if="connectionError" class="error-banner">
      <el-alert :title="connectionError" type="error" :closable="false" show-icon />
    </div>

    <!-- Mention Tag -->
    <div v-if="selectedMention" class="mention-tag-wrapper">
      <el-tag
        :type="selectedMention.type === 'agent' ? 'primary' : 'success'"
        closable
        @close="removeMention"
        class="mention-tag"
      >
        <el-icon><Avatar v-if="selectedMention.type === 'agent'" /><UserFilled v-else /></el-icon>
        <span>{{ selectedMention.name }}</span>
      </el-tag>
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

    <!-- Mention 面板 -->
    <div v-show="showMentionPanel" ref="mentionPanelRef" class="mention-panel">
      <div v-if="filteredItems.length === 0" class="mention-empty">
        {{ t('common.search') }}...
      </div>
      <div v-else class="mention-list">
        <div
          v-for="(item, index) in filteredItems"
          :key="`${item.type}-${item.name}`"
          :class="['mention-item', { 'mention-item--active': index === selectedMentionIndex }]"
          @click="selectMention(item)"
          @mouseenter="selectedMentionIndex = index"
        >
          <el-icon class="mention-item__icon">
            <Avatar v-if="item.type === 'agent'" />
            <UserFilled v-else />
          </el-icon>
          <div class="mention-item__info">
            <div class="mention-item__name">{{ item.name }}</div>
            <div v-if="item.describe" class="mention-item__desc">{{ item.describe }}</div>
          </div>
          <el-tag size="small" :type="item.type === 'agent' ? 'primary' : 'success'" class="mention-item__type">
            {{ item.type === 'agent' ? 'Agent' : 'Group' }}
          </el-tag>
        </div>
      </div>
    </div>

    <el-input
      ref="inputRef"
      v-model="inputMessage"
      type="textarea"
      :rows="3"
      class="chat-input"
      :placeholder="t('chat.input_placeholder')"
      @input="handleInput"
      @keydown="handleKeyDown"
      :disabled="!isConnected"
    />
    <div class="button-group">
      <!-- @ 提及按钮 -->
      <el-button
        class="mention-btn"
        @click="handleAtButtonClick"
        :disabled="!isConnected"
        title="@ 提及智能体或智能体组"
      >
        <span class="at-icon">@</span>
      </el-button>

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
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  DocumentAdd,
  Promotion,
  CircleClose,
  Paperclip,
  Document,
  Avatar,
  UserFilled,
} from '@element-plus/icons-vue';
import { ElMessage, type UploadFile, type InputInstance } from 'element-plus';
import { uploadApi, agentsApi, agentGroupsApi } from '@/api/index.js';
import type { DocumentInfo } from '@xyxandwxx/common';
import type { IAgent, AgentGroup } from '@xyxandwxx/common';

interface Props {
  isConnected: boolean;
  isLoading: boolean;
  connectionError?: string | null;
}

defineProps<Props>();

const emit = defineEmits<{
  send: [message: string, documents: DocumentInfo[], mention?: { type: 'agent' | 'group'; name: string }];
  newConversation: [];
  terminate: [];
}>();

const { t } = useI18n();
const inputMessage = ref('');
const uploadedFiles = ref<Array<{ name: string; size: number; file: File }>>([]);
const uploading = ref(false);
const uploadRef = ref();
const inputRef = ref<InputInstance>();

// Mention 相关状态
const agents = ref<IAgent[]>([]);
const groups = ref<AgentGroup[]>([]);
const showMentionPanel = ref(false);
const mentionQuery = ref('');
const mentionStartIndex = ref(-1);
const selectedMentionIndex = ref(0);
const selectedMention = ref<{ type: 'agent' | 'group'; name: string } | null>(null);
const mentionPanelRef = ref<HTMLElement>();

// 最大文件大小：10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/**
 * 加载智能体和智能体组
 */
onMounted(async () => {
  try {
    const [agentsRes, groupsRes] = await Promise.all([
      agentsApi.getAll(),
      agentGroupsApi.getAll(),
    ]);
    if (agentsRes.success && agentsRes.data) {
      agents.value = agentsRes.data;
    }
    if (groupsRes.success && groupsRes.data) {
      groups.value = groupsRes.data;
    }
  } catch (error) {
    console.error('[InputArea] Failed to load agents/groups:', error);
  }
  document.addEventListener('mousedown', handleClickOutside);
});

onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside);
});

/**
 * 点击外部关闭 mention 面板
 */
const handleClickOutside = (e: MouseEvent) => {
  if (
    mentionPanelRef.value &&
    !mentionPanelRef.value.contains(e.target as Node) &&
    inputRef.value?.input !== e.target
  ) {
    showMentionPanel.value = false;
  }
};

/**
 * 过滤 mention 列表
 */
const filteredItems = computed(() => {
  const query = mentionQuery.value.toLowerCase();
  const filteredAgents = agents.value
    .filter(
      (a) =>
        a.name.toLowerCase().includes(query) ||
        (a.describe && a.describe.toLowerCase().includes(query))
    )
    .map((a) => ({ type: 'agent' as const, name: a.name, describe: a.describe }));
  const filteredGroups = groups.value
    .filter(
      (g) =>
        g.name.toLowerCase().includes(query) ||
        (g.describe && g.describe.toLowerCase().includes(query))
    )
    .map((g) => ({ type: 'group' as const, name: g.name, describe: g.describe }));
  return [...filteredAgents, ...filteredGroups];
});

/**
 * 处理输入变化，检测 @ 触发
 */
const handleInput = () => {
  nextTick(() => {
    const textarea = inputRef.value?.input as HTMLTextAreaElement | undefined;
    if (!textarea) return;

    const cursorPos = textarea.selectionStart || 0;
    const value = inputMessage.value;

    const textBeforeCursor = value.slice(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');

    if (lastAtIndex !== -1) {
      const textAfterAt = textBeforeCursor.slice(lastAtIndex + 1);
      if (!textAfterAt.includes(' ') && !textAfterAt.includes('\n')) {
        if (selectedMention.value) selectedMention.value = null;
        mentionQuery.value = textAfterAt;
        mentionStartIndex.value = lastAtIndex;
        showMentionPanel.value = true;
        selectedMentionIndex.value = 0;
        return;
      }
    }

    showMentionPanel.value = false;
    mentionQuery.value = '';
    mentionStartIndex.value = -1;
  });
};

/**
 * 选择 mention
 */
const selectMention = (item: { type: 'agent' | 'group'; name: string }) => {
  if (mentionStartIndex.value === -1) return;
  const before = inputMessage.value.slice(0, mentionStartIndex.value);
  const after = inputMessage.value.slice(mentionStartIndex.value + 1 + mentionQuery.value.length);
  inputMessage.value = before + after;
  selectedMention.value = { type: item.type, name: item.name };
  showMentionPanel.value = false;
  mentionQuery.value = '';
  mentionStartIndex.value = -1;

  nextTick(() => {
    const textarea = inputRef.value?.input as HTMLTextAreaElement | undefined;
    if (textarea) {
      const newCursorPos = before.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
      textarea.focus();
    }
  });
};

/**
 * 移除 mention
 */
const removeMention = () => {
  selectedMention.value = null;
};

/**
 * 手动触发 mention 面板
 */
const handleAtButtonClick = () => {
  if (selectedMention.value) selectedMention.value = null;
  const textarea = inputRef.value?.input as HTMLTextAreaElement | undefined;
  if (!textarea) return;

  const cursorPos = textarea.selectionStart || 0;
  const newText = inputMessage.value.slice(0, cursorPos) + '@' + inputMessage.value.slice(cursorPos);
  inputMessage.value = newText;
  mentionQuery.value = '';
  mentionStartIndex.value = cursorPos;
  showMentionPanel.value = true;
  selectedMentionIndex.value = 0;

  nextTick(() => {
    const pos = cursorPos + 1;
    textarea.setSelectionRange(pos, pos);
    textarea.focus();
  });
};

/**
 * 键盘导航 mention 面板
 */
const handleKeyDown = (e: KeyboardEvent) => {
  if (showMentionPanel.value && filteredItems.value.length > 0) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedMentionIndex.value = (selectedMentionIndex.value + 1) % filteredItems.value.length;
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedMentionIndex.value = (selectedMentionIndex.value - 1 + filteredItems.value.length) % filteredItems.value.length;
      return;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      selectMention(filteredItems.value[selectedMentionIndex.value]);
      return;
    }
    if (e.key === 'Escape') {
      showMentionPanel.value = false;
      return;
    }
  }

  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    handleSend();
  }
};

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
  emit('send', inputMessage.value, documents, selectedMention.value || undefined);

  // 清空输入框和文件列表
  inputMessage.value = '';
  uploadedFiles.value = [];
  selectedMention.value = null;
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
  position: relative;
}

.error-banner {
  margin-bottom: 8px;
}

.mention-tag-wrapper {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mention-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.mention-tag :deep(.el-icon) {
  margin-right: 2px;
}

.uploaded-files {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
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

.mention-panel {
  position: absolute;
  bottom: 100%;
  left: 20px;
  margin-bottom: 8px;
  width: 320px;
  max-height: 260px;
  overflow-y: auto;
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  box-shadow: var(--el-box-shadow-dark);
  z-index: 50;
}

.mention-empty {
  padding: 12px;
  color: var(--el-text-color-secondary);
  font-size: 14px;
  text-align: center;
}

.mention-list {
  padding: 4px 0;
}

.mention-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.mention-item:hover,
.mention-item--active {
  background-color: var(--el-fill-color-light);
}

.mention-item__icon {
  font-size: 18px;
  color: var(--el-color-primary);
  flex-shrink: 0;
}

.mention-item__info {
  flex: 1;
  min-width: 0;
}

.mention-item__name {
  font-size: 14px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mention-item__desc {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mention-item__type {
  flex-shrink: 0;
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

.mention-btn {
  height: 48px;
  border-radius: 8px;
  font-size: 15px;
  padding: 0 20px;
  transition: all 0.3s ease;
}

.mention-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.at-icon {
  font-weight: 600;
  font-size: 16px;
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
</style>
