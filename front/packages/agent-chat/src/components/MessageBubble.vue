<template>
  <div :class="['mb-container', containerClass]">
    <div :class="['mb-row', { 'mb-row-reverse': isUser }]">
      <!-- 头像 -->
      <div :class="['mb-avatar', avatarClass]">
        <User v-if="isUser" :size="16" />
        <AlertCircle v-else-if="isError" :size="16" />
        <Bot v-else :size="16" />
      </div>

      <!-- 消息内容区域 -->
      <div class="mb-content-wrap">
        <!-- Agent-to-agent 消息：特殊格式显示 -->
        <div v-if="isAgentToAgentMessage" class="mb-agent2agent">
          <span class="mb-badge mb-badge-from">{{ message.fromAgent }}</span>
          <ArrowRight :size="12" class="mb-arrow" />
          <span class="mb-badge mb-badge-to">{{ message.agent }}</span>
        </div>

        <!-- 消息气泡 -->
        <div :class="['mb-bubble', bubbleClass]" @click="$emit('select')">
          <!-- 智能体询问用户消息：着重展示 -->
          <div v-if="message.role === MessageRole.AskUser" class="mb-ask-header">
            <CircleHelp :size="14" class="mb-ask-icon" />
            <span>{{ senderName }} 询问</span>
          </div>

          <!-- 用户回答消息：特殊样式展示 -->
          <div v-else-if="message.role === MessageRole.UserAnswer" class="mb-answer-header">
            <Check :size="14" class="mb-answer-icon" />
            <span>用户回答 → {{ message.agent }}</span>
          </div>

          <!-- 普通消息发送者 -->
          <div v-else-if="!isUser" class="mb-sender">{{ senderName }}</div>

          <!-- 消息内容 -->
          <div v-if="message.content" class="mb-text" v-html="renderMarkdown(message.content)"></div>

          <!-- 流式输出光标 -->
          <span v-if="message.isStreaming" class="mb-cursor" />

          <!-- 文件附件显示 -->
          <div v-if="hasDocuments" class="mb-docs">
            <div v-for="(doc, index) in messageDocuments" :key="index" class="mb-doc-item">
              <component :is="getFileIcon(doc)" :size="16" :class="['mb-doc-icon', getFileTypeClass(doc)]" />
              <span class="mb-doc-name">{{ getFileName(doc) }}</span>
            </div>
          </div>

          <!-- 工具调用日志 -->
          <div v-if="showToolCalls && message.toolCalls && message.toolCalls.length > 0" class="mb-tools">
            <details v-for="(toolCall, index) in message.toolCalls" :key="index" class="mb-tool-details">
              <summary class="mb-tool-summary">
                <Loader2 v-if="toolCall.status === 'pending'" :size="14" class="mb-tool-icon spinning" />
                <Check v-else-if="toolCall.status === 'success'" :size="14" class="mb-tool-icon success" />
                <XCircle v-else-if="toolCall.status === 'failed'" :size="14" class="mb-tool-icon failed" />
                <span>{{ toolCall.toolName }}</span>
                <span class="mb-tool-time">{{ toolCall.timestamp ? formatTime(toolCall.timestamp) : '' }}</span>
              </summary>
              <div class="mb-tool-content">
                <div v-if="toolCall.args" class="mb-tool-section">
                  <div class="mb-tool-label">参数:</div>
                  <pre class="mb-tool-data">{{ toolCall.args }}</pre>
                </div>
                <div v-if="toolCall.status === 'success' && toolCall.result" class="mb-tool-section">
                  <div class="mb-tool-label">结果:</div>
                  <pre class="mb-tool-data">{{ toolCall.result }}</pre>
                </div>
                <div v-if="toolCall.status === 'failed' && toolCall.error" class="mb-tool-section">
                  <div class="mb-tool-label">错误:</div>
                  <pre class="mb-tool-data error">{{ toolCall.error }}</pre>
                </div>
              </div>
            </details>
          </div>
        </div>

        <!-- 时间显示 -->
        <span :class="['mb-time', { 'mb-time-right': isUser }]">
          {{ formatTime(message.timestamp) }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  User, Bot, AlertCircle, Loader2, Check, XCircle,
  CircleHelp, ArrowRight, FileText, Image, Video, Headphones, Archive
} from '@lucide/vue';
import MarkdownIt from 'markdown-it';
import { MessageRole, type DocumentInfo } from '@xyxandwxx/api-gateway';
import type { HistoryMessage } from '@xyxandwxx/api-gateway';

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true
});

interface Props {
  message: HistoryMessage;
  showToolCalls: boolean;
  selected?: boolean;
  senderName: string;
}

const props = defineProps<Props>();

defineEmits<{
  select: []
}>();

// 消息类型判断
const isUser = computed(() => props.message.role === MessageRole.User || props.message.role === MessageRole.UserAnswer);
const isError = computed(() => props.message.role === MessageRole.Error);
const isAgentToAgentMessage = computed(() => props.message.role === MessageRole.AskAgent && props.message.fromAgent);

// 容器样式
const containerClass = computed(() => {
  if (isUser.value) return 'mb-ctn-user';
  if (isError.value) return 'mb-ctn-error';
  return 'mb-ctn-assistant';
});

// 头像样式
const avatarClass = computed(() => {
  if (isUser.value) return 'mb-av-user';
  if (isError.value) return 'mb-av-error';
  return 'mb-av-assistant';
});

// 气泡样式
const bubbleClass = computed(() => {
  if (isUser.value) return 'mb-bub-user';
  if (isError.value) return 'mb-bub-error';
  if (props.message.role === MessageRole.AskUser) return 'mb-bub-ask';
  return 'mb-bub-assistant';
});

const renderMarkdown = (content: string) => {
  if (!content) return '';
  return md.render(content);
};

const formatTime = (timestamp: number | string) => {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

// 文件相关的计算属性和方法
const hasDocuments = computed(() => {
  return props.message.role === MessageRole.User &&
    (props.message as any).documents &&
    (props.message as any).documents.length > 0;
});

const messageDocuments = computed(() => {
  if (!hasDocuments.value) return [];
  const docs = (props.message as any).documents || [];
  return docs.map((doc: any) => {
    if (typeof doc === 'string') {
      const fileName = doc.split('/').pop() || doc.split('\\').pop() || doc;
      return { fileName, localPath: doc, url: '' } as DocumentInfo;
    }
    return doc as DocumentInfo;
  });
});

const getFileName = (doc: DocumentInfo): string => {
  return doc.fileName || '';
};

const getFileExtension = (fileName: string): string => {
  const lastDotIndex = fileName.lastIndexOf('.');
  if (lastDotIndex === -1 || lastDotIndex === fileName.length - 1) return '';
  return fileName.substring(lastDotIndex + 1).toLowerCase();
};

const getFileIcon = (doc: DocumentInfo) => {
  const ext = getFileExtension(doc.fileName);
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) return Image;
  if (['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm'].includes(ext)) return Video;
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'].includes(ext)) return Headphones;
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) return Archive;
  return FileText;
};

const getFileTypeClass = (doc: DocumentInfo): string => {
  const ext = getFileExtension(doc.fileName);
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) return 'file-image';
  if (['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm'].includes(ext)) return 'file-video';
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'].includes(ext)) return 'file-audio';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) return 'file-archive';
  if (['pdf'].includes(ext)) return 'file-pdf';
  if (['doc', 'docx'].includes(ext)) return 'file-word';
  if (['xls', 'xlsx'].includes(ext)) return 'file-excel';
  if (['ppt', 'pptx'].includes(ext)) return 'file-ppt';
  if (['txt', 'md'].includes(ext)) return 'file-text';
  return 'file-document';
};
</script>

<style scoped>
/* 容器布局 */
.mb-container {
  display: flex;
  flex-direction: column;
  width: 100%;
}

.mb-ctn-user {
  align-items: flex-end;
}

.mb-ctn-assistant,
.mb-ctn-error {
  align-items: flex-start;
}

/* 消息行 */
.mb-row {
  display: flex;
  align-items: flex-start;
  max-width: 90%;
  gap: 12px;
}

.mb-row-reverse {
  flex-direction: row-reverse;
}

/* 头像 */
.mb-avatar {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 4px;
}

.mb-av-user {
  background: #2D333B;
  color: #adbac7;
}

.mb-av-assistant {
  background: linear-gradient(135deg, #2563eb, #4f46e5);
  color: #ffffff;
}

.mb-av-error {
  background: #6e3630;
  color: #fca5a5;
}

/* 消息内容包装器 */
.mb-content-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

/* Agent-to-agent 消息头部 */
.mb-agent2agent {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
  font-size: 12px;
}

.mb-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 12px;
  font-weight: 600;
  font-size: 11px;
}

.mb-badge-from {
  background: linear-gradient(135deg, #667eea, #764ba2);
  color: #ffffff;
}

.mb-badge-to {
  background: linear-gradient(135deg, #f093fb, #f5576c);
  color: #ffffff;
}

.mb-arrow {
  color: #3b82f6;
  font-weight: 700;
}

/* 消息气泡 */
.mb-bubble {
  padding: 12px 16px;
  border-radius: 16px;
  font-size: 14px;
  line-height: 1.6;
  word-wrap: break-word;
  overflow-wrap: break-word;
  cursor: pointer;
  transition: all 0.2s ease;
}

.mb-bubble:hover {
  opacity: 0.92;
}

/* 用户消息气泡 */
.mb-bub-user {
  background: linear-gradient(135deg, #2563eb, #3b82f6);
  color: #ffffff;
  border-top-right-radius: 4px;
}

/* 助手消息气泡 */
.mb-bub-assistant {
  background: #161B22;
  color: #c9d1d9;
  border: 1px solid #30363d;
  border-top-left-radius: 4px;
}

/* 错误消息气泡 */
.mb-bub-error {
  background: #1c0a0a;
  color: #fca5a5;
  border: 1px solid #6e3630;
  border-top-left-radius: 4px;
}

/* 询问用户消息气泡 */
.mb-bub-ask {
  background: linear-gradient(135deg, #78350f, #92400e);
  color: #fef3c7;
  border: 1px solid #92400e;
  border-radius: 16px;
}

/* 消息发送者 */
.mb-sender {
  font-size: 12px;
  font-weight: 600;
  color: #3b82f6;
  margin-bottom: 4px;
}

.mb-bub-user .mb-sender {
  color: rgba(255, 255, 255, 0.8);
}

/* 询问用户头部 */
.mb-ask-header {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 4px;
}

.mb-ask-icon {
  color: #f59e0b;
}

/* 用户回答头部 */
.mb-answer-header {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 4px;
}

.mb-answer-icon {
  color: #10b981;
}

/* 消息文本 */
.mb-text {
  white-space: pre-wrap;
}

.mb-text :deep(p) {
  margin: 0 0 8px 0;
}

.mb-text :deep(p:last-child) {
  margin-bottom: 0;
}

.mb-text :deep(code) {
  background-color: rgba(110, 118, 129, 0.2);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'SF Mono', 'Fira Code', monospace;
  font-size: 0.9em;
}

.mb-text :deep(pre) {
  background-color: rgba(13, 17, 23, 0.6);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 8px 0;
  border: 1px solid #30363d;
}

.mb-text :deep(pre code) {
  background: none;
  padding: 0;
}

/* 流式光标 */
.mb-cursor {
  display: inline-block;
  width: 6px;
  height: 14px;
  margin-left: 4px;
  background-color: #8b949e;
  animation: mb-blink 1s step-end infinite;
  vertical-align: middle;
}

@keyframes mb-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* 时间显示 */
.mb-time {
  font-size: 11px;
  color: #484f58;
  padding: 0 4px;
}

.mb-time-right {
  text-align: right;
}

/* 文件附件 */
.mb-docs {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.mb-doc-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background-color: rgba(255, 255, 255, 0.05);
  border-radius: 8px;
  font-size: 13px;
}

.mb-doc-icon {
  flex-shrink: 0;
}

.mb-doc-icon.file-image { color: #10b981; }
.mb-doc-icon.file-video { color: #f59e0b; }
.mb-doc-icon.file-audio { color: #3b82f6; }
.mb-doc-icon.file-archive { color: #6b7280; }
.mb-doc-icon.file-pdf { color: #ef4444; }
.mb-doc-icon.file-word { color: #2563eb; }
.mb-doc-icon.file-excel { color: #10b981; }
.mb-doc-icon.file-ppt { color: #f97316; }
.mb-doc-icon.file-text { color: #9ca3af; }

.mb-doc-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 工具调用 */
.mb-tools {
  margin-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  padding-top: 8px;
}

.mb-tool-details {
  margin-bottom: 4px;
  background-color: rgba(0, 0, 0, 0.2);
  border-radius: 8px;
  padding: 8px;
}

.mb-tool-summary {
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 500;
  list-style: none;
}

.mb-tool-summary::-webkit-details-marker {
  display: none;
}

.mb-tool-icon.spinning {
  animation: mb-spin 1s linear infinite;
}

.mb-tool-icon.success {
  color: #10b981;
}

.mb-tool-icon.failed {
  color: #ef4444;
}

@keyframes mb-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.mb-tool-time {
  margin-left: auto;
  font-size: 11px;
  opacity: 0.6;
}

.mb-tool-content {
  margin-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.05);
  padding-top: 8px;
}

.mb-tool-section {
  margin-bottom: 8px;
}

.mb-tool-label {
  font-size: 11px;
  font-weight: 600;
  margin-bottom: 4px;
  opacity: 0.7;
}

.mb-tool-data {
  background-color: rgba(0, 0, 0, 0.3);
  padding: 8px;
  border-radius: 6px;
  font-size: 11px;
  font-family: 'SF Mono', 'Fira Code', monospace;
  overflow-x: auto;
  white-space: pre-wrap;
  margin: 0;
}

.mb-tool-data.error {
  color: #fca5a5;
  background-color: rgba(239, 68, 68, 0.1);
}
</style>
