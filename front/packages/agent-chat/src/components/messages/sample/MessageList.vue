<template>
  <div :class="['sml-container', theme === 'light' ? 'sml-theme-light' : '']" ref="messagesContainer" @scroll="onScroll">
    <!-- Sticky Header Slot -->
    <div class="sml-sticky-header">
      <slot name="sticky-header" />
    </div>

    <div v-if="turns.length === 0 && !isLoading" class="sml-empty">
      <!-- 默认查询卡片 -->
      <div v-if="defaultQuerys.length > 0" class="sml-default-queries">
        <div class="sml-default-queries__title">有什么可以帮您的？</div>
        <div class="sml-default-queries__list">
          <div
            v-for="(query, index) in defaultQuerys"
            :key="index"
            class="sml-default-query-card"
            @click="emit('select-query', query)"
          >
            <MessageSquare :size="16" class="sml-default-query-icon" />
            <span>{{ query }}</span>
          </div>
        </div>
      </div>
      <el-empty v-else description="开始一段新的对话吧" />
    </div>

    <div class="sml-turns">
      <div v-for="(turn, tIdx) in turns" :key="tIdx" class="sml-turn">

        <!-- ====== 用户提问（右侧） ====== -->
        <div v-if="turn.userMsg" class="sml-user-block">
          <div class="sml-body-row sml-body-row--user">
            <div class="sml-user-bubble">
              <!-- 附件 -->
              <div v-if="turn.userMsg.documents && turn.userMsg.documents.length > 0" class="sml-user-docs">
                <div v-for="(doc, i) in turn.userMsg.documents" :key="i" class="sml-doc-item">
                  <FileText :size="12" class="text-blue-400" />
                  <span class="sml-doc-name">{{ getDocName(doc) }}</span>
                </div>
              </div>
              <div class="sml-user-text">{{ turn.userMsg.content }}</div>
              <div class="sml-user-time">{{ formatTime(turn.userMsg.timestamp) }}</div>
            </div>
            <div class="sml-user-avatar">
              <User v-if="props.isUserDefaultAvatar" :size="14" />
              <template v-else>{{ userDisplayName }}</template>
            </div>
          </div>
        </div>

        <!-- ====== AI 消息（左侧） ====== -->
        <div v-if="turn.steps.length > 0" class="sml-ai-block">
          <!-- 头像 + 智能体名称 + 时间 -->
          <div class="sml-header-row sml-header-row--ai">
            <div class="sml-header-left">
              <AgentAvatar
                :agent-name="getMainAgentName(turn)"
                size="small"
              />
              <span class="sml-header-name">{{ getMainAgentName(turn) }}</span>
            </div>
            <span class="sml-header-time">{{ getTurnTime(turn) }}</span>
          </div>

          <!-- 内容区域 -->
          <div class="sml-body-row sml-body-row--ai">

            <!-- 模式 A：流式接收中 — 思考中... -->
            <div v-if="isTurnStreaming(turn)" class="sml-activity-card">
              <details open class="sml-activity-details">
                <summary class="sml-activity-summary">
                  <div class="sml-activity-summary-left">
                    <Loader2 :size="12" class="sml-activity-spinner" />
                    <span class="sml-activity-label">思考中...</span>
                    <span class="sml-activity-count">({{ getActivityEntries(turn).length }})</span>
                  </div>
                  <ChevronDown :size="12" class="sml-chevron" />
                </summary>
                <div class="sml-activity-body">
                  <div
                    v-for="(entry, eIdx) in getActivityEntries(turn)"
                    :key="`act-${eIdx}`"
                    class="sml-activity-entry"
                  >
                    <span class="sml-activity-time">{{ formatTimeShort(entry.timestamp) }}</span>
                    <component :is="entry.icon" :size="11" :class="['sml-activity-icon', entry.iconClass]" />
                    <span class="sml-activity-text">{{ entry.text }}</span>
                    <!-- 工具状态 -->
                    <template v-if="entry.status">
                      <Loader2 v-if="entry.status === 'pending'" :size="10" class="text-blue-500 animate-spin" />
                      <Check v-else-if="entry.status === 'success'" :size="10" class="text-green-500" />
                      <XCircle v-else-if="entry.status === 'failed'" :size="10" class="text-red-500" />
                    </template>
                  </div>
                  <!-- 无活动条目时的加载动画 -->
                  <div v-if="getActivityEntries(turn).length === 0" class="sml-activity-loading">
                    <span class="sml-dot sml-dot-1" />
                    <span class="sml-dot sml-dot-2" />
                    <span class="sml-dot sml-dot-3" />
                  </div>
                </div>
              </details>
            </div>

            <!-- 模式 B：完成/历史 — 完整消息 -->
            <div v-else class="sml-final-block">
              <!-- 错误消息 -->
              <div v-if="isTurnError(turn)" class="sml-error-body">
                <div class="sml-error-inline">
                  <AlertCircle :size="14" />
                  <span>{{ getLastContentMsg(turn)?.content }}</span>
                </div>
                <span class="sml-final-time">{{ getLastStepMsg(turn) ? formatTime(getLastStepMsg(turn)!.timestamp) : '' }}</span>
              </div>
              <!-- 正常内容消息 -->
              <div v-else-if="getLastContentMsg(turn)" class="sml-final-body">
                <div class="sml-final-text">
                  <div v-html="renderMarkdown(getLastContentMsg(turn)?.content || '')"></div>
                </div>
                <span class="sml-final-time">{{ getLastStepMsg(turn) ? formatTime(getLastStepMsg(turn)!.timestamp) : '' }}</span>
              </div>
            </div>

          </div>
        </div>
      </div>

      <!-- 全局加载占位 -->
      <div v-if="isLoading && turns.length === 0" class="sml-ai-block">
        <div class="sml-header-row sml-header-row--ai">
          <div class="sml-header-left">
            <div class="sml-ai-avatar-icon">
              <Loader2 :size="14" class="text-white animate-spin" />
            </div>
            <span class="sml-header-name">AI</span>
          </div>
        </div>
        <div class="sml-body-row sml-body-row--ai">
          <div class="sml-loading-dots">
            <span class="sml-dot sml-dot-1" />
            <span class="sml-dot sml-dot-2" />
            <span class="sml-dot sml-dot-3" />
          </div>
        </div>
      </div>
    </div>

    <!-- 加载更多指示器 -->
    <div v-if="isLoadingMore" class="sml-loading-more">
      <el-skeleton :rows="1" animated />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, toRef } from 'vue';
import {
  BrainCircuit, Check, ChevronDown,
  Cpu, FileText, Loader2, Wrench, XCircle,
  BookOpen, ArrowRight, AlertCircle, MessageSquare,
  User
} from '@lucide/vue';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import type { HistoryMessage } from '@xyxandwxx/api-gateway';
import type { AgentGroup } from '@xyxandwxx/api-gateway';
import AgentAvatar from '../../avatars/AgentAvatar.vue';
import { renderMarkdown } from '../../../utils/markdown.js';
import { useMessageList, type Turn } from '../../../composables/useMessageList.js';
import { useUserStore } from '../../../stores/user.js';

// ==================== 思考中...条目类型 ====================

/** 思考中...条目 */
interface ActivityEntry {
  text: string;
  timestamp: number;
  icon: any;
  iconClass: string;
  status?: 'pending' | 'success' | 'failed';
}

// ==================== Props ====================

export interface Props {
  messages: Record<string, HistoryMessage[]>;
  currentAgent: string;
  isGroupChat: boolean;
  showToolCallLog: boolean;
  isLoading: boolean;
  entryAgent?: string;
  groups?: AgentGroup[];
  theme?: 'dark' | 'light';
  /** 思考中...区域最大显示条数 */
  activityMaxEntries?: number;
  /** 默认查询列表（消息为空时显示） */
  defaultQuerys?: string[];
  /** 用户是否使用默认头像（true 时显示通用图标，false 时显示用户名前2字符） */
  isUserDefaultAvatar?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  theme: 'dark',
  activityMaxEntries: 5,
  defaultQuerys: () => [],
  isUserDefaultAvatar: true
});

const emit = defineEmits<{
  'select-query': [query: string];
}>();

// ==================== 使用共享 Composable ====================

const {
  messagesContainer,
  turns,
  isLoadingMore,
  onScroll,
  scrollToBottom,
  getMainAgentName,
  formatTime,
  formatTimeShort,
  getDocName,
  getTurnTime,
} = useMessageList({
  messages: toRef(props, 'messages'),
  currentAgent: toRef(props, 'currentAgent'),
  isGroupChat: toRef(props, 'isGroupChat'),
  isLoading: toRef(props, 'isLoading'),
  entryAgent: toRef(props, 'entryAgent'),
  groups: toRef(props, 'groups'),
});

// ==================== 流式状态判断（组件独有） ====================

/** 判断 Turn 是否正在流式接收 */
const isTurnStreaming = (turn: Turn): boolean => {
  for (let i = turn.steps.length - 1; i >= 0; i--) {
    if (turn.steps[i].type === 'content') {
      return turn.steps[i].msg.isStreaming === true;
    }
  }
  return turn.steps.length > 0;
};

/** 判断 Turn 是否为错误消息 */
const isTurnError = (turn: Turn): boolean => {
  const lastContent = getLastContentMsg(turn);
  return lastContent ? lastContent.role === MessageRole.Error : false;
};

/** 获取 Turn 中最后一条 content 消息 */
const getLastContentMsg = (turn: Turn): HistoryMessage | null => {
  for (let i = turn.steps.length - 1; i >= 0; i--) {
    if (turn.steps[i].type === 'content') {
      return turn.steps[i].msg;
    }
  }
  return null;
};

/** 获取 Turn 中最后一步的消息（用于时间戳显示） */
const getLastStepMsg = (turn: Turn): HistoryMessage | null => {
  if (turn.steps.length === 0) return null;
  return turn.steps[turn.steps.length - 1].msg;
};

// ==================== 思考中...（组件独有） ====================

/**
 * 获取思考中...条目（保留最后 N 条，FIFO 队列）
 */
const getActivityEntries = (turn: Turn): ActivityEntry[] => {
  const entries: ActivityEntry[] = [];

  for (const step of turn.steps) {
    if (step.type === 'ask') {
      entries.push({
        text: `${step.msg.fromAgent} → 唤起 ${step.msg.toAgent || step.msg.agent}`,
        timestamp: step.msg.timestamp,
        icon: ArrowRight,
        iconClass: 'sml-icon-blue'
      });
    } else if (step.type === 'reason') {
      entries.push({
        text: `智能体思考 · ${step.msg.agent}`,
        timestamp: step.msg.timestamp,
        icon: BrainCircuit,
        iconClass: 'sml-icon-emerald'
      });
    } else if (step.type === 'tool' && step.tool) {
      let label = `执行 ${step.tool.toolName}`;
      if (step.tool.toolName === 'runAgent') {
        try {
          const parsed = JSON.parse(step.tool.args);
          label = `智能体调度: ${parsed.agentName || parsed.agent || 'Unknown'}`;
        } catch { /* 保持默认 */ }
      } else if (step.tool.toolName === 'loadSkill') {
        try {
          const parsed = JSON.parse(step.tool.args);
          label = `加载技能: ${parsed.skillName || parsed.skill || 'Unknown'}`;
        } catch { /* 保持默认 */ }
      }
      entries.push({
        text: label,
        timestamp: step.tool.timestamp || step.msg.timestamp,
        icon: step.tool.toolName === 'runAgent' ? Cpu : step.tool.toolName === 'loadSkill' ? BookOpen : Wrench,
        iconClass: step.tool.toolName === 'runAgent' ? 'sml-icon-purple' : step.tool.toolName === 'loadSkill' ? 'sml-icon-amber' : 'sml-icon-yellow',
        status: step.tool.status
      });
    } else if (step.type === 'content' && step.msg.content) {
      const lines = step.msg.content.split('\n').filter(line => line.trim() !== '');
      for (const line of lines) {
        entries.push({
          text: line.length > 60 ? line.slice(0, 60) + '...' : line,
          timestamp: step.msg.timestamp,
          icon: FileText,
          iconClass: 'sml-icon-dim'
        });
      }
    } else if (step.type === 'step') {
      let label = step.msg.agent || '处理中...';
      if (step.msg.role === MessageRole.ToolResult) label = '工具返回结果';
      else if (step.msg.role === MessageRole.Command) label = '执行命令';
      entries.push({
        text: label,
        timestamp: step.msg.timestamp,
        icon: Cpu,
        iconClass: 'sml-icon-dim'
      });
    }
  }

  return entries.slice(-props.activityMaxEntries);
};

// ==================== 用户头像 ====================

const userStore = useUserStore();
const userDisplayName = computed(() => {
  const name = userStore.user?.username || '';
  return name ? name.slice(0, 2) : '';
});

defineExpose({
  scrollToBottom
});
</script>

<style scoped>
/* ==================== 暗色主题变量（默认） ==================== */
.sml-container {
  /* 基础变量 */
  --ml-bg: #0E1117;
  --ml-text: #c9d1d9;
  --ml-text-secondary: #8b949e;
  --ml-text-muted: #656d76;
  --ml-text-time: #768390;
  --ml-border: #444c56;
  --ml-border-light: #30363d;
  --ml-code-bg: rgba(13, 17, 23, 0.6);
  --ml-card-hover: rgba(110, 118, 129, 0.1);
  --ml-user-bg: rgba(37, 99, 235, 0.15);
  --ml-user-border: rgba(37, 99, 235, 0.3);
  --ml-user-avatar-bg: #2D333B;
  --ml-user-avatar-border: #444c56;
  --ml-user-avatar-color: #adbac7;
  --ml-user-time: rgba(255, 255, 255, 0.5);
  --ml-doc-bg: #0d1117;
  --ml-error-bg: rgba(239, 68, 68, 0.08);
  --ml-error-border: rgba(239, 68, 68, 0.3);
  --ml-error-text: #fca5a5;
  --ml-loading-dot: #656d76;
  --ml-code-inline-bg: rgba(110, 118, 129, 0.2);
  --ml-scroll-shadow: rgba(0, 0, 0, 0.2);
  --ml-action-color: #656d76;
  --ml-action-hover: #c9d1d9;
  --ml-cursor: #8b949e;
  /* Sample 特有变量 */
  --ml-activity-bg: rgba(22, 27, 34, 0.8);
  --ml-activity-border: #30363d;
  --ml-activity-entry-bg: transparent;
  --ml-activity-entry-hover: rgba(110, 118, 129, 0.08);
  --ml-activity-time: #484f58;
  --ml-activity-text: #8b949e;
  --ml-activity-label: #c9d1d9;
  --ml-activity-count: #656d76;
}

/* ==================== 亮色主题变量 ==================== */
.sml-container.sml-theme-light {
  --ml-bg: #ffffff;
  --ml-text: #1f2937;
  --ml-text-secondary: #6b7280;
  --ml-text-muted: #9ca3af;
  --ml-text-time: #9ca3af;
  --ml-border: #e5e7eb;
  --ml-border-light: #d1d5db;
  --ml-code-bg: #f3f4f6;
  --ml-card-hover: rgba(0, 0, 0, 0.04);
  --ml-user-bg: rgba(59, 130, 246, 0.1);
  --ml-user-border: rgba(59, 130, 246, 0.25);
  --ml-user-avatar-bg: #e5e7eb;
  --ml-user-avatar-border: #d1d5db;
  --ml-user-avatar-color: #4b5563;
  --ml-user-time: rgba(0, 0, 0, 0.45);
  --ml-doc-bg: #f9fafb;
  --ml-error-bg: rgba(239, 68, 68, 0.06);
  --ml-error-border: rgba(239, 68, 68, 0.2);
  --ml-error-text: #dc2626;
  --ml-loading-dot: #9ca3af;
  --ml-code-inline-bg: rgba(0, 0, 0, 0.06);
  --ml-scroll-shadow: rgba(0, 0, 0, 0.08);
  --ml-action-color: #9ca3af;
  --ml-action-hover: #374151;
  --ml-cursor: #6b7280;
  /* Sample 特有变量 */
  --ml-activity-bg: #f9fafb;
  --ml-activity-border: #e5e7eb;
  --ml-activity-entry-hover: rgba(0, 0, 0, 0.03);
  --ml-activity-time: #9ca3af;
  --ml-activity-text: #6b7280;
  --ml-activity-label: #1f2937;
  --ml-activity-count: #9ca3af;
}

/* ==================== 容器 ==================== */
.sml-container {
  height: 100%;
  overflow-y: auto;
  padding: 0;
  background-color: var(--ml-bg);
}

.sml-sticky-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background-color: var(--ml-bg);
  padding: 12px 20px;
}

.sml-empty {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ==================== 默认查询 ==================== */
.sml-default-queries {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  padding: 20px;
}

.sml-default-queries__title {
  font-size: 16px;
  font-weight: 500;
  color: var(--ml-text-secondary);
}

.sml-default-queries__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 400px;
}

.sml-default-query-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  background-color: var(--ml-card-hover);
  border: 1px solid var(--ml-border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 13px;
  color: var(--ml-text);
}

.sml-default-query-card:hover {
  background-color: var(--ml-user-bg);
  border-color: var(--ml-user-border);
}

.sml-default-query-icon {
  flex-shrink: 0;
  color: var(--ml-text-secondary);
}

.sml-turns {
  padding: 16px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 32px;
}

/* ==================== Turn ==================== */
.sml-turn {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* ==================== Header 行 ==================== */
.sml-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  padding: 0 4px;
}

.sml-header-row--ai {
  padding-right: 80px;
}

.sml-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sml-header-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ml-text);
}

.sml-header-time {
  font-size: 11px;
  color: var(--ml-text-time);
}

/* ==================== Body 行 ==================== */
.sml-body-row--user {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 12px;
  padding-left: 80px;
}

.sml-body-row--ai {
  padding-right: 80px;
}

/* ==================== 用户消息块 ==================== */
.sml-user-block {
  margin-bottom: 4px;
}

.sml-user-avatar {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  margin-top: 4px;
  border-radius: 4px;
  background-color: var(--ml-user-avatar-bg);
  border: 1px solid var(--ml-user-avatar-border);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ml-user-avatar-color);
  box-shadow: 0 1px 2px var(--ml-scroll-shadow);
}

.sml-user-bubble {
  background-color: var(--ml-user-bg);
  border: 1px solid var(--ml-user-border);
  border-radius: 12px;
  border-top-right-radius: 4px;
  padding: 28px 14px 14px 14px;
  box-shadow: 0 1px 2px var(--ml-scroll-shadow);
  position: relative;
  min-width: 150px;
}

.sml-user-docs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.sml-doc-item {
  display: flex;
  align-items: center;
  gap: 8px;
  background-color: var(--ml-doc-bg);
  border: 1px solid var(--ml-border);
  border-radius: 6px;
  padding: 6px 10px;
  font-size: 12px;
  cursor: pointer;
  transition: border-color 0.15s;
}

.sml-doc-item:hover {
  border-color: var(--ml-text-secondary);
}

.sml-doc-name {
  color: var(--ml-text);
  font-weight: 500;
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sml-user-text {
  font-size: 13px;
  color: var(--ml-text);
  line-height: 1.6;
  white-space: pre-wrap;
}

.sml-user-time {
  position: absolute;
  right: 12px;
  top: 8px;
  font-size: 10px;
  color: var(--ml-user-time);
  font-family: 'SF Mono', 'Fira Code', monospace;
}

/* ==================== AI 消息块 ==================== */
.sml-ai-block {
  margin-bottom: 4px;
}

.sml-ai-avatar-icon {
  width: 28px;
  height: 28px;
  border-radius: 4px;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ==================== 思考中...卡片 ==================== */
.sml-activity-card {
  width: 100%;
}

.sml-activity-details {
  background-color: var(--ml-activity-bg);
  border: 1px solid var(--ml-activity-border);
  border-radius: 10px;
  overflow: hidden;
}

.sml-activity-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  cursor: pointer;
  list-style: none;
  transition: background-color 0.15s;
  user-select: none;
}

.sml-activity-summary::-webkit-details-marker {
  display: none;
}

.sml-activity-summary:hover {
  background-color: var(--ml-card-hover);
}

.sml-activity-summary-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sml-activity-spinner {
  color: #3b82f6;
  animation: sml-spin 1s linear infinite;
}

.sml-activity-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ml-activity-label);
}

.sml-activity-count {
  font-size: 11px;
  color: var(--ml-activity-count);
}

.sml-chevron {
  opacity: 0.5;
  transition: transform 0.2s;
  color: var(--ml-text-secondary);
}

.sml-activity-details[open] .sml-chevron {
  transform: rotate(180deg);
}

.sml-activity-body {
  border-top: 1px solid var(--ml-activity-border);
  padding: 6px 0;
  max-height: 200px;
  overflow-y: auto;
}

.sml-activity-entry {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 14px;
  font-size: 11px;
  transition: background-color 0.1s;
}

.sml-activity-entry:hover {
  background-color: var(--ml-activity-entry-hover);
}

.sml-activity-time {
  flex-shrink: 0;
  font-family: 'SF Mono', 'Fira Code', monospace;
  font-size: 10px;
  color: var(--ml-activity-time);
  min-width: 58px;
}

.sml-activity-icon {
  flex-shrink: 0;
  opacity: 0.8;
}

.sml-activity-text {
  flex: 1;
  color: var(--ml-activity-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sml-activity-loading {
  display: flex;
  gap: 4px;
  padding: 8px 14px;
}

/* 图标颜色 */
.sml-icon-blue { color: #60a5fa; }
.sml-icon-purple { color: #c084fc; }
.sml-icon-amber { color: #fbbf24; }
.sml-icon-yellow { color: #fde047; }
.sml-icon-emerald { color: #34d399; }
.sml-icon-dim { color: var(--ml-text-muted); }

/* ==================== 完整消息 ==================== */
.sml-final-block {
  width: 100%;
}

.sml-final-body {
  padding: 12px 16px;
  background-color: var(--ml-card-hover);
  border: 1px solid var(--ml-border);
  border-radius: 10px;
}

.sml-final-time {
  display: block;
  font-size: 10px;
  color: var(--ml-text-time);
  font-family: 'SF Mono', 'Fira Code', monospace;
  margin-top: 6px;
  padding-left: 2px;
}

.sml-final-text {
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  color: var(--ml-text);
}

/* Markdown 渲染样式 */
.sml-final-text :deep(p) {
  margin: 0 0 8px 0;
}

.sml-final-text :deep(p:last-child) {
  margin-bottom: 0;
}

.sml-final-text :deep(code) {
  background-color: var(--ml-code-inline-bg);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'SF Mono', 'Fira Code', monospace;
  font-size: 0.9em;
}

.sml-final-text :deep(pre) {
  background-color: var(--ml-code-bg);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 8px 0;
  border: 1px solid var(--ml-border);
}

.sml-final-text :deep(pre code) {
  background: none;
  padding: 0;
}

/* 错误消息 */
.sml-error-body {
  padding: 12px 16px;
  background-color: var(--ml-error-bg);
  border: 1px solid var(--ml-error-border);
  border-radius: 10px;
}

.sml-error-inline {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  background-color: var(--ml-error-bg);
  border: 1px solid var(--ml-error-border);
  border-radius: 8px;
  padding: 10px 14px;
  color: var(--ml-error-text);
  font-size: 13px;
}

.sml-error-inline svg {
  flex-shrink: 0;
  margin-top: 2px;
}

/* 操作栏 */
.sml-final-actions {
  display: flex;
  align-items: center;
  gap: 16px;
  padding-top: 12px;
  opacity: 0;
  transition: opacity 0.15s;
}

.sml-ai-block:hover .sml-final-actions {
  opacity: 1;
}

/* ==================== 加载动画 ==================== */
.sml-loading-dots {
  display: flex;
  gap: 4px;
  padding-left: 4px;
  padding-top: 4px;
}

.sml-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--ml-loading-dot);
  animation: sml-dot-bounce 1.4s ease-in-out infinite;
}

.sml-dot-1 { animation-delay: 0ms; }
.sml-dot-2 { animation-delay: 150ms; }
.sml-dot-3 { animation-delay: 300ms; }

@keyframes sml-dot-bounce {
  0%, 80%, 100% {
    transform: scale(1);
    opacity: 0.4;
  }
  40% {
    transform: scale(1.3);
    opacity: 1;
  }
}

@keyframes sml-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.sml-loading-more {
  padding: 12px 16px;
}

/* ==================== 工具类 ==================== */
.text-blue-500 { color: #3b82f6; }
.text-green-500 { color: #22c55e; }
.text-red-500 { color: #ef4444; }
.text-blue-400 { color: #60a5fa; }
.text-white { color: #ffffff; }
.animate-spin { animation: sml-spin 1s linear infinite; }
.mr-1 { margin-right: 4px; }
</style>
