<template>
  <div
    :class="['message-bubble', bubbleClass, { 'message-selected': selected }]"
    @click="$emit('select')"
  >
    <div class="message-header">
      <!-- Agent-to-agent 消息：特殊格式显示 -->
      <span v-if="isAgentToAgentMessage" class="message-sender agent-to-agent-sender">
        <span class="agent-badge from-agent">🤖 {{ message.fromAgent }}</span>
        <span class="arrow">→</span>
        <span class="agent-badge to-agent">🤖 {{ message.agent }}</span>
      </span>
      <!-- 智能体询问用户消息：着重展示 -->
      <span v-else-if="message.role === MessageRole.AskUser" class="message-sender ask-user-sender">
        <el-icon class="ask-user-icon"><QuestionFilled /></el-icon>
        <span>{{ senderName }}</span>
      </span>
      <!-- 用户回答消息：特殊样式展示 -->
      <span v-else-if="message.role === MessageRole.UserAnswer" class="message-sender user-answer-sender">
        <el-icon class="user-answer-icon"><Check /></el-icon>
        <span>用户回答 → {{ message.agent }}</span>
      </span>
      <!-- 普通消息：直接显示名称 -->
      <span v-else class="message-sender">{{ senderName }}</span>
      <span class="message-time">{{ formatTime(message.timestamp) }}</span>
    </div>
    <div v-if="message.content" class="message-content" v-html="renderMarkdown(message.content)"></div>

    <!-- 文件附件显示 -->
    <div v-if="hasDocuments" class="message-documents">
      <div v-for="(doc, index) in messageDocuments" :key="index" class="document-item">
        <el-icon :class="['document-icon', getFileTypeClass(doc)]">
          <component :is="getFileIcon(doc)" />
        </el-icon>
        <span class="document-name">{{ getFileName(doc) }}</span>
      </div>
    </div>

    <!-- 工具调用日志 -->
    <div v-if="showToolCalls && message.toolCalls && message.toolCalls.length > 0" class="tool-calls-container">
      <details v-for="(toolCall, index) in message.toolCalls" :key="index" :class="['tool-call-details', isUserBubble ? 'user-bubble' : '']">
        <summary class="tool-call-summary">
          <!-- 状态图标 -->
          <el-icon v-if="toolCall.status === 'pending'" class="tool-icon spinning">
            <Loading />
          </el-icon>
          <el-icon v-else-if="toolCall.status === 'success'" class="tool-icon success">
            <CircleCheck />
          </el-icon>
          <el-icon v-else-if="toolCall.status === 'failed'" class="tool-icon failed">
            <CircleClose />
          </el-icon>

          <span>工具调用: {{ toolCall.toolName }}</span>
          <span class="tool-time">{{ toolCall.timestamp ? formatTime(toolCall.timestamp) : '' }}</span>
        </summary>
        <div class="tool-call-content">
          <div v-if="toolCall.args" class="tool-call-section">
            <div class="tool-call-label">参数:</div>
            <pre :class="['tool-call-data', isUserBubble ? 'user-bubble' : '']">{{ formatToolArgs(toolCall.args) }}</pre>
          </div>
          <div v-if="toolCall.status === 'success' && toolCall.result" class="tool-call-section">
            <div class="tool-call-label">结果:</div>
            <pre :class="['tool-call-data', isUserBubble ? 'user-bubble' : '']">{{ toolCall.result }}</pre>
          </div>
          <div v-if="toolCall.status === 'failed' && toolCall.error" class="tool-call-section error">
            <div class="tool-call-label">错误:</div>
            <pre class="tool-call-data error">{{ toolCall.error }}</pre>
          </div>
          <div v-if="toolCall.status === 'pending'" class="tool-call-section">
            <div class="tool-call-label">执行中...</div>
          </div>
        </div>
      </details>
    </div>

    <div v-if="message.isStreaming" class="streaming-indicator">
      <span class="dot"></span>
      <span class="dot"></span>
      <span class="dot"></span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Loading, CircleCheck, CircleClose, QuestionFilled, Check, Document, Picture, VideoCamera, Headset, Folder } from '@element-plus/icons-vue';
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

const bubbleClass = computed(() => {
  if (props.message.role === MessageRole.User) {
    return 'user';
  } else if (props.message.role === MessageRole.Assistant || props.message.role === MessageRole.AskAgent || props.message.role === MessageRole.ToolResult || props.message.role === MessageRole.Command || props.message.role === MessageRole.Option) {
    return 'assistant';
  } else if (props.message.role === MessageRole.AskUser) {
    return 'ask-user';
  } else if (props.message.role === MessageRole.UserAnswer) {
    return 'user-answer';
  } else if (props.message.role === MessageRole.Error) {
    return 'error';
  }
  return '';
});

const isAgentToAgentMessage = computed(() => {
  return props.message.role === MessageRole.AskAgent && props.message.fromAgent;
});

const isUserBubble = computed(() => {
  return props.message.role === MessageRole.User;
});

const renderMarkdown = (content: string) => {
  if (!content) return '';
  return md.render(content);
};

const formatTime = (timestamp: number | string) => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return date.toLocaleTimeString();
};

const formatToolArgs = (args: string) => {
  return args; // 直接返回，因为已经是格式化后的字符串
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
  // 兼容处理：如果是字符串数组，转换为 DocumentInfo 对象
  return docs.map((doc: any) => {
    if (typeof doc === 'string') {
      // 如果是字符串，假定为文件路径，提取文件名
      const fileName = doc.split('/').pop() || doc.split('\\').pop() || doc;
      return { fileName, localPath: doc, url: '' } as DocumentInfo;
    }
    return doc as DocumentInfo;
  });
});

/**
 * 获取文件名
 */
const getFileName = (doc: DocumentInfo): string => {
  return doc.fileName || '';
};

/**
 * 获取文件扩展名
 */
const getFileExtension = (fileName: string): string => {
  const lastDotIndex = fileName.lastIndexOf('.');
  if (lastDotIndex === -1 || lastDotIndex === fileName.length - 1) {
    return '';
  }
  return fileName.substring(lastDotIndex + 1).toLowerCase();
};

/**
 * 根据文件扩展名获取图标
 */
const getFileIcon = (doc: DocumentInfo) => {
  const fileName = doc.fileName;
  const ext = getFileExtension(fileName);

  // 图片文件
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) {
    return Picture;
  }
  // 视频文件
  if (['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm'].includes(ext)) {
    return VideoCamera;
  }
  // 音频文件
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'].includes(ext)) {
    return Headset;
  }
  // 压缩文件
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) {
    return Folder;
  }
  // 默认文档图标
  return Document;
};

/**
 * 根据文件类型获取样式类名
 */
const getFileTypeClass = (doc: DocumentInfo): string => {
  const fileName = doc.fileName;
  const ext = getFileExtension(fileName);

  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) {
    return 'file-image';
  }
  if (['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm'].includes(ext)) {
    return 'file-video';
  }
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'].includes(ext)) {
    return 'file-audio';
  }
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) {
    return 'file-archive';
  }
  if (['pdf'].includes(ext)) {
    return 'file-pdf';
  }
  if (['doc', 'docx'].includes(ext)) {
    return 'file-word';
  }
  if (['xls', 'xlsx'].includes(ext)) {
    return 'file-excel';
  }
  if (['ppt', 'pptx'].includes(ext)) {
    return 'file-ppt';
  }
  if (['txt', 'md'].includes(ext)) {
    return 'file-text';
  }
  return 'file-document';
};
</script>

<style scoped>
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

/* Ask User Message */
.message-bubble.ask-user {
  background: linear-gradient(135deg, var(--el-color-warning-light-8) 0%, var(--el-color-warning-light-9) 100%);
  color: var(--el-color-warning-dark-2);
  border: 2px solid var(--el-color-warning);
  border-bottom-left-radius: 2px;
  border-bottom-right-radius: 2px;
  align-self: center;
  max-width: 85%;
}

/* User Answer Message */
.message-bubble.user-answer {
  background: linear-gradient(135deg, var(--el-color-success-light-8) 0%, var(--el-color-success-light-9) 100%);
  color: var(--el-color-success-dark-2);
  border: 2px solid var(--el-color-success);
  border-bottom-left-radius: 2px;
  border-bottom-right-radius: 2px;
  align-self: center;
  max-width: 85%;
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

/* Agent-to-agent 消息名称 */
.message-sender.agent-to-agent-sender {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  flex-wrap: wrap;
}

/* Agent 标识徽章 */
.agent-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 12px;
  font-weight: 700;
  font-size: 13px;
  white-space: nowrap;
}

/* 发送方 agent 标识 */
.agent-badge.from-agent {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #ffffff;
  box-shadow: 0 2px 4px rgba(102, 126, 234, 0.3);
}

/* 接收方 agent 标识 */
.agent-badge.to-agent {
  background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
  color: #ffffff;
  box-shadow: 0 2px 4px rgba(245, 87, 108, 0.3);
}

/* 智能体询问用户消息发送者 */
.message-sender.ask-user-sender {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
}

.ask-user-icon {
  font-size: 16px;
  color: var(--el-color-warning);
}

/* 用户回答消息发送者 */
.message-sender.user-answer-sender {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
}

.user-answer-icon {
  font-size: 16px;
  color: var(--el-color-success);
}

/* 箭头 */
.message-sender.agent-to-agent-sender .arrow {
  color: var(--el-color-primary);
  font-weight: 700;
  font-size: 16px;
}

.message-bubble.user .message-sender {
  color: rgba(255, 255, 255, 0.95);
}

.message-bubble.assistant .message-sender {
  color: var(--el-color-primary);
}

/* Agent-to-agent 消息在用户气泡中的箭头颜色调整 */
.message-bubble.user .message-sender.agent-to-agent-sender .arrow {
  color: rgba(255, 255, 255, 0.85);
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

/* Tool Calls */
.tool-calls-container {
  margin-top: 8px;
  border-top: 1px solid rgba(0, 0, 0, 0.1);
  padding-top: 8px;
}

.message-bubble.user .tool-calls-container {
  border-top-color: rgba(255, 255, 255, 0.2);
}

.tool-call-details {
  margin-bottom: 6px;
  background-color: rgba(0, 0, 0, 0.05);
  border-radius: 6px;
  padding: 6px 8px;
}

.tool-call-details.user-bubble {
  background-color: rgba(255, 255, 255, 0.15);
}

.tool-call-summary {
  cursor: pointer;
  user-select: none;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 500;
}

.tool-call-summary:hover {
  opacity: 0.8;
}

.tool-icon {
  font-size: 14px;
}

/* 加载动画 */
.tool-icon.spinning {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* 成功状态图标 */
.tool-icon.success {
  color: var(--el-color-success);
}

/* 失败状态图标 */
.tool-icon.failed {
  color: var(--el-color-error);
}


.tool-time {
  margin-left: auto;
  font-size: 11px;
  opacity: 0.7;
}

.tool-call-content {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(0, 0, 0, 0.1);
}

.message-bubble.user .tool-call-content {
  border-top-color: rgba(255, 255, 255, 0.2);
}

.tool-call-section {
  margin-bottom: 8px;
}

.tool-call-section:last-child {
  margin-bottom: 0;
}

.tool-call-label {
  font-size: 11px;
  font-weight: 600;
  margin-bottom: 4px;
  opacity: 0.8;
}

.tool-call-data {
  background-color: rgba(0, 0, 0, 0.05);
  padding: 6px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-family: 'Courier New', Consolas, monospace;
  overflow-x: auto;
  white-space: pre-wrap;
  word-wrap: break-word;
  margin: 0;
}

.tool-call-data.user-bubble {
  background-color: rgba(255, 255, 255, 0.1);
}

.tool-call-data.error {
  color: var(--el-color-error);
  background-color: var(--el-color-error-light-9);
  border: 1px solid var(--el-color-error-light-5);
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

/* 文件附件样式 */
.message-documents {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.2);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.message-bubble.assistant .message-documents {
  border-top-color: var(--el-border-color-lighter);
}

.document-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background-color: rgba(255, 255, 255, 0.15);
  border-radius: 6px;
  font-size: 13px;
  transition: background-color 0.2s ease;
}

.message-bubble.user .document-item {
  background-color: rgba(255, 255, 255, 0.2);
}

.message-bubble.assistant .document-item {
  background-color: var(--el-fill-color-light);
}

.document-item:hover {
  background-color: rgba(255, 255, 255, 0.25);
}

.message-bubble.assistant .document-item:hover {
  background-color: var(--el-fill-color);
}

.document-icon {
  font-size: 18px;
  flex-shrink: 0;
}

/* 文件类型颜色 */
.document-icon.file-image {
  color: #67c23a;
}

.document-icon.file-video {
  color: #e6a23c;
}

.document-icon.file-audio {
  color: #409eff;
}

.document-icon.file-archive {
  color: #909399;
}

.document-icon.file-pdf {
  color: #f56c6c;
}

.document-icon.file-word {
  color: #2b579a;
}

.document-icon.file-excel {
  color: #217346;
}

.document-icon.file-ppt {
  color: #d24726;
}

.document-icon.file-text {
  color: #606266;
}

.document-icon.file-document {
  color: #909399;
}

.document-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.message-bubble.user .document-name {
  color: rgba(255, 255, 255, 0.95);
}

.message-bubble.assistant .document-name {
  color: var(--el-text-color-primary);
}
</style>
