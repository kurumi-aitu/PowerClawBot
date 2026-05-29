<template>
  <div class="input-area">
    <div v-if="connectionError" class="error-banner">
      <el-alert :title="connectionError" type="error" :closable="false" show-icon />
    </div>

    <!-- 已选知识库 Tags（独立行） -->
    <div v-if="selectedKnowledgeIds.length > 0" class="knowledge-tag-wrapper">
      <span
        v-for="kid in selectedKnowledgeIds"
        :key="kid"
        class="knowledge-tag"
      >
        <el-icon class="knowledge-tag__icon"><Collection /></el-icon>
        <span>{{ knowledgeGroups.find(g => g.id === kid)?.name || kid }}</span>
        <button class="knowledge-tag__close" @click="removeKnowledge(kid)">
          <el-icon><CircleClose /></el-icon>
        </button>
      </span>
    </div>

    <!-- Mention Tag -->
    <div class="mention-tag-wrapper">
      <span v-if="selectedMention"
        class="mention-tag"
        :class="selectedMention.type === 'agent' ? 'mention-tag--agent' : 'mention-tag--group'"
      >
        <el-icon class="mention-tag__icon">
          <Avatar v-if="selectedMention.type === 'agent'" />
          <UserFilled v-else />
        </el-icon>
        <span>{{ selectedMention.name }}</span>
        <button class="mention-tag__close" @click="removeMention">
          <el-icon><CircleClose /></el-icon>
        </button>
      </span>
      <span v-else-if="boundAgent" class="mention-tag mention-tag--bound">
        <el-icon class="mention-tag__icon">
          <Avatar />
        </el-icon>
        <span>{{ boundAgent }}</span>
        <span class="mention-tag__label">默认</span>
      </span>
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

    <!-- 知识库选择面板 -->
    <div v-show="showKnowledgePanel" ref="knowledgePanelRef" class="knowledge-panel">
      <div class="knowledge-panel__header">
        <span>{{ t('knowledge.selectKnowledge') }}</span>
        <span v-if="selectedKnowledgeIds.length > 0" class="knowledge-panel__count">
          {{ t('knowledge.selected', { count: selectedKnowledgeIds.length }) }}
        </span>
      </div>
      <div v-if="filteredKnowledgeGroups.length === 0" class="knowledge-panel__empty">
        {{ t('knowledge.noKnowledgeAvailable') }}
      </div>
      <div v-else class="knowledge-panel__list">
        <div
          v-for="(group, index) in filteredKnowledgeGroups"
          :key="group.id"
          :class="['knowledge-panel__item', {
            'knowledge-panel__item--active': index === selectedKnowledgeIndex
          }]"
          @click="selectKnowledge(group)"
          @mouseenter="selectedKnowledgeIndex = index"
        >
          <el-icon class="knowledge-panel__item-icon"><Collection /></el-icon>
          <div class="knowledge-panel__item-info">
            <div class="knowledge-panel__item-name">{{ group.name }}</div>
            <div v-if="group.description" class="knowledge-panel__item-desc">{{ group.description }}</div>
          </div>
          <span class="knowledge-panel__item-count">{{ group.doc_count }}</span>
        </div>
      </div>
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
          <span
            class="mention-type-badge"
            :class="item.type === 'agent' ? 'mention-type-badge--agent' : 'mention-type-badge--group'"
          >
            {{ item.type === 'agent' ? 'Agent' : 'Group' }}
          </span>
        </div>
      </div>
    </div>

    <el-input
      ref="inputRef"
      v-model="inputMessage"
      type="textarea"
      :rows="3"
      class="chat-input"
      :placeholder="inputPlaceholder"
      @input="handleInput"
      @keydown="handleKeyDown"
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
  Promotion,
  CircleClose,
  Paperclip,
  Document,
  Avatar,
  UserFilled,
  Collection,
} from '@element-plus/icons-vue';
import { ElMessage, type UploadFile, type InputInstance } from 'element-plus';
import { uploadApi, agentsApi, agentGroupsApi } from '@/api/index.js';
import { knowledgeApi, type KnowledgeGroup } from '@xyxandwxx/api-gateway';
import { useUserStore } from '@/stores/index.js';
import type { DocumentInfo } from '@xyxandwxx/api-gateway';
import type { IAgent, AgentGroup } from '@xyxandwxx/api-gateway';

interface Props {
  isConnected: boolean;
  isLoading: boolean;
  connectionError?: string | null;
}

defineProps<Props>();

const emit = defineEmits<{
  send: [message: string, documents: DocumentInfo[], mention?: { type: 'agent' | 'group'; name: string }, knowledgeIds?: string[]];
  terminate: [];
}>();

const { t } = useI18n();
const userStore = useUserStore();
const inputMessage = ref('');
const uploadedFiles = ref<Array<{ name: string; size: number; file: File }>>([]);
const uploading = ref(false);
const uploadRef = ref();
const inputRef = ref<InputInstance>();

// 当前用户绑定的智能体
const boundAgent = computed(() => userStore.user?.agent || null);

// 输入框占位符提示
const inputPlaceholder = computed(() => {
  if (boundAgent.value) {
    return `${t('chat.input_placeholder')} (默认发送给: ${boundAgent.value})`;
  }
  return t('chat.input_placeholder') + ' (请使用 @ 指定智能体)';
});

// Mention 相关状态
const agents = ref<IAgent[]>([]);
const groups = ref<AgentGroup[]>([]);
const showMentionPanel = ref(false);
const mentionQuery = ref('');
const mentionStartIndex = ref(-1);
const selectedMentionIndex = ref(0);
const selectedMention = ref<{ type: 'agent' | 'group'; name: string } | null>(null);
const mentionPanelRef = ref<HTMLElement>();

// 知识库相关状态
const knowledgeGroups = ref<KnowledgeGroup[]>([]);
const selectedKnowledgeIds = ref<string[]>([]);
const showKnowledgePanel = ref(false);
const knowledgeQuery = ref('');
const knowledgeStartIndex = ref(-1);
const selectedKnowledgeIndex = ref(0);
const knowledgePanelRef = ref<HTMLElement>();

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

  // 加载知识库组列表
  try {
    const configured = await knowledgeApi.isRagServerConfigured();
    if (configured && userStore.user?.username) {
      const userResult = await knowledgeApi.ensureRagUser(userStore.user.username);
      if (userResult.success && userResult.token) {
        const result = await knowledgeApi.listKnowledgeGroups(userResult.token);
        if (result.success && result.groups) {
          knowledgeGroups.value = result.groups;
        }
      }
    }
  } catch (error) {
    console.error('[InputArea] Failed to load knowledge groups:', error);
  }

  document.addEventListener('mousedown', handleClickOutside);
});

onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside);
});

/**
 * 点击外部关闭 mention 面板和知识库面板
 */
const handleClickOutside = (e: MouseEvent) => {
  if (
    mentionPanelRef.value &&
    !mentionPanelRef.value.contains(e.target as Node) &&
    inputRef.value?.textarea !== e.target
  ) {
    showMentionPanel.value = false;
  }
  if (
    knowledgePanelRef.value &&
    !knowledgePanelRef.value.contains(e.target as Node) &&
    inputRef.value?.textarea !== e.target
  ) {
    showKnowledgePanel.value = false;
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
 * 过滤知识库列表
 */
const filteredKnowledgeGroups = computed(() => {
  const query = knowledgeQuery.value.toLowerCase();
  return knowledgeGroups.value.filter(
    (g) =>
      g.name.toLowerCase().includes(query) ||
      (g.description && g.description.toLowerCase().includes(query))
  );
});

/**
 * 处理输入变化，检测 @ 和 # 触发
 */
const handleInput = () => {
  nextTick(() => {
    const textarea = inputRef.value?.textarea as HTMLTextAreaElement | undefined;
    if (!textarea) return;

    const cursorPos = textarea.selectionStart || 0;
    const value = inputMessage.value;

    const textBeforeCursor = value.slice(0, cursorPos);

    // 检测 # 触发知识库选择
    const lastHashIndex = textBeforeCursor.lastIndexOf('#');
    if (lastHashIndex !== -1) {
      const textAfterHash = textBeforeCursor.slice(lastHashIndex + 1);
      if (!textAfterHash.includes(' ') && !textAfterHash.includes('\n')) {
        knowledgeQuery.value = textAfterHash;
        knowledgeStartIndex.value = lastHashIndex;
        showKnowledgePanel.value = true;
        selectedKnowledgeIndex.value = 0;
        showMentionPanel.value = false;
        return;
      }
    }

    // 检测 @ 触发智能体选择
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');
    if (lastAtIndex !== -1) {
      const textAfterAt = textBeforeCursor.slice(lastAtIndex + 1);
      if (!textAfterAt.includes(' ') && !textAfterAt.includes('\n')) {
        if (selectedMention.value) selectedMention.value = null;
        mentionQuery.value = textAfterAt;
        mentionStartIndex.value = lastAtIndex;
        showMentionPanel.value = true;
        selectedMentionIndex.value = 0;
        showKnowledgePanel.value = false;
        return;
      }
    }

    showMentionPanel.value = false;
    mentionQuery.value = '';
    mentionStartIndex.value = -1;
    showKnowledgePanel.value = false;
    knowledgeQuery.value = '';
    knowledgeStartIndex.value = -1;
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
    const textarea = inputRef.value?.textarea as HTMLTextAreaElement | undefined;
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
 * 选择知识库（单选，选中后立即关闭面板）
 */
const selectKnowledge = (group: KnowledgeGroup) => {
  // 避免重复选择
  if (!selectedKnowledgeIds.value.includes(group.id)) {
    selectedKnowledgeIds.value.push(group.id);
  }

  // 移除输入中的 #query
  if (knowledgeStartIndex.value !== -1) {
    const before = inputMessage.value.slice(0, knowledgeStartIndex.value);
    const after = inputMessage.value.slice(knowledgeStartIndex.value + 1 + knowledgeQuery.value.length);
    inputMessage.value = before + after;
  }
  showKnowledgePanel.value = false;
  knowledgeQuery.value = '';
  knowledgeStartIndex.value = -1;

  nextTick(() => {
    const textarea = inputRef.value?.textarea as HTMLTextAreaElement | undefined;
    if (textarea) {
      textarea.focus();
    }
  });
};

/**
 * 移除已选知识库
 */
const removeKnowledge = (id: string) => {
  const index = selectedKnowledgeIds.value.indexOf(id);
  if (index !== -1) {
    selectedKnowledgeIds.value.splice(index, 1);
  }
};

/**
 * 键盘导航 mention 面板和知识库面板
 */
const handleKeyDown = (e: KeyboardEvent) => {
  // 知识库面板键盘导航
  if (showKnowledgePanel.value && filteredKnowledgeGroups.value.length > 0) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedKnowledgeIndex.value = (selectedKnowledgeIndex.value + 1) % filteredKnowledgeGroups.value.length;
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedKnowledgeIndex.value = (selectedKnowledgeIndex.value - 1 + filteredKnowledgeGroups.value.length) % filteredKnowledgeGroups.value.length;
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      selectKnowledge(filteredKnowledgeGroups.value[selectedKnowledgeIndex.value]);
      return;
    }
    if (e.key === 'Escape') {
      showKnowledgePanel.value = false;
      return;
    }
  }

  // mention 面板键盘导航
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

  // 检查是否指定了智能体（通过 @ 或用户绑定）
  const mention = selectedMention.value;
  if (!mention && !boundAgent.value) {
    ElMessage.warning('请先 @ 指定智能体，或在设置中绑定默认智能体');
    return;
  }

  // 如果没有 @ 智能体，使用用户绑定的智能体
  const targetMention = mention || { type: 'agent' as const, name: boundAgent.value! };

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
  emit('send', inputMessage.value, documents, targetMention, selectedKnowledgeIds.value.length > 0 ? [...selectedKnowledgeIds.value] : undefined);

  // 清空输入框和文件列表，保留 mention（和 desktop 一致）
  inputMessage.value = '';
  uploadedFiles.value = [];
  // selectedMention.value = null; // 不清除 mention，保持选中状态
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
  padding: 0 4px;
}

.knowledge-tag-wrapper {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 4px;
}

.knowledge-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 4px 12px;
  border-radius: 9999px;
  border: 1px solid;
  font-weight: 500;
  background-color: rgba(16, 185, 129, 0.1);
  color: #10b981;
  border-color: rgba(16, 185, 129, 0.2);
}

.knowledge-tag__icon {
  font-size: 14px;
}

.knowledge-tag__close {
  background: none;
  border: none;
  padding: 0;
  margin: 0;
  cursor: pointer;
  color: inherit;
  opacity: 0.7;
  display: flex;
  align-items: center;
  font-size: 14px;
  transition: opacity 0.2s;
}

.knowledge-tag__close:hover {
  opacity: 1;
}

.knowledge-panel {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 20px;
  width: 320px;
  max-height: 320px;
  background-color: #1a1a2e;
  border: 1px solid #2d2d44;
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  z-index: 50;
  display: flex;
  flex-direction: column;
}

.knowledge-panel__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  border-bottom: 1px solid #2d2d44;
  font-size: 13px;
  font-weight: 500;
  color: #e2e2f0;
}

.knowledge-panel__count {
  font-size: 11px;
  color: #10b981;
}

.knowledge-panel__empty {
  padding: 16px;
  color: #6b6b8a;
  font-size: 13px;
  text-align: center;
}

.knowledge-panel__list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 0;
}

.knowledge-panel__item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  cursor: pointer;
  transition: background-color 0.15s;
}

.knowledge-panel__item:hover,
.knowledge-panel__item--active {
  background-color: rgba(16, 185, 129, 0.1);
}

.knowledge-panel__item-icon {
  font-size: 18px;
  color: #34d399;
  flex-shrink: 0;
}

.knowledge-panel__item-info {
  flex: 1;
  min-width: 0;
}

.knowledge-panel__item-name {
  font-size: 13px;
  font-weight: 500;
  color: #e2e2f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.knowledge-panel__item-desc {
  font-size: 11px;
  color: #6b6b8a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.knowledge-panel__item-count {
  font-size: 11px;
  color: #6b6b8a;
  flex-shrink: 0;
}

.mention-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 4px 12px;
  border-radius: 9999px;
  border: 1px solid;
  font-weight: 500;
}

.mention-tag--agent {
  background-color: rgba(99, 102, 241, 0.1);
  color: #6366f1;
  border-color: rgba(99, 102, 241, 0.2);
}

.mention-tag--group {
  background-color: rgba(16, 185, 129, 0.1);
  color: #10b981;
  border-color: rgba(16, 185, 129, 0.2);
}

.mention-tag--bound {
  background-color: rgba(245, 158, 11, 0.1);
  color: #f59e0b;
  border-color: rgba(245, 158, 11, 0.2);
}

.mention-tag__label {
  font-size: 10px;
  opacity: 0.7;
  margin-left: 2px;
}

.mention-tag__icon {
  font-size: 14px;
}

.mention-tag__close {
  background: none;
  border: none;
  padding: 0;
  margin: 0;
  cursor: pointer;
  color: inherit;
  opacity: 0.7;
  display: flex;
  align-items: center;
  font-size: 14px;
  transition: opacity 0.2s;
}

.mention-tag__close:hover {
  opacity: 1;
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
  bottom: calc(100% + 8px);
  left: 20px;
  width: 288px;
  max-height: 260px;
  overflow-y: auto;
  background-color: #1a1a2e;
  border: 1px solid #2d2d44;
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  z-index: 50;
}

.mention-empty {
  padding: 12px 16px;
  color: #6b6b8a;
  font-size: 13px;
}

.mention-list {
  padding: 6px 0;
}

.mention-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  cursor: pointer;
  transition: background-color 0.15s;
}

.mention-item:hover,
.mention-item--active {
  background-color: rgba(99, 102, 241, 0.15);
}

.mention-item__icon {
  font-size: 18px;
  color: #818cf8;
  flex-shrink: 0;
}

.mention-item__info {
  flex: 1;
  min-width: 0;
}

.mention-item__name {
  font-size: 13px;
  font-weight: 500;
  color: #e2e2f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mention-item__desc {
  font-size: 11px;
  color: #6b6b8a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mention-type-badge {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: 500;
  flex-shrink: 0;
}

.mention-type-badge--agent {
  background-color: rgba(99, 102, 241, 0.15);
  color: #818cf8;
}

.mention-type-badge--group {
  background-color: rgba(16, 185, 129, 0.15);
  color: #34d399;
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
