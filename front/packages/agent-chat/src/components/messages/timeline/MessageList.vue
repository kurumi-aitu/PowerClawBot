<template>
  <div :class="['msglist-container', theme === 'light' ? 'msglist-theme-light' : '']" ref="messagesContainer" @scroll="onScroll">
    <!-- Sticky Header Slot for AgentTabs -->
    <div class="msglist-sticky-header">
      <slot name="sticky-header" />
    </div>

    <div v-if="turns.length === 0 && !isLoading" class="msglist-empty">
      <!-- 默认查询卡片 -->
      <div v-if="defaultQuerys.length > 0" class="msglist-default-queries">
        <div class="msglist-default-queries__title">试试问问这些问题</div>
        <div class="msglist-default-queries__list">
          <div
            v-for="(query, index) in defaultQuerys"
            :key="index"
            class="msglist-default-query-card"
            @click="emit('select-query', query)"
          >
            <MessageSquare :size="16" class="msglist-default-query-icon" />
            <span>{{ query }}</span>
          </div>
        </div>
      </div>
      <el-empty v-else description="开始一段新的对话吧" />
    </div>

    <div class="msglist-turns">
      <!-- Turn 列表 -->
      <div v-for="(turn, tIdx) in turns" :key="tIdx" class="msglist-turn">

        <!-- ====== 用户提问（右侧） ====== -->
        <div v-if="turn.userMsg" class="msglist-user-block">
          <div class="msglist-body-row msglist-body-row--user">
            <div class="msglist-user-bubble">
              <!-- 附件 -->
              <div v-if="turn.userMsg.documents && turn.userMsg.documents.length > 0" class="msglist-user-docs">
                <div v-for="(doc, i) in turn.userMsg.documents" :key="i" class="msglist-doc-item">
                  <FileText :size="12" class="text-blue-400" />
                  <span class="msglist-doc-name">{{ getDocName(doc) }}</span>
                </div>
              </div>
              <div class="msglist-user-text">{{ turn.userMsg.content }}</div>
              <div class="msglist-user-time">{{ formatTime(turn.userMsg.timestamp) }}</div>
            </div>
            <div class="msglist-user-avatar">
              <User :size="14" />
            </div>
          </div>
        </div>

        <!-- ====== AI 消息（左侧） ====== -->
        <div v-if="turn.steps.length > 0" class="msglist-ai-block">
          <!-- 上层：头像 + 智能体名称 + 时间 -->
          <div class="msglist-header-row msglist-header-row--ai">
            <div class="msglist-header-left">
              <AgentAvatar
                :agent-name="getMainAgentName(turn)"
                size="small"
              />
              <span class="msglist-header-name">{{ getMainAgentName(turn) }}</span>
            </div>
            <span class="msglist-header-time">{{ getTurnTime(turn) }}</span>
          </div>
          <!-- 下层：时间线内容 -->
          <div class="msglist-body-row msglist-body-row--ai">
            <div class="msglist-timeline">
              <!-- 所有步骤按时间顺序穿插显示 -->
              <div v-for="(step, i) in turn.steps" :key="`step-${i}`" class="msglist-step">
                <div :class="step.type === 'content' ? 'msglist-final-dot' : 'msglist-step-dot'" />
                <div class="msglist-step-inner">
                <!-- AskAgent：智能体调度（简略） -->
                <template v-if="step.type === 'ask'">
                  <div class="msglist-step-simple">
                    <Cpu :size="12" class="msglist-icon-dim" />
                    <span class="msglist-step-mono">{{ (step.msg as any).fromAgent }}</span>
                    <ArrowRight :size="10" class="msglist-icon-dim mx-0.5" />
                    <span class="msglist-step-mono-light">唤起 {{ (step.msg as any).toAgent || step.msg.agent }}</span>
                  </div>
                </template>

                <!-- 推理过程：智能体思考（卡片样式） -->
                <template v-else-if="step.type === 'reason'">
                  <details class="msglist-tool-card msglist-tool-think">
                    <summary class="msglist-tool-summary-card">
                      <div class="msglist-tool-card-inner">
                        <div class="msglist-tool-icon-wrap msglist-tool-icon-emerald">
                          <BrainCircuit :size="12" class="text-emerald-400" />
                        </div>
                        <span class="msglist-tool-label">
                          智能体思考 <span class="text-emerald-400/60">· {{ step.msg.agent }}</span>
                        </span>
                      </div>
                      <ChevronRight :size="12" class="msglist-chevron" />
                    </summary>
                    <div class="msglist-tool-detail-body">{{ (step.msg as any).reasonContent }}</div>
                  </details>
                </template>

                <!-- 工具调用（卡片样式） -->
                <template v-else-if="step.type === 'tool' && step.tool">
                  <!-- 智能体调度 runAgent -->
                  <div v-if="step.tool.toolName === 'runAgent'" class="msglist-tool-card msglist-tool-dispatch">
                    <div class="msglist-tool-card-inner">
                      <div class="msglist-tool-icon-wrap msglist-tool-icon-purple">
                        <Cpu :size="12" class="text-purple-400" />
                      </div>
                      <span class="msglist-tool-label">
                        智能体调度: <span class="msglist-tool-highlight-purple">{{ parseToolArg(step.tool, 'agentName') || parseToolArg(step.tool, 'agent') || 'Unknown' }}</span>
                      </span>
                    </div>
                    <ToolStatusIcon :status="step.tool.status" />
                  </div>
                  <!-- 加载技能 loadSkill -->
                  <div v-else-if="step.tool.toolName === 'loadSkill'" class="msglist-tool-card msglist-tool-skill">
                    <div class="msglist-tool-card-inner">
                      <div class="msglist-tool-icon-wrap msglist-tool-icon-amber">
                        <BookOpen :size="12" class="text-amber-400" />
                      </div>
                      <span class="msglist-tool-label">
                        加载技能: <span class="msglist-tool-highlight-amber">{{ parseToolArg(step.tool, 'skillName') || parseToolArg(step.tool, 'skill') || 'Unknown' }}</span>
                      </span>
                    </div>
                    <ToolStatusIcon :status="step.tool.status" />
                  </div>
                  <!-- 通用工具调用（可折叠） -->
                  <details v-else class="msglist-tool-card msglist-tool-generic">
                    <summary class="msglist-tool-summary-card">
                      <div class="msglist-tool-card-inner">
                        <div class="msglist-tool-icon-wrap msglist-tool-icon-yellow">
                          <Wrench :size="12" class="text-yellow-400" />
                        </div>
                        <span class="msglist-tool-label">
                          工具调用: <span class="msglist-tool-highlight-yellow">{{ step.tool.toolName }}</span>
                        </span>
                      </div>
                      <div class="msglist-tool-card-right">
                        <ToolStatusIcon :status="step.tool.status" />
                        <ChevronRight :size="12" class="msglist-chevron" />
                      </div>
                    </summary>
                    <div class="msglist-tool-detail-body">
                      <div v-if="step.tool.args" class="mb-1">
                        <span class="text-purple-400/80">Args:</span> {{ step.tool.args }}
                      </div>
                      <div v-if="step.tool.status === 'success' && step.tool.result">
                        <span class="text-green-400/80">Result:</span> {{ step.tool.result }}
                      </div>
                      <div v-if="step.tool.status === 'failed' && step.tool.error" class="text-red-400/80">
                        Error: {{ step.tool.error }}
                      </div>
                    </div>
                  </details>
                </template>

                <!-- 正文内容（按时间顺序穿插） -->
                <template v-else-if="step.type === 'content'">
                  <div class="msglist-final-body">
                    <div :class="['msglist-final-text', { 'msglist-final-error': isErrorMsg(step.msg) }]">
                      <template v-if="isErrorMsg(step.msg)">
                        <div class="msglist-error-inline">
                          <AlertCircle :size="14" />
                          <span>{{ step.msg.content }}</span>
                        </div>
                      </template>
                      <template v-else>
                        <div v-html="renderMarkdown(step.msg.content || '')"></div>
                      </template>
                      <span v-if="step.msg.isStreaming" class="msglist-cursor" />
                    </div>
                  </div>
                </template>

                <!-- 其他内部步骤（ToolResult, Command 等，简略显示） -->
                <template v-else>
                  <div class="msglist-step-simple">
                    <Cpu :size="12" class="msglist-icon-dim" />
                    <span class="msglist-step-mono">{{ getStepLabel(step) }}</span>
                  </div>
                </template>
                <!-- 步骤时间 -->
                <span v-if="step.msg.timestamp" class="msglist-step-time">{{ formatTime(step.msg.timestamp) }}</span>
                </div><!-- /.msglist-step-inner -->
              </div>

              <!-- 加载中占位（最后一个 Turn 且无步骤时） -->
              <div v-if="tIdx === turns.length - 1 && isLoading && turn.steps.length === 0" class="msglist-loading-step">
                <div class="msglist-step-dot-sm" />
                <div class="msglist-loading-dots">
                  <span class="msglist-dot msglist-dot-1" />
                  <span class="msglist-dot msglist-dot-2" />
                  <span class="msglist-dot msglist-dot-3" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 全局加载占位（无任何 Turn 时） -->
      <div v-if="isLoading && turns.length === 0" class="msglist-ai-block">
        <div class="msglist-header-row msglist-header-row--ai">
          <div class="msglist-header-left">
            <div class="msglist-ai-avatar-icon">
              <Loader2 :size="14" class="text-white animate-spin" />
            </div>
            <span class="msglist-header-name">AI</span>
          </div>
        </div>
        <div class="msglist-body-row msglist-body-row--ai">
          <div class="msglist-loading-dots">
            <span class="msglist-dot msglist-dot-1" />
            <span class="msglist-dot msglist-dot-2" />
            <span class="msglist-dot msglist-dot-3" />
          </div>
        </div>
      </div>
    </div>

    <!-- 加载更多指示器 -->
    <div v-if="isLoadingMore" class="msglist-loading-more">
      <el-skeleton :rows="1" animated />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, h, defineComponent, type PropType } from 'vue';
import MarkdownIt from 'markdown-it';
import {
  User, BrainCircuit, Check, ChevronRight,
  Cpu, FileText, Loader2, Wrench, XCircle,
  BookOpen, ArrowRight, AlertCircle, MessageSquare
} from '@lucide/vue';
import { useChatStore } from '../../../stores/chat.js';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import type { HistoryMessage } from '@xyxandwxx/api-gateway';
import type { AgentGroup } from '@xyxandwxx/api-gateway';
import AgentAvatar from '../../avatars/AgentAvatar.vue';

// ==================== 类型定义 ====================

/** 工具调用信息 */
interface ToolCall {
  toolName: string;
  args: string;
  status: 'pending' | 'success' | 'failed';
  result?: string;
  error?: string;
  timestamp?: number;
}

/** 内部步骤 */
interface InternalStep {
  type: 'ask' | 'reason' | 'tool' | 'step' | 'content';
  msg: HistoryMessage;
  tool?: ToolCall;
}

/** 对话回合 */
interface Turn {
  userMsg: HistoryMessage | null;
  steps: InternalStep[];
}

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
      return h(Loader2, { size: 12, class: 'text-blue-500 animate-spin' });
    };
  }
});

// ==================== Markdown 渲染 ====================

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true
});

// ==================== Props / Emits ====================

interface Props {
  messages: Record<string, HistoryMessage[]>;
  currentAgent: string;
  isGroupChat: boolean;
  showToolCallLog: boolean;
  isLoading: boolean;
  entryAgent?: string;
  groups?: AgentGroup[];
  /** 主题：dark（默认）/ light */
  theme?: 'dark' | 'light';
  /** 默认查询列表（消息为空时显示） */
  defaultQuerys?: string[];
}

const props = withDefaults(defineProps<Props>(), {
  theme: 'dark',
  defaultQuerys: () => []
});

const emit = defineEmits<{
  'select-query': [query: string];
}>();

const chatStore = useChatStore();
const messagesContainer = ref<HTMLElement | null>(null);

// ==================== 分页加载 ====================

const canLoadMore = computed(() => {
  if (props.isGroupChat) {
    return chatStore.hasMoreMessages['__global__'] !== false;
  } else {
    const actualAgent = getActualAgentName(props.currentAgent);
    return chatStore.hasMoreMessages[actualAgent] !== false;
  }
});

const onScroll = () => {
  if (!messagesContainer.value) return;
  const { scrollTop } = messagesContainer.value;
  if (scrollTop < 50 && canLoadMore.value && !chatStore.isLoadingMore) {
    handleLoadMore();
  }
};

const handleLoadMore = async () => {
  const scrollHeightBefore = messagesContainer.value?.scrollHeight || 0;
  const scrollTopBefore = messagesContainer.value?.scrollTop || 0;

  const success = await chatStore.loadMoreMessages(
    props.isGroupChat ? undefined : getActualAgentName(props.currentAgent)
  );

  if (success) {
    nextTick(() => {
      if (messagesContainer.value) {
        const scrollHeightAfter = messagesContainer.value.scrollHeight;
        const heightDiff = scrollHeightAfter - scrollHeightBefore;
        messagesContainer.value.scrollTop = scrollTopBefore + heightDiff;
      }
    });
  }
};

const isLoadingMore = computed(() => chatStore.isLoadingMore);

// ==================== 消息过滤与排序 ====================

const getActualAgentName = (agentName: string): string => {
  if (agentName === 'entry-agent' && props.entryAgent) {
    return props.entryAgent;
  }
  return agentName;
};

/** 获取排序后的消息列表（复用原有过滤逻辑） */
const sortedMessages = computed(() => {
  const allowedRoles = new Set([
    MessageRole.Assistant, MessageRole.User, MessageRole.AskAgent,
    MessageRole.AskUser, MessageRole.UserAnswer, MessageRole.ToolResult,
    MessageRole.Command, MessageRole.Option, MessageRole.Error
  ]);

  if (props.isGroupChat) {
    const allMsgs: HistoryMessage[] = [];
    for (const agentName in props.messages) {
      allMsgs.push(...props.messages[agentName].filter(msg =>
        allowedRoles.has(msg.role) && msg.content !== undefined
      ));
    }
    const seenIds = new Set<string>();
    const uniqueMsgs = allMsgs.filter(msg => {
      if (seenIds.has(msg.id)) return false;
      seenIds.add(msg.id);
      return true;
    });
    uniqueMsgs.sort((a, b) => a.timestamp - b.timestamp);
    return uniqueMsgs;
  }

  const group = props.groups?.find(g => g.name === props.currentAgent);
  if (group) {
    const keys = [props.currentAgent, ...group.members];
    const allMsgs: HistoryMessage[] = [];
    for (const key of keys) {
      const agentMessages = props.messages[key] || [];
      allMsgs.push(...agentMessages.filter(msg =>
        allowedRoles.has(msg.role) && msg.content !== undefined
      ));
    }
    const seenIds = new Set<string>();
    const uniqueMsgs = allMsgs.filter(msg => {
      if (seenIds.has(msg.id)) return false;
      seenIds.add(msg.id);
      return true;
    });
    uniqueMsgs.sort((a, b) => a.timestamp - b.timestamp);
    return uniqueMsgs;
  }

  const actualAgent = getActualAgentName(props.currentAgent);
  const agentMessages = props.messages[actualAgent] || [];
  return [...agentMessages]
    .filter(msg => allowedRoles.has(msg.role) && msg.content !== undefined)
    .sort((a, b) => a.timestamp - b.timestamp);
});

// ==================== Turn 构建 ====================

/** 是否为用户消息（标记新 Turn 开始） */
const isUserLike = (msg: HistoryMessage): boolean => {
  return msg.role === MessageRole.User || msg.role === MessageRole.AskUser;
};

/** 将扁平消息列表聚合为对话回合（所有步骤按时间顺序排列） */
const turns = computed(() => {
  const result: Turn[] = [];
  let current: Turn | null = null;

  for (const msg of sortedMessages.value) {
    if (isUserLike(msg)) {
      if (current) result.push(current);
      current = { userMsg: msg, steps: [] };
    } else {
      if (!current) current = { userMsg: null, steps: [] };

      if (msg.role === MessageRole.AskAgent) {
        current.steps.push({ type: 'ask', msg });
      } else if (msg.role === MessageRole.Assistant) {
        if ((msg as any).reasonContent) {
          current.steps.push({ type: 'reason', msg });
        }
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          for (const tool of msg.toolCalls) {
            current.steps.push({ type: 'tool', msg, tool });
          }
        }
        if (msg.content || msg.isStreaming) {
          current.steps.push({ type: 'content', msg });
        }
      } else if (msg.role === MessageRole.Error) {
        current.steps.push({ type: 'content', msg });
      } else {
        // ToolResult, Command, Option 等作为内部步骤
        current.steps.push({ type: 'step', msg });
      }
    }
  }
  if (current) result.push(current);
  return result;
});

// ==================== 辅助方法 ====================

/** 获取 Turn 的主智能体名称 */
const getMainAgentName = (turn: Turn): string => {
  // 优先从 content 步骤取
  const contentStep = turn.steps.find(s => s.type === 'content');
  if (contentStep) return contentStep.msg.agent || 'AI';
  // 其次从非 ask 步骤取
  const stepAgent = turn.steps.find(s => s.msg.agent && s.type !== 'ask');
  return stepAgent?.msg.agent || 'AI';
};

/** 获取步骤标签文本 */
const getStepLabel = (step: InternalStep): string => {
  if (step.type === 'ask') {
    return `${(step.msg as any).fromAgent} → ${(step.msg as any).toAgent || step.msg.agent}`;
  }
  if (step.type === 'reason') {
    return `${step.msg.agent} 正在思考分析...`;
  }
  if (step.type === 'tool' && step.tool) {
    return `执行 ${step.tool.toolName}`;
  }
  if (step.msg.role === MessageRole.ToolResult) {
    return '工具返回结果';
  }
  if (step.msg.role === MessageRole.Command) {
    return '执行命令';
  }
  if (step.msg.role === MessageRole.Option) {
    return '选项';
  }
  return step.msg.agent || '处理中...';
};

/** 判断是否为错误消息 */
const isErrorMsg = (msg: HistoryMessage): boolean => {
  return msg.role === MessageRole.Error;
};

/** 格式化时间 */
const formatTime = (timestamp: number | string): string => {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** 渲染 Markdown */
const renderMarkdown = (content: string): string => {
  if (!content) return '';
  return md.render(content);
};

/** 解析工具参数 */
const parseToolArg = (tool: ToolCall, key: string): string => {
  try {
    const parsed = JSON.parse(tool.args);
    return parsed[key] || '';
  } catch {
    return '';
  }
};

/** 获取 Turn 的时间戳（取最后一步的时间） */
const getTurnTime = (turn: Turn): string => {
  if (turn.steps.length > 0) {
    return formatTime(turn.steps[turn.steps.length - 1].msg.timestamp);
  }
  return '';
};

/** 获取文档名称 */
const getDocName = (doc: any): string => {
  if (typeof doc === 'string') {
    return doc.split('/').pop() || doc.split('\\').pop() || doc;
  }
  return doc.fileName || '';
};

// ==================== 滚动控制 ====================

watch(sortedMessages, () => {
  scrollToBottom();
}, { deep: true });

watch(() => props.currentAgent, () => {
  scrollToBottom();
});

const scrollToBottom = () => {
  nextTick(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
    }
  });
};

defineExpose({
  scrollToBottom
});
</script>

<style scoped>
/* ==================== CSS 变量（暗色主题 - 默认） ==================== */
.msglist-container {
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
  --ml-dot-bg: rgba(59, 130, 246, 0.5);
  --ml-dot-shadow: #0E1117;
  --ml-loading-dot: #656d76;
  --ml-step-text: #656d76;
  --ml-step-text-light: #8b949e;
  --ml-tool-label: rgba(201, 209, 217, 0.8);
  --ml-tool-detail-bg: rgba(13, 17, 23, 0.3);
  --ml-tool-detail-text: #656d76;
  --ml-cursor: #8b949e;
  --ml-action-color: #656d76;
  --ml-action-hover: #c9d1d9;
  --ml-code-inline-bg: rgba(110, 118, 129, 0.2);
  --ml-scroll-shadow: rgba(0, 0, 0, 0.2);
}

/* ==================== 亮色主题 ==================== */
.msglist-container.msglist-theme-light {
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
  --ml-dot-bg: rgba(59, 130, 246, 0.6);
  --ml-dot-shadow: #ffffff;
  --ml-loading-dot: #9ca3af;
  --ml-step-text: #9ca3af;
  --ml-step-text-light: #6b7280;
  --ml-tool-label: rgba(31, 41, 55, 0.85);
  --ml-tool-detail-bg: #f9fafb;
  --ml-tool-detail-text: #6b7280;
  --ml-cursor: #6b7280;
  --ml-action-color: #9ca3af;
  --ml-action-hover: #374151;
  --ml-code-inline-bg: rgba(0, 0, 0, 0.06);
  --ml-scroll-shadow: rgba(0, 0, 0, 0.08);
}

/* ==================== 容器 ==================== */
.msglist-container {
  height: 100%;
  overflow-y: auto;
  padding: 0;
  background-color: var(--ml-bg);
}

.msglist-sticky-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background-color: var(--ml-bg);
  padding: 12px 20px;
}

.msglist-empty {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ==================== 默认查询 ==================== */
.msglist-default-queries {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  padding: 20px;
}

.msglist-default-queries__title {
  font-size: 16px;
  font-weight: 500;
  color: var(--ml-text-secondary);
}

.msglist-default-queries__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 400px;
}

.msglist-default-query-card {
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

.msglist-default-query-card:hover {
  background-color: var(--ml-user-bg);
  border-color: var(--ml-user-border);
}

.msglist-default-query-icon {
  flex-shrink: 0;
  color: var(--ml-text-secondary);
}

.msglist-turns {
  padding: 16px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 32px;
}

/* ==================== Turn ==================== */
.msglist-turn {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* ==================== Header 行（名称 + 时间） ==================== */
.msglist-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  padding: 0 4px;
}

.msglist-header-row--user {
  padding-left: 80px;
}

.msglist-header-row--ai {
  padding-right: 80px;
}

.msglist-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.msglist-header-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ml-text);
}

.msglist-header-time {
  font-size: 11px;
  color: var(--ml-text-time);
}

/* ==================== Body 行（消息内容） ==================== */
.msglist-body-row--user {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 12px;
  padding-left: 80px;
}

.msglist-body-row--ai {
  padding-right: 80px;
}

/* ==================== 用户消息块（右侧） ==================== */
.msglist-user-block {
  margin-bottom: 4px;
}

.msglist-user-avatar {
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

.msglist-user-bubble {
  background-color: var(--ml-user-bg);
  border: 1px solid var(--ml-user-border);
  border-radius: 12px;
  border-top-right-radius: 4px;
  padding: 28px 14px 14px 14px;
  box-shadow: 0 1px 2px var(--ml-scroll-shadow);
  position: relative;
  min-width: 150px;
}

.msglist-user-docs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.msglist-doc-item {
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

.msglist-doc-item:hover {
  border-color: var(--ml-text-secondary);
}

.msglist-doc-name {
  color: var(--ml-text);
  font-weight: 500;
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.msglist-user-text {
  font-size: 13px;
  color: var(--ml-text);
  line-height: 1.6;
  white-space: pre-wrap;
}

.msglist-user-time {
  position: absolute;
  right: 12px;
  top: 8px;
  font-size: 10px;
  color: var(--ml-user-time);
  font-family: 'SF Mono', 'Fira Code', monospace;
}

/* ==================== AI 消息块（左侧） ==================== */
.msglist-ai-block {
  margin-bottom: 4px;
}

.msglist-ai-avatar-icon {
  width: 28px;
  height: 28px;
  border-radius: 4px;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ==================== 时间线 ==================== */
.msglist-timeline {
  position: relative;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 竖线 */
.msglist-timeline::before {
  content: '';
  position: absolute;
  top: 8px;
  bottom: 8px;
  left: 4px;
  width: 1px;
  background-color: var(--ml-border);
}

/* ==================== 步骤节点 ==================== */
.msglist-step {
  position: relative;
  margin-top: 4px;
  display: flex;
  align-items: flex-start;
}

.msglist-step-inner {
  flex: 1;
  min-width: 0;
}

.msglist-step-time {
  flex-shrink: 0;
  font-size: 10px;
  color: var(--ml-text-time);
  font-family: 'SF Mono', 'Fira Code', monospace;
  padding-left: 12px;
  white-space: nowrap;
  margin-top: 2px;
}

/* 大圆点（主智能体步骤） */
.msglist-step-dot {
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
.msglist-step-dot-sm {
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
.msglist-step-simple {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--ml-step-text);
  padding: 2px 0 2px 4px;
}

.msglist-step-mono {
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: var(--ml-step-text);
}

.msglist-step-mono-light {
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: var(--ml-step-text-light);
}

.msglist-icon-dim {
  opacity: 0.6;
}

/* ==================== 工具调用卡片（通用） ==================== */
.msglist-tool-card {
  border-radius: 8px;
  width: 100%;
  max-width: 95%;
  box-shadow: 0 1px 2px var(--ml-scroll-shadow);
}

/* 非折叠卡片（div） */
div.msglist-tool-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
}

/* 折叠卡片（details） */
details.msglist-tool-card {
  overflow: hidden;
}

.msglist-tool-summary-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  cursor: pointer;
  list-style: none;
  transition: background-color 0.15s;
}

.msglist-tool-summary-card::-webkit-details-marker {
  display: none;
}

.msglist-tool-summary-card:hover {
  background-color: var(--ml-card-hover);
}

.msglist-tool-card-inner {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  min-width: 0;
}

.msglist-tool-card-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.msglist-tool-icon-wrap {
  padding: 4px;
  border-radius: 4px;
  flex-shrink: 0;
}

.msglist-tool-label {
  color: var(--ml-tool-label);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.msglist-chevron {
  opacity: 0.5;
  transition: transform 0.2s;
}

details.msglist-tool-card[open] .msglist-chevron {
  transform: rotate(90deg);
}

.msglist-tool-detail-body {
  padding: 4px 12px 12px;
  border-top: 1px solid var(--ml-border);
  font-size: 11px;
  color: var(--ml-tool-detail-text);
  line-height: 1.6;
  white-space: pre-wrap;
  font-family: 'SF Mono', 'Fira Code', monospace;
  background-color: var(--ml-tool-detail-bg);
}

/* 图标背景色（主题无关，保持统一） */
.msglist-tool-icon-purple { background-color: rgba(168, 85, 247, 0.2); }
.msglist-tool-icon-amber { background-color: rgba(245, 158, 11, 0.2); }
.msglist-tool-icon-yellow { background-color: rgba(234, 179, 8, 0.2); }
.msglist-tool-icon-emerald { background-color: rgba(16, 185, 129, 0.2); }

/* 高亮文字（主题无关） */
.msglist-tool-highlight-purple { font-weight: 600; color: #c4b5fd; }
.msglist-tool-highlight-amber { font-weight: 600; color: #fcd34d; }
.msglist-tool-highlight-yellow { font-weight: 600; color: #fde047; }

/* 亮色主题下调整高亮文字对比度 */
.msglist-theme-light .msglist-tool-highlight-purple { color: #7c3aed; }
.msglist-theme-light .msglist-tool-highlight-amber { color: #d97706; }
.msglist-theme-light .msglist-tool-highlight-yellow { color: #ca8a04; }

/* 卡片变体边框（主题无关） */
.msglist-tool-think {
  background-color: rgba(16, 185, 129, 0.05);
  border: 1px solid rgba(16, 185, 129, 0.25);
}

.msglist-tool-dispatch {
  background-color: rgba(168, 85, 247, 0.08);
  border: 1px solid rgba(168, 85, 247, 0.25);
}

.msglist-tool-skill {
  background-color: rgba(245, 158, 11, 0.05);
  border: 1px solid rgba(245, 158, 11, 0.25);
}

.msglist-tool-generic {
  background-color: rgba(234, 179, 8, 0.05);
  border: 1px solid rgba(234, 179, 8, 0.25);
}

/* 亮色主题下卡片背景加深 */
.msglist-theme-light .msglist-tool-think { background-color: rgba(16, 185, 129, 0.08); }
.msglist-theme-light .msglist-tool-dispatch { background-color: rgba(168, 85, 247, 0.1); }
.msglist-theme-light .msglist-tool-skill { background-color: rgba(245, 158, 11, 0.08); }
.msglist-theme-light .msglist-tool-generic { background-color: rgba(234, 179, 8, 0.08); }

/* 颜色工具类 */
.text-emerald-400\/60 { color: rgba(52, 211, 153, 0.6); }
.text-emerald-400\/80 { color: rgba(52, 211, 153, 0.8); }
.text-purple-400\/80 { color: rgba(192, 132, 252, 0.8); }
.text-green-400\/80 { color: rgba(74, 222, 128, 0.8); }
.text-red-400\/80 { color: rgba(248, 113, 113, 0.8); }

/* ==================== 最终回复 ==================== */
.msglist-final {
  position: relative;
  margin-top: 8px;
}

.msglist-final-dot {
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

.msglist-final-body {
  padding-left: 6px;
  padding-bottom: 8px;
}

.msglist-final-text {
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  color: var(--ml-text);
}

/* Markdown 渲染样式 */
.msglist-final-text :deep(p) {
  margin: 0 0 8px 0;
}

.msglist-final-text :deep(p:last-child) {
  margin-bottom: 0;
}

.msglist-final-text :deep(code) {
  background-color: var(--ml-code-inline-bg);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'SF Mono', 'Fira Code', monospace;
  font-size: 0.9em;
}

.msglist-final-text :deep(pre) {
  background-color: var(--ml-code-bg);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 8px 0;
  border: 1px solid var(--ml-border);
}

.msglist-final-text :deep(pre code) {
  background: none;
  padding: 0;
}

.msglist-final-error {
  color: #f87171;
}

/* 错误消息内联展示 */
.msglist-error-inline {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  background-color: var(--ml-error-bg);
  border: 1px solid var(--ml-error-border);
  border-radius: 8px;
  padding: 10px 14px;
  color: var(--ml-error-text);
}

.msglist-error-inline svg {
  flex-shrink: 0;
  margin-top: 2px;
}

/* 流式光标 */
.msglist-cursor {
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

/* 操作栏（hover 显示） */
.msglist-final-actions {
  display: flex;
  align-items: center;
  gap: 16px;
  padding-top: 12px;
  opacity: 0;
  transition: opacity 0.15s;
}

.msglist-ai-block:hover .msglist-final-actions {
  opacity: 1;
}

/* ==================== 加载动画 ==================== */
.msglist-loading-step {
  position: relative;
  margin-top: 4px;
}

.msglist-loading-dots {
  display: flex;
  gap: 4px;
  padding-left: 4px;
  padding-top: 4px;
}

.msglist-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--ml-loading-dot);
  animation: dot-bounce 1.4s ease-in-out infinite;
}

.msglist-dot-1 { animation-delay: 0ms; }
.msglist-dot-2 { animation-delay: 150ms; }
.msglist-dot-3 { animation-delay: 300ms; }

@keyframes dot-bounce {
  0%, 80%, 100% {
    transform: scale(1);
    opacity: 0.4;
  }
  40% {
    transform: scale(1.3);
    opacity: 1;
  }
}

.msglist-loading-more {
  padding: 12px 16px;
}

/* ==================== 工具函数类 ==================== */
.mx-0\.5 {
  margin-left: 2px;
  margin-right: 2px;
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.max-w-\[220px\] {
  max-width: 220px;
}

.text-green-500 { color: #22c55e; }
.text-red-500 { color: #ef4444; }
.text-blue-500 { color: #3b82f6; }
.text-emerald-500 { color: #10b981; }
.text-yellow-500 { color: #eab308; }
.text-purple-400 { color: #c084fc; }
.text-amber-400 { color: #fbbf24; }
.text-blue-400 { color: #60a5fa; }
.text-emerald-400 { color: #34d399; }
.text-white { color: #ffffff; }
.bg-blue-500\/50 { background-color: rgba(59, 130, 246, 0.5); }
</style>
