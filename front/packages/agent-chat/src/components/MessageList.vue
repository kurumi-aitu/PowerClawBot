<template>
  <div class="msglist-container" ref="messagesContainer" @scroll="onScroll">
    <!-- Sticky Header Slot for AgentTabs -->
    <div class="msglist-sticky-header">
      <slot name="sticky-header" />
    </div>

    <div v-if="turns.length === 0 && !isLoading" class="msglist-empty">
      <el-empty :description="t('chat.empty_message')" />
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
        <div v-if="turn.internalSteps.length > 0 || turn.finalContent.length > 0" class="msglist-ai-block">
          <!-- 上层：头像 + 智能体名称 + 时间 -->
          <div class="msglist-header-row msglist-header-row--ai">
            <div class="msglist-header-left">
              <AgentAvatar
                :agent-name="getMainAgentName(turn)"
                :avatar-src="getAgentAvatarSrc(getMainAgentName(turn))"
                size="small"
              />
              <span class="msglist-header-name">{{ getMainAgentName(turn) }}</span>
            </div>
            <span class="msglist-header-time">{{ getTurnTime(turn) }}</span>
          </div>
          <!-- 下层：时间线内容 -->
          <div class="msglist-body-row msglist-body-row--ai">
            <div class="msglist-timeline">
              <!-- 内部步骤 -->
              <div v-for="(step, i) in turn.internalSteps" :key="`step-${i}`" class="msglist-step">
                <!-- 简化节点（AskAgent / 非主智能体步骤） -->
                <template v-if="step.type === 'ask' || !isMainAgentStep(step, turn)">
                  <div class="msglist-step-dot-sm" />
                  <div class="msglist-step-simple">
                    <!-- AskAgent -->
                    <template v-if="step.type === 'ask'">
                      <Bot :size="12" class="msglist-icon-dim" />
                      <span class="msglist-step-mono">{{ (step.msg as any).fromAgent }}</span>
                      <ArrowRight :size="10" class="msglist-icon-dim mx-0.5" />
                      <span class="msglist-step-mono-light">唤起 {{ (step.msg as any).toAgent || step.msg.agent }}</span>
                    </template>
                    <!-- 非主智能体工具调用 -->
                    <template v-else-if="step.type === 'tool' && step.tool">
                      <div class="msglist-sub-tool">
                        <Wrench :size="12" class="msglist-icon-dim" />
                        <span class="msglist-step-mono truncate max-w-[220px]">
                          执行 {{ step.tool.toolName }}
                        </span>
                        <Check v-if="step.tool.status === 'success'" :size="10" class="text-green-500" />
                        <XCircle v-else-if="step.tool.status === 'failed'" :size="10" class="text-red-500" />
                        <Loader2 v-else :size="10" class="text-blue-500 animate-spin" />
                      </div>
                    </template>
                    <!-- 非主智能体推理 -->
                    <template v-else-if="step.type === 'reason'">
                      <BrainCircuit :size="12" class="msglist-icon-dim" />
                      <span class="msglist-step-mono">{{ step.msg.agent }} 正在思考分析...</span>
                    </template>
                    <!-- 其他内部步骤（ToolResult, AskUser 等） -->
                    <template v-else>
                      <Cpu :size="12" class="msglist-icon-dim" />
                      <span class="msglist-step-mono">{{ getStepLabel(step) }}</span>
                    </template>
                  </div>
                </template>

                <!-- 主智能体步骤 -->
                <template v-else>
                  <div class="msglist-step-dot" />
                  <div class="msglist-step-main">
                    <!-- 推理过程 -->
                    <template v-if="step.type === 'reason'">
                      <details class="msglist-details">
                        <summary class="msglist-summary">
                          <BrainCircuit :size="12" class="mr-2 text-emerald-500" />
                          <span class="flex-1">主智能体的思考过程</span>
                          <ChevronRight :size="12" class="ml-2 msglist-chevron" />
                        </summary>
                        <div class="msglist-details-body">{{ (step.msg as any).reasonContent }}</div>
                      </details>
                    </template>
                    <!-- 工具调用 -->
                    <template v-else-if="step.type === 'tool' && step.tool">
                      <!-- runAgent 工具 -->
                      <div v-if="step.tool.toolName === 'runAgent'" class="msglist-tool-card msglist-tool-agent">
                        <div class="msglist-tool-card-inner">
                          <div class="msglist-tool-icon-wrap msglist-tool-icon-purple">
                            <Cpu :size="12" class="text-purple-400" />
                          </div>
                          <span class="msglist-tool-label">
                            调用子智能体: <span class="msglist-tool-highlight-purple">{{ parseToolArg(step.tool, 'agentName') || parseToolArg(step.tool, 'agent') || 'Unknown' }}</span>
                          </span>
                        </div>
                        <ToolStatusIcon :status="step.tool.status" />
                      </div>
                      <!-- loadSkill 工具 -->
                      <div v-else-if="step.tool.toolName === 'loadSkill'" class="msglist-tool-card msglist-tool-skill">
                        <div class="msglist-tool-card-inner">
                          <div class="msglist-tool-icon-wrap msglist-tool-icon-amber">
                            <BookOpen :size="12" class="text-amber-400" />
                          </div>
                          <span class="msglist-tool-label">
                            加载核心技能: <span class="msglist-tool-highlight-amber">{{ parseToolArg(step.tool, 'skillName') || parseToolArg(step.tool, 'skill') || 'Unknown' }}</span>
                          </span>
                        </div>
                        <ToolStatusIcon :status="step.tool.status" />
                      </div>
                      <!-- readFile 工具 -->
                      <div v-else-if="step.tool.toolName === 'readFile'" class="msglist-tool-card msglist-tool-read">
                        <div class="msglist-tool-card-inner">
                          <div class="msglist-tool-icon-wrap msglist-tool-icon-blue">
                            <FileText :size="12" class="text-blue-400" />
                          </div>
                          <span class="msglist-tool-label">
                            读取文件: <span class="msglist-tool-filepath">{{ parseToolArg(step.tool, 'filepath') || parseToolArg(step.tool, 'file') || 'Unknown' }}</span>
                          </span>
                        </div>
                        <ToolStatusIcon :status="step.tool.status" />
                      </div>
                      <!-- writeFile 工具 -->
                      <div v-else-if="step.tool.toolName === 'writeFile'" class="msglist-tool-card msglist-tool-write">
                        <div class="msglist-tool-card-inner">
                          <div class="msglist-tool-icon-wrap msglist-tool-icon-emerald">
                            <FileEdit :size="12" class="text-emerald-400" />
                          </div>
                          <span class="msglist-tool-label">
                            写入文件: <span class="msglist-tool-filepath-emerald">{{ parseToolArg(step.tool, 'filepath') || parseToolArg(step.tool, 'file') || 'Unknown' }}</span>
                          </span>
                        </div>
                        <ToolStatusIcon :status="step.tool.status" />
                      </div>
                      <!-- 其他工具（通用折叠卡片） -->
                      <details v-else class="msglist-details">
                        <summary class="msglist-summary">
                          <Wrench :size="12" class="mr-2 text-yellow-500" />
                          <span class="font-mono truncate flex-1">工具执行: {{ step.tool.toolName }}</span>
                          <ToolStatusIcon :status="step.tool.status" />
                          <ChevronRight :size="12" class="ml-2 msglist-chevron" />
                        </summary>
                        <div class="msglist-details-body">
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
                    <!-- 其他主智能体内部步骤 -->
                    <template v-else>
                      <div class="msglist-step-simple">
                        <Cpu :size="12" class="msglist-icon-dim" />
                        <span class="msglist-step-mono">{{ getStepLabel(step) }}</span>
                      </div>
                    </template>
                  </div>
                </template>
              </div>

              <!-- 最终回复 -->
              <div v-for="(item, i) in turn.finalContent" :key="`final-${i}`" class="msglist-final">
                <div class="msglist-final-dot" />
                <div class="msglist-final-body">
                  <div :class="['msglist-final-text', { 'msglist-final-error': isErrorMsg(item.msg) }]">
                    <!-- 错误消息图标 -->
                    <template v-if="isErrorMsg(item.msg)">
                      <div class="msglist-error-inline">
                        <AlertCircle :size="14" />
                        <span>{{ item.msg.content }}</span>
                      </div>
                    </template>
                    <template v-else>
                      <div v-html="renderMarkdown(item.msg.content || '')"></div>
                    </template>
                    <!-- 流式输出光标 -->
                    <span v-if="item.msg.isStreaming" class="msglist-cursor" />
                  </div>

                  <!-- AI 消息底部操作栏 -->
                  <div v-if="!isErrorMsg(item.msg)" class="msglist-final-actions">
                    <span class="msglist-final-time">{{ formatTime(item.msg.timestamp) }}</span>
                    <button class="msglist-copy-btn" @click="handleCopy(item.msg.content || '')">
                      <Copy :size="10" class="mr-1" />
                      <span>{{ copiedId === item.msg.id ? '已复制' : '复制' }}</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- 加载中占位（最后一个 Turn 且无内容时） -->
              <div v-if="tIdx === turns.length - 1 && isLoading && turn.finalContent.length === 0 && turn.internalSteps.length === 0" class="msglist-loading-step">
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
import { useI18n } from 'vue-i18n';
import MarkdownIt from 'markdown-it';
import {
  User, Bot, BrainCircuit, Check, ChevronRight, Copy,
  Cpu, FileEdit, FileText, Loader2, Wrench, XCircle,
  BookOpen, ArrowRight, AlertCircle
} from '@lucide/vue';
import { useChatStore } from '../stores/chat.js';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import type { HistoryMessage } from '@xyxandwxx/api-gateway';
import type { AgentGroup } from '@xyxandwxx/api-gateway';
import AgentAvatar from './AgentAvatar.vue';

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
  type: 'ask' | 'reason' | 'tool' | 'step';
  msg: HistoryMessage;
  tool?: ToolCall;
}

/** 对话回合 */
interface Turn {
  userMsg: HistoryMessage | null;
  internalSteps: InternalStep[];
  finalContent: Array<{ type: 'content'; msg: HistoryMessage }>;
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
}

const props = defineProps<Props>();

const { t } = useI18n();
const chatStore = useChatStore();
const messagesContainer = ref<HTMLElement | null>(null);
const copiedId = ref<string | null>(null);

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

/** 将扁平消息列表聚合为对话回合 */
const turns = computed(() => {
  const result: Turn[] = [];
  let current: Turn | null = null;

  for (const msg of sortedMessages.value) {
    if (isUserLike(msg)) {
      if (current) result.push(current);
      current = { userMsg: msg, internalSteps: [], finalContent: [] };
    } else {
      if (!current) current = { userMsg: null, internalSteps: [], finalContent: [] };

      if (msg.role === MessageRole.AskAgent) {
        current.internalSteps.push({ type: 'ask', msg });
      } else if (msg.role === MessageRole.Assistant) {
        if ((msg as any).reasonContent) {
          current.internalSteps.push({ type: 'reason', msg });
        }
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          for (const tool of msg.toolCalls) {
            current.internalSteps.push({ type: 'tool', msg, tool });
          }
        }
        if (msg.content || msg.isStreaming) {
          current.finalContent.push({ type: 'content', msg });
        }
      } else if (msg.role === MessageRole.Error) {
        current.finalContent.push({ type: 'content', msg });
      } else {
        // ToolResult, Command, Option 等作为内部步骤
        current.internalSteps.push({ type: 'step', msg });
      }
    }
  }
  if (current) result.push(current);
  return result;
});

// ==================== 辅助方法 ====================

/** 获取 Turn 的主智能体名称 */
const getMainAgentName = (turn: Turn): string => {
  if (turn.finalContent.length > 0) {
    return turn.finalContent[0].msg.agent || 'AI';
  }
  const stepAgent = turn.internalSteps.find(s => s.msg.agent && s.type !== 'ask');
  return stepAgent?.msg.agent || 'AI';
};

/** 判断步骤是否属于主智能体 */
const isMainAgentStep = (step: InternalStep, turn: Turn): boolean => {
  const mainAgent = getMainAgentName(turn);
  return step.msg.agent === mainAgent;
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
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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

/** 获取 Turn 的时间戳（取最后一条消息的时间） */
const getTurnTime = (turn: Turn): string => {
  // 优先取最终回复的时间
  if (turn.finalContent.length > 0) {
    return formatTime(turn.finalContent[turn.finalContent.length - 1].msg.timestamp);
  }
  // 其次取最后一步的时间
  if (turn.internalSteps.length > 0) {
    return formatTime(turn.internalSteps[turn.internalSteps.length - 1].msg.timestamp);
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

/** 获取 agent 头像 URL */
const getAgentAvatarSrc = (agentName: string): string => {
  const agent = chatStore.agents.find(a => a.name === agentName);
  return agent?.avatar?.trim() || '';
};

/** 复制文本到剪贴板 */
const handleCopy = async (content: string) => {
  try {
    await navigator.clipboard.writeText(content);
    const item = turns.value.flatMap(t => t.finalContent).find(c => c.msg.content === content);
    if (item) {
      copiedId.value = item.msg.id;
      setTimeout(() => { copiedId.value = null; }, 2000);
    }
  } catch (err) {
    console.error('复制失败:', err);
  }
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
/* ==================== 容器 ==================== */
.msglist-container {
  height: 100%;
  overflow-y: auto;
  padding: 0;
  background-color: #0E1117;
}

.msglist-sticky-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background-color: #0E1117;
  padding: 12px 20px;
}

.msglist-empty {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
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
  color: #c9d1d9;
}

.msglist-header-time {
  font-size: 11px;
  color: #484f58;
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
  background-color: #2D333B;
  border: 1px solid #444c56;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #adbac7;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}

.msglist-user-bubble {
  background-color: rgba(37, 99, 235, 0.15);
  border: 1px solid rgba(37, 99, 235, 0.3);
  border-radius: 12px;
  border-top-right-radius: 4px;
  padding: 14px;
  padding-top: 28px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  position: relative;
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
  background-color: #0d1117;
  border: 1px solid #444c56;
  border-radius: 6px;
  padding: 6px 10px;
  font-size: 12px;
  cursor: pointer;
  transition: border-color 0.15s;
}

.msglist-doc-item:hover {
  border-color: #768390;
}

.msglist-doc-name {
  color: #adbac7;
  font-weight: 500;
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.msglist-user-text {
  font-size: 13px;
  color: #c9d1d9;
  line-height: 1.6;
  white-space: pre-wrap;
}

.msglist-user-time {
  position: absolute;
  right: 12px;
  top: 8px;
  font-size: 10px;
  color: rgba(255, 255, 255, 0.35);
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
  background-color: #444c56;
}

/* ==================== 步骤节点 ==================== */
.msglist-step {
  position: relative;
  margin-top: 4px;
}

/* 大圆点（主智能体步骤） */
.msglist-step-dot {
  position: absolute;
  left: -20px;
  top: 6px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: rgba(59, 130, 246, 0.5);
  box-shadow: 0 0 0 4px #0E1117;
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
  background-color: #656d76;
  box-shadow: 0 0 0 4px #0E1117;
  z-index: 5;
}

/* ==================== 简化步骤 ==================== */
.msglist-step-simple {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: #656d76;
  padding: 2px 0 2px 4px;
}

.msglist-step-mono {
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: #656d76;
}

.msglist-step-mono-light {
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: #8b949e;
}

.msglist-icon-dim {
  opacity: 0.6;
}

/* 子智能体工具调用（简化） */
.msglist-sub-tool {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* ==================== 主智能体步骤 ==================== */
.msglist-step-main {
  font-size: 12px;
  color: #8b949e;
}

/* ==================== 折叠卡片 ==================== */
.msglist-details {
  border: 1px solid #444c56;
  background-color: rgba(22, 27, 34, 0.4);
  border-radius: 8px;
  overflow: hidden;
  width: 100%;
  max-width: 95%;
}

.msglist-summary {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 500;
  color: #8b949e;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
  list-style: none;
}

.msglist-summary::-webkit-details-marker {
  display: none;
}

.msglist-summary:hover {
  background-color: rgba(110, 118, 129, 0.15);
  color: #c9d1d9;
}

.msglist-chevron {
  opacity: 0.5;
  transition: transform 0.2s;
}

.msglist-details[open] .msglist-chevron {
  transform: rotate(90deg);
}

.msglist-details-body {
  padding: 4px 12px 12px;
  border-top: 1px solid #444c56;
  font-size: 11px;
  color: #656d76;
  line-height: 1.6;
  white-space: pre-wrap;
  font-family: 'SF Mono', 'Fira Code', monospace;
  background-color: rgba(13, 17, 23, 0.3);
}

/* ==================== 工具调用卡片 ==================== */
.msglist-tool-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-radius: 8px;
  padding: 8px 12px;
  width: 100%;
  max-width: 95%;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}

.msglist-tool-card-inner {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  min-width: 0;
}

.msglist-tool-icon-wrap {
  padding: 4px;
  border-radius: 4px;
  flex-shrink: 0;
}

.msglist-tool-icon-purple { background-color: rgba(168, 85, 247, 0.2); }
.msglist-tool-icon-amber { background-color: rgba(245, 158, 11, 0.2); }
.msglist-tool-icon-blue { background-color: rgba(59, 130, 246, 0.2); }
.msglist-tool-icon-emerald { background-color: rgba(16, 185, 129, 0.2); }

.msglist-tool-label {
  color: rgba(201, 209, 217, 0.8);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.msglist-tool-highlight-purple {
  font-weight: 600;
  color: #c4b5fd;
}

.msglist-tool-highlight-amber {
  font-weight: 600;
  color: #fcd34d;
}

.msglist-tool-filepath {
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: #93c5fd;
}

.msglist-tool-filepath-emerald {
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: #6ee7b7;
}

/* 工具卡片变体边框 */
.msglist-tool-agent {
  background-color: rgba(168, 85, 247, 0.08);
  border: 1px solid rgba(168, 85, 247, 0.25);
}

.msglist-tool-skill {
  background-color: rgba(245, 158, 11, 0.05);
  border: 1px solid rgba(245, 158, 11, 0.25);
}

.msglist-tool-read {
  background-color: rgba(59, 130, 246, 0.05);
  border: 1px solid rgba(59, 130, 246, 0.25);
}

.msglist-tool-write {
  background-color: rgba(16, 185, 129, 0.05);
  border: 1px solid rgba(16, 185, 129, 0.25);
}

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
  box-shadow: 0 0 0 4px #0E1117;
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
  color: #c9d1d9;
}

/* Markdown 渲染样式 */
.msglist-final-text :deep(p) {
  margin: 0 0 8px 0;
}

.msglist-final-text :deep(p:last-child) {
  margin-bottom: 0;
}

.msglist-final-text :deep(code) {
  background-color: rgba(110, 118, 129, 0.2);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'SF Mono', 'Fira Code', monospace;
  font-size: 0.9em;
}

.msglist-final-text :deep(pre) {
  background-color: rgba(13, 17, 23, 0.6);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 8px 0;
  border: 1px solid #444c56;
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
  background-color: rgba(239, 68, 68, 0.08);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 8px;
  padding: 10px 14px;
  color: #fca5a5;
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
  background-color: #8b949e;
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

.msglist-final-time {
  font-size: 10px;
  color: #484f58;
  font-family: 'SF Mono', 'Fira Code', monospace;
}

.msglist-copy-btn {
  display: flex;
  align-items: center;
  font-size: 10px;
  color: #656d76;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  transition: color 0.15s;
}

.msglist-copy-btn:hover {
  color: #c9d1d9;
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
  background-color: #656d76;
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
