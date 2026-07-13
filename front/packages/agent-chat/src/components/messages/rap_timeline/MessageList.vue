<template>
  <div :class="['rml-container', theme === 'light' ? 'rml-theme-light' : '']" ref="messagesContainer" @scroll="onScroll">
    <!-- Sticky Header Slot -->
    <div class="rml-sticky-header">
      <slot name="sticky-header" />
    </div>

    <div v-if="turns.length === 0 && !isLoading" class="rml-empty">
      <!-- 默认查询卡片 -->
      <div v-if="defaultQuerys.length > 0" class="rml-default-queries">
        <div class="rml-default-queries__title">有什么可以帮您的？</div>
        <div class="rml-default-queries__list">
          <div
            v-for="(query, index) in defaultQuerys"
            :key="index"
            class="rml-default-query-card"
            @click="emit('select-query', query)"
          >
            <MessageSquare :size="16" class="rml-default-query-icon" />
            <span>{{ query }}</span>
          </div>
        </div>
      </div>
      <el-empty v-else description="开始一段新的对话吧" />
    </div>

    <div class="rml-turns">
      <div v-for="(turn, tIdx) in turns" :key="tIdx" class="rml-turn">

        <!-- ====== 用户提问（右侧） —— 与 sample 保持一致 ====== -->
        <div v-if="turn.userMsg" class="rml-user-block">
          <div class="rml-body-row rml-body-row--user">
            <div class="rml-user-bubble">
              <!-- 附件 -->
              <div v-if="turn.userMsg.documents && turn.userMsg.documents.length > 0" class="rml-user-docs">
                <div v-for="(doc, i) in turn.userMsg.documents" :key="i" class="rml-doc-item">
                  <FileText :size="12" class="text-blue-400" />
                  <span class="rml-doc-name">{{ getDocName(doc) }}</span>
                </div>
              </div>
              <div class="rml-user-text">{{ turn.userMsg.content }}</div>
              <div class="rml-user-time">{{ formatTime(turn.userMsg.timestamp) }}</div>
            </div>
            <div class="rml-user-avatar">
              <User v-if="props.isUserDefaultAvatar" :size="14" />
              <template v-else>{{ userDisplayName }}</template>
            </div>
          </div>
        </div>

        <!-- ====== AI 消息（左侧） —— 折叠式实时消息面板 ====== -->
        <div v-if="turn.steps.length > 0" class="rml-ai-block">
          <!-- 头部：头像 + 智能体名称 + 时间 -->
          <div class="rml-header-row rml-header-row--ai">
            <div class="rml-header-left">
              <AgentAvatar
                :agent-name="getMainAgentName(turn)"
                size="small"
              />
              <span class="rml-header-name">{{ getMainAgentName(turn) }}</span>
            </div>
            <span class="rml-header-time">{{ getTurnTime(turn) }}</span>
          </div>

          <!-- 消息展示区 -->
          <div class="rml-body-row rml-body-row--ai">
            <!-- 模式 A：流式接收中 — 折叠面板显示实时消息和时间线 -->
            <template v-if="isTurnStreaming(turn)">
              <details class="rml-collapse-card">
                <!-- 折叠摘要：实时消息 -->
                <summary class="rml-collapse-summary">
                  <div class="rml-summary-left">
                    <Loader2 :size="12" class="rml-summary-spinner" />
                    <span class="rml-summary-text rml-summary-text--animating">{{ getRealtimeText(turn) }}</span>
                    <span class="rml-typing-cursor"></span>
                  </div>
                  <div class="rml-summary-right">
                    <span class="rml-pulse-dot"></span>
                    <ChevronDown :size="12" class="rml-chevron" />
                  </div>
                </summary>

                <!-- 展开内容：完整时间线 -->
                <div class="rml-collapse-body">
                  <div class="rml-timeline">
                    <div v-for="(step, i) in turn.steps" :key="`step-${i}`" class="rml-step">
                      <div :class="step.type === 'content' ? 'rml-final-dot' : 'rml-step-dot'" />
                      <div class="rml-step-inner">
                        <!-- AskAgent：智能体调度 -->
                        <template v-if="step.type === 'ask'">
                          <div class="rml-step-simple">
                            <Cpu :size="12" class="rml-icon-dim" />
                            <span class="rml-step-mono">{{ step.msg.fromAgent }}</span>
                            <ArrowRight :size="10" class="rml-icon-dim mx-0_5" />
                            <span class="rml-step-mono-light">唤起 {{ step.msg.toAgent || step.msg.agent }}</span>
                          </div>
                        </template>

                        <!-- 推理过程：智能体思考 -->
                        <template v-else-if="step.type === 'reason'">
                          <details class="rml-tool-card rml-tool-think">
                            <summary class="rml-tool-summary-card">
                              <div class="rml-tool-card-inner">
                                <div class="rml-tool-icon-wrap rml-tool-icon-emerald">
                                  <BrainCircuit :size="12" class="text-emerald-400" />
                                </div>
                                <span class="rml-tool-label">
                                  智能体思考 <span class="text-emerald-400_60">· {{ step.msg.agent }}</span>
                                </span>
                              </div>
                              <div class="rml-tool-card-right">
                                <template v-if="isReasonPending(step, tIdx, i)">
                                  <Loader2 :size="12" class="text-emerald-400 rml-spin" />
                                </template>
                                <template v-else>
                                  <Check :size="12" class="text-green-500" />
                                </template>
                                <ChevronRight :size="12" class="rml-chevron-right" />
                              </div>
                            </summary>
                            <div class="rml-tool-detail-body">{{ step.msg.reasonContent }}</div>
                          </details>
                        </template>

                        <!-- 工具调用 -->
                        <template v-else-if="step.type === 'tool' && step.tool">
                          <!-- 智能体调度 runAgent -->
                          <div v-if="step.tool.toolName === 'runAgent'" class="rml-tool-card rml-tool-dispatch">
                            <div class="rml-tool-card-inner">
                              <div class="rml-tool-icon-wrap rml-tool-icon-purple">
                                <Cpu :size="12" class="text-purple-400" />
                              </div>
                              <span class="rml-tool-label">
                                智能体调度: <span class="rml-tool-highlight-purple">{{ parseToolArg(step.tool, 'agentName') || parseToolArg(step.tool, 'agent') || 'Unknown' }}</span>
                              </span>
                            </div>
                            <ToolStatusIcon :status="step.tool.status" />
                          </div>
                          <!-- 加载技能 loadSkill -->
                          <div v-else-if="step.tool.toolName === 'loadSkill'" class="rml-tool-card rml-tool-skill">
                            <div class="rml-tool-card-inner">
                              <div class="rml-tool-icon-wrap rml-tool-icon-amber">
                                <BookOpen :size="12" class="text-amber-400" />
                              </div>
                              <span class="rml-tool-label">
                                加载技能: <span class="rml-tool-highlight-amber">{{ parseToolArg(step.tool, 'skillName') || parseToolArg(step.tool, 'skill') || 'Unknown' }}</span>
                              </span>
                            </div>
                            <ToolStatusIcon :status="step.tool.status" />
                          </div>
                          <!-- 通用工具调用 -->
                          <details v-else class="rml-tool-card rml-tool-generic">
                            <summary class="rml-tool-summary-card">
                              <div class="rml-tool-card-inner">
                                <div class="rml-tool-icon-wrap rml-tool-icon-yellow">
                                  <Wrench :size="12" class="text-yellow-400" />
                                </div>
                                <span class="rml-tool-label">
                                  工具调用: <span class="rml-tool-highlight-yellow">{{ step.tool.toolName }}</span>
                                </span>
                              </div>
                              <div class="rml-tool-card-right">
                                <ToolStatusIcon :status="step.tool.status" />
                                <ChevronRight :size="12" class="rml-chevron-right" />
                              </div>
                            </summary>
                            <div class="rml-tool-detail-body">
                              <div v-if="step.tool.args" class="rml-tool-section">
                                <span class="text-purple-400_80">Args:</span> {{ step.tool.args }}
                              </div>
                              <div v-if="step.tool.status === 'success' && step.tool.result">
                                <span class="text-green-400_80">Result:</span> {{ step.tool.result }}
                              </div>
                              <div v-if="step.tool.status === 'failed' && step.tool.error" class="text-red-400_80">
                                Error: {{ step.tool.error }}
                              </div>
                            </div>
                          </details>
                        </template>

                        <!-- 正文内容 -->
                        <template v-else-if="step.type === 'content'">
                          <div class="rml-final-body">
                            <div :class="['rml-final-text', { 'rml-final-error': isErrorMsg(step.msg) }]">
                              <template v-if="isErrorMsg(step.msg)">
                                <div class="rml-error-inline">
                                  <AlertCircle :size="14" />
                                  <span>{{ step.msg.content }}</span>
                                </div>
                              </template>
                              <template v-else>
                                <div v-html="renderMarkdown(step.msg.content || '')"></div>
                              </template>
                              <span v-if="step.msg.isStreaming" class="rml-cursor" />
                            </div>
                          </div>
                        </template>

                        <!-- AskUser：智能体询问用户 -->
                        <template v-else-if="step.type === 'askUser'">
                          <div class="rml-tool-card rml-tool-askuser">
                            <div class="rml-tool-card-inner">
                              <div class="rml-tool-icon-wrap rml-tool-icon-amber">
                                <CircleHelp :size="12" class="text-amber-400" />
                              </div>
                              <span class="rml-tool-label">
                                智能体询问: <span class="rml-tool-highlight-amber">{{ step.msg.agent }}</span>
                              </span>
                            </div>
                          </div>
                          <div v-if="step.msg.content" class="rml-askuser-body">
                            <div class="rml-askuser-text" v-html="renderMarkdown(step.msg.content || '')"></div>
                          </div>
                        </template>

                        <!-- 其他内部步骤 -->
                        <template v-else>
                          <div class="rml-step-simple">
                            <Cpu :size="12" class="rml-icon-dim" />
                            <span class="rml-step-mono">{{ getStepLabel(step) }}</span>
                          </div>
                        </template>

                        <!-- 步骤时间 -->
                        <span v-if="step.msg.timestamp" class="rml-step-time">{{ formatTime(step.msg.timestamp) }}</span>
                      </div>
                    </div>

                    <!-- 加载中占位 -->
                    <div v-if="tIdx === turns.length - 1 && isLoading && turn.steps.length === 0" class="rml-loading-step">
                      <div class="rml-step-dot-sm" />
                      <div class="rml-loading-dots">
                        <span class="rml-dot rml-dot-1" />
                        <span class="rml-dot rml-dot-2" />
                        <span class="rml-dot rml-dot-3" />
                      </div>
                    </div>
                  </div>
                </div>
              </details>
            </template>

            <!-- 模式 B：完成/历史 — 直接显示最后一条消息 -->
            <template v-else>
              <!-- 错误消息 -->
              <div v-if="isTurnError(turn)" class="rml-error-body">
                <div class="rml-error-inline">
                  <AlertCircle :size="14" />
                  <span>{{ getLastContentMsg(turn)?.content }}</span>
                </div>
                <span class="rml-final-time">{{ getLastStepMsg(turn) ? formatTime(getLastStepMsg(turn)!.timestamp) : '' }}</span>
              </div>
              <!-- 正常内容消息 -->
              <div v-else-if="getLastContentMsg(turn)" class="rml-completed-text">
                <div v-html="renderMarkdown(getLastContentMsg(turn)?.content || '')"></div>
                <span class="rml-final-time">{{ getLastStepMsg(turn) ? formatTime(getLastStepMsg(turn)!.timestamp) : '' }}</span>
              </div>
            </template>
          </div>
        </div>
      </div>

      <!-- 全局加载占位 -->
      <div v-if="isLoading && turns.length === 0" class="rml-ai-block">
        <div class="rml-header-row rml-header-row--ai">
          <div class="rml-header-left">
            <div class="rml-ai-avatar-icon">
              <Loader2 :size="14" class="text-white rml-spin" />
            </div>
            <span class="rml-header-name">AI</span>
          </div>
        </div>
        <div class="rml-body-row rml-body-row--ai">
          <div class="rml-loading-dots">
            <span class="rml-dot rml-dot-1" />
            <span class="rml-dot rml-dot-2" />
            <span class="rml-dot rml-dot-3" />
          </div>
        </div>
      </div>
    </div>

    <!-- 加载更多指示器 -->
    <div v-if="isLoadingMore" class="rml-loading-more">
      <el-skeleton :rows="1" animated />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, toRef, h, defineComponent, type PropType } from 'vue';
import {
  BrainCircuit, Check, ChevronDown, ChevronRight, CircleHelp,
  Cpu, FileText, Loader2, Wrench, XCircle,
  BookOpen, ArrowRight, AlertCircle, MessageSquare,
  User
} from '@lucide/vue';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import type { HistoryMessage } from '@xyxandwxx/api-gateway';
import type { AgentGroup } from '@xyxandwxx/api-gateway';
import AgentAvatar from '../../avatars/AgentAvatar.vue';
import { renderMarkdown } from '../../../utils/markdown.js';
import { useMessageList, type ToolCall, type InternalStep, type Turn } from '../../../composables/useMessageList.js';
import { useUserStore } from '../../../stores/user.js';

// ==================== 工具状态图标组件 ====================

/** 工具调用状态图标 */
const ToolStatusIcon = defineComponent({
  name: 'ToolStatusIcon',
  props: {
    status: {
      type: String as PropType<'pending' | 'success' | 'failed'>,
      required: true
    }
  },
  setup(props) {
    return () => {
      if (props.status === 'success') return h(Check, { size: 12, class: 'text-green-500' });
      if (props.status === 'failed') return h(XCircle, { size: 12, class: 'text-red-500' });
      return h(Loader2, { size: 12, class: 'text-blue-500 rml-spin' });
    };
  }
});

// ==================== Props ====================

interface Props {
  messages: Record<string, HistoryMessage[]>;
  currentAgent: string;
  isGroupChat: boolean;
  showToolCallLog: boolean;
  isLoading: boolean;
  entryAgent?: string;
  groups?: AgentGroup[];
  theme?: 'dark' | 'light';
  /** 默认查询列表（消息为空时显示） */
  defaultQuerys?: string[];
  /** 用户是否使用默认头像（true 时显示通用图标，false 时显示用户名前2字符） */
  isUserDefaultAvatar?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  theme: 'dark',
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
  getStepLabel,
  isErrorMsg,
  formatTime,
  parseToolArg,
  getTurnTime,
  getDocName,
} = useMessageList({
  messages: toRef(props, 'messages'),
  currentAgent: toRef(props, 'currentAgent'),
  isGroupChat: toRef(props, 'isGroupChat'),
  isLoading: toRef(props, 'isLoading'),
  entryAgent: toRef(props, 'entryAgent'),
  groups: toRef(props, 'groups'),
});

// ==================== 状态判断方法 ====================

/** 判断 Turn 是否正在流式接收 */
const isTurnStreaming = (turn: Turn): boolean => {
  // 如果是最后一个 Turn 且正在加载，始终认为是流式状态
  // 这样可以避免在步骤切换时出现闪烁
  const isLastTurn = turns.value.length > 0 && turns.value[turns.value.length - 1] === turn;
  if (isLastTurn && props.isLoading) {
    return true;
  }

  // 否则检查最后一个 content 步骤的 isStreaming 状态
  for (let i = turn.steps.length - 1; i >= 0; i--) {
    if (turn.steps[i].type === 'content') {
      return turn.steps[i].msg.isStreaming === true;
    }
  }
  return false;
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

/** 判断智能体思考是否正在进行中 */
const isReasonPending = (step: InternalStep, turnIndex: number, stepIndex: number): boolean => {
  if (step.msg.isStreaming) return true;
  if (turnIndex === turns.value.length - 1 && props.isLoading) {
    const currentTurn = turns.value[turnIndex];
    const hasContentAfter = currentTurn.steps.slice(stepIndex + 1).some(s => s.type === 'content');
    return !hasContentAfter;
  }
  return false;
};

// ==================== 实时消息文本 ====================

/**
 * 获取实时消息显示文本
 * - 思考中: "思考中 : {前10个字符}"
 * - 工具调用: "执行操作 : {工具名称}"
 * - 智能体回复: "{前10个字符}"
 * - 错误: "错误 : {前10个字符}"
 * - 加载中: "思考中..."
 */
const getRealtimeText = (turn: Turn): string => {
  // 如果正在流式接收，遍历步骤找最新状态
  if (isTurnStreaming(turn)) {
    // 从后往前遍历，找最新的有意义步骤
    for (let i = turn.steps.length - 1; i >= 0; i--) {
      const step = turn.steps[i];

      // 内容步骤（流式接收中）
      if (step.type === 'content' && step.msg.isStreaming && step.msg.content) {
        const text = step.msg.content.trim();
        return text.length > 10 ? text.slice(0, 10) + '...' : text;
      }

      // 工具调用
      if (step.type === 'tool' && step.tool) {
        if (step.tool.status === 'pending') {
          return `执行操作 : ${step.tool.toolName}`;
        }
      }

      // 思考中
      if (step.type === 'reason') {
        if (step.msg.reasonContent) {
          const text = step.msg.reasonContent.trim();
          const preview = text.length > 10 ? text.slice(0, 10) + '...' : text;
          return `思考中 : ${preview}`;
        }
        return '思考中...';
      }
    }

    return '思考中...';
  }

  // 错误消息
  if (isTurnError(turn)) {
    const lastContent = getLastContentMsg(turn);
    if (lastContent?.content) {
      const text = lastContent.content.trim();
      return text.length > 10 ? text.slice(0, 10) + '...' : text;
    }
    return '发生错误';
  }

  // 完成状态：显示最后内容的前10个字符
  const lastContent = getLastContentMsg(turn);
  if (lastContent?.content) {
    const text = lastContent.content.trim();
    return text.length > 10 ? text.slice(0, 10) + '...' : text;
  }

  return '处理中...';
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
.rml-container {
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
  /* Timeline 特有变量 */
  --ml-dot-bg: rgba(59, 130, 246, 0.5);
  --ml-dot-shadow: #0E1117;
  --ml-step-text: #656d76;
  --ml-step-text-light: #8b949e;
  --ml-tool-label: rgba(201, 209, 217, 0.8);
  --ml-tool-detail-bg: rgba(13, 17, 23, 0.3);
  --ml-tool-detail-text: #656d76;
  /* 折叠面板变量 */
  --ml-collapse-bg: rgba(22, 27, 34, 0.8);
  --ml-collapse-border: #30363d;
  --ml-collapse-hover: rgba(110, 118, 129, 0.12);
  --ml-summary-text: #c9d1d9;
  --ml-summary-spinner: #3b82f6;
  --ml-summary-check: #22c55e;
  --ml-summary-error: #ef4444;
}

/* ==================== 亮色主题变量 ==================== */
.rml-container.rml-theme-light {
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
  --ml-dot-bg: rgba(59, 130, 246, 0.6);
  --ml-dot-shadow: #ffffff;
  --ml-step-text: #9ca3af;
  --ml-step-text-light: #6b7280;
  --ml-tool-label: rgba(31, 41, 55, 0.85);
  --ml-tool-detail-bg: #f9fafb;
  --ml-tool-detail-text: #6b7280;
  --ml-collapse-bg: #f9fafb;
  --ml-collapse-border: #e5e7eb;
  --ml-collapse-hover: rgba(0, 0, 0, 0.04);
  --ml-summary-text: #1f2937;
  --ml-summary-spinner: #3b82f6;
  --ml-summary-check: #22c55e;
  --ml-summary-error: #ef4444;
}

/* ==================== 容器 ==================== */
.rml-container {
  height: 100%;
  overflow-y: auto;
  padding: 0;
  background-color: var(--ml-bg);
}

.rml-sticky-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background-color: var(--ml-bg);
  padding: 12px 20px;
}

.rml-empty {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ==================== 默认查询 ==================== */
.rml-default-queries {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  padding: 20px;
}

.rml-default-queries__title {
  font-size: 16px;
  font-weight: 500;
  color: var(--ml-text-secondary);
}

.rml-default-queries__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 400px;
}

.rml-default-query-card {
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

.rml-default-query-card:hover {
  background-color: var(--ml-user-bg);
  border-color: var(--ml-user-border);
}

.rml-default-query-icon {
  flex-shrink: 0;
  color: var(--ml-text-secondary);
}

.rml-turns {
  padding: 16px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 32px;
}

/* ==================== Turn ==================== */
.rml-turn {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* ==================== Header 行 ==================== */
.rml-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  padding: 0 4px;
}

.rml-header-row--ai {
  padding-right: 80px;
}

.rml-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rml-header-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ml-text);
}

.rml-header-time {
  font-size: 11px;
  color: var(--ml-text-time);
}

/* ==================== Body 行 ==================== */
.rml-body-row--user {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 12px;
  padding-left: 80px;
}

.rml-body-row--ai {
  padding-right: 80px;
}

/* ==================== 用户消息块（与 sample 保持一致） ==================== */
.rml-user-block {
  margin-bottom: 4px;
}

.rml-user-avatar {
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

.rml-user-bubble {
  background-color: var(--ml-user-bg);
  border: 1px solid var(--ml-user-border);
  border-radius: 12px;
  border-top-right-radius: 4px;
  padding: 28px 14px 14px 14px;
  box-shadow: 0 1px 2px var(--ml-scroll-shadow);
  position: relative;
  min-width: 150px;
}

.rml-user-docs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.rml-doc-item {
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

.rml-doc-item:hover {
  border-color: var(--ml-text-secondary);
}

.rml-doc-name {
  color: var(--ml-text);
  font-weight: 500;
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rml-user-text {
  font-size: 13px;
  color: var(--ml-text);
  line-height: 1.6;
  white-space: pre-wrap;
}

.rml-user-time {
  position: absolute;
  right: 12px;
  top: 8px;
  font-size: 10px;
  color: var(--ml-user-time);
  font-family: 'SF Mono', 'Fira Code', monospace;
}

/* ==================== AI 消息块 ==================== */
.rml-ai-block {
  margin-bottom: 4px;
}

.rml-ai-avatar-icon {
  width: 28px;
  height: 28px;
  border-radius: 4px;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ==================== 折叠面板 ==================== */
.rml-collapse-card {
  width: 100%;
  background-color: var(--ml-collapse-bg);
  border: 1px solid var(--ml-collapse-border);
  border-radius: 10px;
  overflow: hidden;
}

.rml-collapse-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  cursor: pointer;
  list-style: none;
  transition: background-color 0.15s;
  user-select: none;
}

.rml-collapse-summary::-webkit-details-marker {
  display: none;
}

.rml-collapse-summary:hover {
  background-color: var(--ml-collapse-hover);
}

.rml-summary-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.rml-summary-spinner {
  flex-shrink: 0;
  color: var(--ml-summary-spinner);
  animation: rml-spin 1s linear infinite;
}

.rml-summary-check {
  flex-shrink: 0;
  color: var(--ml-summary-check);
}

.rml-summary-error {
  flex-shrink: 0;
  color: var(--ml-summary-error);
}

.rml-summary-text {
  font-size: 12px;
  font-weight: 500;
  color: var(--ml-summary-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 流式接收中的文字动画效果 */
.rml-summary-text--animating {
  animation: rml-text-shimmer 8s ease-in-out infinite;
  background: linear-gradient(
    90deg,
    var(--ml-summary-text) 0%,
    var(--ml-summary-text) 40%,
    var(--ml-summary-spinner) 50%,
    var(--ml-summary-text) 60%,
    var(--ml-summary-text) 100%
  );
  background-size: 200% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}

@keyframes rml-text-shimmer {
  0% { background-position: 200% center; }
  100% { background-position: -200% center; }
}

/* 打字光标 */
.rml-typing-cursor {
  display: inline-block;
  width: 2px;
  height: 14px;
  background-color: var(--ml-summary-spinner);
  animation: rml-cursor-blink 1s step-end infinite;
  vertical-align: middle;
  margin-left: 2px;
  flex-shrink: 0;
}

@keyframes rml-cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* 右侧区域 */
.rml-summary-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

/* 脉冲圆点 - 表示正在活动 */
.rml-pulse-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--ml-summary-spinner);
  animation: rml-pulse 1.5s ease-in-out infinite;
}

@keyframes rml-pulse {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.4;
    transform: scale(0.8);
  }
}

.rml-chevron {
  flex-shrink: 0;
  opacity: 0.5;
  transition: transform 0.2s;
  color: var(--ml-text-secondary);
}

.rml-collapse-card[open] .rml-chevron {
  transform: rotate(180deg);
}

.rml-collapse-body {
  border-top: 1px solid var(--ml-collapse-border);
  padding: 12px 0;
  max-height: 400px;
  overflow-y: auto;
}

/* ==================== 错误消息 ==================== */
.rml-error-body {
  padding: 0 14px;
}

.rml-error-inline {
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

.rml-error-inline svg {
  flex-shrink: 0;
  margin-top: 2px;
}

/* ==================== 完成状态消息（模式 B） ==================== */
.rml-completed-text {
  padding: 0 14px;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  color: var(--ml-text);
}

/* Markdown 渲染样式 */
.rml-completed-text :deep(p) {
  margin: 0 0 8px 0;
}

.rml-completed-text :deep(p:last-child) {
  margin-bottom: 0;
}

.rml-completed-text :deep(code) {
  background-color: var(--ml-code-inline-bg);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'SF Mono', 'Fira Code', monospace;
  font-size: 0.9em;
}

.rml-completed-text :deep(pre) {
  background-color: var(--ml-code-bg);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 8px 0;
  border: 1px solid var(--ml-border);
}

.rml-completed-text :deep(pre code) {
  background: none;
  padding: 0;
}

.rml-final-time {
  display: block;
  font-size: 10px;
  color: var(--ml-text-time);
  font-family: 'SF Mono', 'Fira Code', monospace;
  margin-top: 6px;
  padding-left: 2px;
}

/* ==================== 时间线（展开内容） ==================== */
.rml-timeline {
  position: relative;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 竖线 */
.rml-timeline::before {
  content: '';
  position: absolute;
  top: 8px;
  bottom: 8px;
  left: 4px;
  width: 1px;
  background-color: var(--ml-border);
}

/* ==================== 步骤节点 ==================== */
.rml-step {
  position: relative;
  margin-top: 4px;
  display: flex;
  align-items: flex-start;
}

.rml-step-inner {
  flex: 1;
  min-width: 0;
}

.rml-step-time {
  flex-shrink: 0;
  font-size: 10px;
  color: var(--ml-text-time);
  font-family: 'SF Mono', 'Fira Code', monospace;
  padding-left: 12px;
  white-space: nowrap;
  margin-top: 2px;
}

/* 大圆点（主智能体步骤） */
.rml-step-dot {
  position: absolute;
  left: -20px;
  top: 6px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: var(--ml-dot-bg);
  box-shadow: 0 0 0 4px var(--ml-dot-shadow);
  z-index: 5;
}

/* 小圆点（简化节点） */
.rml-step-dot-sm {
  position: absolute;
  left: -18px;
  top: 6px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--ml-loading-dot);
  box-shadow: 0 0 0 4px var(--ml-dot-shadow);
  z-index: 5;
}

/* ==================== 简化步骤 ==================== */
.rml-step-simple {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--ml-step-text);
  padding: 2px 0 2px 4px;
}

.rml-step-mono {
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: var(--ml-step-text);
}

.rml-step-mono-light {
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: var(--ml-step-text-light);
}

.rml-icon-dim {
  opacity: 0.6;
}

/* ==================== 工具调用卡片 ==================== */
.rml-tool-card {
  border-radius: 8px;
  width: 100%;
  max-width: 95%;
  box-shadow: 0 1px 2px var(--ml-scroll-shadow);
}

/* 非折叠卡片（div） */
div.rml-tool-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
}

/* 折叠卡片（details） */
details.rml-tool-card {
  overflow: hidden;
}

.rml-tool-summary-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  cursor: pointer;
  list-style: none;
  transition: background-color 0.15s;
}

.rml-tool-summary-card::-webkit-details-marker {
  display: none;
}

.rml-tool-summary-card:hover {
  background-color: var(--ml-card-hover);
}

.rml-tool-card-inner {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  min-width: 0;
}

.rml-tool-card-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.rml-tool-icon-wrap {
  padding: 4px;
  border-radius: 4px;
  flex-shrink: 0;
}

.rml-tool-label {
  color: var(--ml-tool-label);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rml-chevron-right {
  opacity: 0.5;
  transition: transform 0.2s;
}

details.rml-tool-card[open] .rml-chevron-right {
  transform: rotate(90deg);
}

.rml-tool-detail-body {
  padding: 4px 12px 12px;
  border-top: 1px solid var(--ml-border);
  font-size: 11px;
  color: var(--ml-tool-detail-text);
  line-height: 1.6;
  white-space: pre-wrap;
  font-family: 'SF Mono', 'Fira Code', monospace;
  background-color: var(--ml-tool-detail-bg);
}

.rml-tool-section {
  margin-bottom: 4px;
}

/* 图标背景色 */
.rml-tool-icon-purple { background-color: rgba(168, 85, 247, 0.2); }
.rml-tool-icon-amber { background-color: rgba(245, 158, 11, 0.2); }
.rml-tool-icon-yellow { background-color: rgba(234, 179, 8, 0.2); }
.rml-tool-icon-emerald { background-color: rgba(16, 185, 129, 0.2); }

/* 高亮文字 */
.rml-tool-highlight-purple { font-weight: 600; color: #c4b5fd; }
.rml-tool-highlight-amber { font-weight: 600; color: #fcd34d; }
.rml-tool-highlight-yellow { font-weight: 600; color: #fde047; }

/* 亮色主题下调整高亮文字对比度 */
.rml-theme-light .rml-tool-highlight-purple { color: #7c3aed; }
.rml-theme-light .rml-tool-highlight-amber { color: #d97706; }
.rml-theme-light .rml-tool-highlight-yellow { color: #ca8a04; }

/* 卡片变体边框 */
.rml-tool-think {
  background-color: rgba(16, 185, 129, 0.05);
  border: 1px solid rgba(16, 185, 129, 0.25);
}

.rml-tool-dispatch {
  background-color: rgba(168, 85, 247, 0.08);
  border: 1px solid rgba(168, 85, 247, 0.25);
}

.rml-tool-skill {
  background-color: rgba(245, 158, 11, 0.05);
  border: 1px solid rgba(245, 158, 11, 0.25);
}

.rml-tool-generic {
  background-color: rgba(234, 179, 8, 0.05);
  border: 1px solid rgba(234, 179, 8, 0.25);
}

.rml-tool-askuser {
  background-color: rgba(245, 158, 11, 0.08);
  border: 1px solid rgba(245, 158, 11, 0.3);
}

/* 亮色主题下卡片背景加深 */
.rml-theme-light .rml-tool-think { background-color: rgba(16, 185, 129, 0.08); }
.rml-theme-light .rml-tool-dispatch { background-color: rgba(168, 85, 247, 0.1); }
.rml-theme-light .rml-tool-skill { background-color: rgba(245, 158, 11, 0.08); }
.rml-theme-light .rml-tool-generic { background-color: rgba(234, 179, 8, 0.08); }

/* AskUser 智能体询问用户 */
.rml-askuser-body {
  padding: 4px 0 4px 4px;
}

.rml-askuser-text {
  font-size: 13px;
  line-height: 1.6;
  color: var(--ml-text);
  white-space: pre-wrap;
}

/* AskUser 内容 Markdown 渲染样式 */
.rml-askuser-text :deep(p) {
  margin: 0 0 8px 0;
}

.rml-askuser-text :deep(p:last-child) {
  margin-bottom: 0;
}

.rml-askuser-text :deep(code) {
  background-color: var(--ml-code-inline-bg);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'SF Mono', 'Fira Code', monospace;
  font-size: 0.9em;
}

.rml-askuser-text :deep(pre) {
  background-color: var(--ml-code-bg);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 8px 0;
  border: 1px solid var(--ml-border);
}

.rml-askuser-text :deep(pre code) {
  background: none;
  padding: 0;
}

.rml-askuser-text :deep(strong) {
  font-weight: 600;
}

.rml-askuser-text :deep(ul),
.rml-askuser-text :deep(ol) {
  margin: 4px 0;
  padding-left: 20px;
}

.rml-askuser-text :deep(li) {
  margin: 2px 0;
}

/* ==================== 最终回复 ==================== */
.rml-final-dot {
  position: absolute;
  left: -22px;
  top: 8px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background-color: #3b82f6;
  box-shadow: 0 0 0 4px var(--ml-dot-shadow);
  z-index: 5;
}

.rml-final-body {
  padding-left: 6px;
  padding-bottom: 8px;
}

.rml-final-text {
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  color: var(--ml-text);
}

/* Markdown 渲染样式 */
.rml-final-text :deep(p) {
  margin: 0 0 8px 0;
}

.rml-final-text :deep(p:last-child) {
  margin-bottom: 0;
}

.rml-final-text :deep(code) {
  background-color: var(--ml-code-inline-bg);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'SF Mono', 'Fira Code', monospace;
  font-size: 0.9em;
}

.rml-final-text :deep(pre) {
  background-color: var(--ml-code-bg);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 8px 0;
  border: 1px solid var(--ml-border);
}

.rml-final-text :deep(pre code) {
  background: none;
  padding: 0;
}

.rml-final-error {
  color: #f87171;
}

/* 流式光标 */
.rml-cursor {
  display: inline-block;
  width: 6px;
  height: 14px;
  margin-left: 4px;
  background-color: var(--ml-cursor);
  animation: cursor-blink 1s step-end infinite;
  vertical-align: middle;
}

@keyframes cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* 旋转动画 */
.rml-spin {
  animation: rml-spin 1s linear infinite;
}

@keyframes rml-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* ==================== 加载动画 ==================== */
.rml-loading-step {
  position: relative;
  margin-top: 4px;
}

.rml-loading-dots {
  display: flex;
  gap: 4px;
  padding-left: 4px;
  padding-top: 4px;
}

.rml-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--ml-loading-dot);
  animation: rml-dot-bounce 1.4s ease-in-out infinite;
}

.rml-dot-1 { animation-delay: 0ms; }
.rml-dot-2 { animation-delay: 150ms; }
.rml-dot-3 { animation-delay: 300ms; }

@keyframes rml-dot-bounce {
  0%, 80%, 100% {
    transform: scale(1);
    opacity: 0.4;
  }
  40% {
    transform: scale(1.3);
    opacity: 1;
  }
}

.rml-loading-more {
  padding: 12px 16px;
}

/* ==================== 工具函数类 ==================== */
.mx-0_5 {
  margin-left: 2px;
  margin-right: 2px;
}

.text-green-500 { color: #22c55e; }
.text-red-500 { color: #ef4444; }
.text-blue-500 { color: #3b82f6; }
.text-emerald-500 { color: #10b981; }
.text-purple-400 { color: #c084fc; }
.text-amber-400 { color: #fbbf24; }
.text-blue-400 { color: #60a5fa; }
.text-emerald-400 { color: #34d399; }
.text-white { color: #ffffff; }
.text-emerald-400_60 { color: rgba(52, 211, 153, 0.6); }
.text-purple-400_80 { color: rgba(192, 132, 252, 0.8); }
.text-green-400_80 { color: rgba(74, 222, 128, 0.8); }
.text-red-400_80 { color: rgba(248, 113, 113, 0.8); }
</style>
