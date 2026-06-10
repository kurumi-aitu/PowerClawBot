/**
 * 消息列表共享逻辑
 * 从 timeline/MessageList 和 sample/MessageList 中提取的公共逻辑
 */

import { ref, computed, watch, nextTick, type Ref } from 'vue';
import { useChatStore } from '../stores/chat.js';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import type { HistoryMessage } from '@xyxandwxx/api-gateway';
import type { AgentGroup } from '@xyxandwxx/api-gateway';

// ==================== 类型定义 ====================

/** 工具调用信息 */
export interface ToolCall {
  toolName: string;
  args: string;
  status: 'pending' | 'success' | 'failed';
  result?: string;
  error?: string;
  timestamp?: number;
}

/** 内部步骤 */
export interface InternalStep {
  type: 'ask' | 'askUser' | 'reason' | 'tool' | 'step' | 'content';
  msg: HistoryMessage;
  tool?: ToolCall;
}

/** 对话回合 */
export interface Turn {
  userMsg: HistoryMessage | null;
  steps: InternalStep[];
}

/** useMessageList 入参 */
export interface UseMessageListOptions {
  messages: Ref<Record<string, HistoryMessage[]>>;
  currentAgent: Ref<string>;
  isGroupChat: Ref<boolean>;
  isLoading: Ref<boolean>;
  entryAgent?: Ref<string | undefined>;
  groups?: Ref<AgentGroup[] | undefined>;
}

// ==================== 模块常量 ====================

/** 允许显示的消息角色（模块级常量，避免重复创建） */
const ALLOWED_ROLES = new Set([
  MessageRole.Assistant, MessageRole.User, MessageRole.AskAgent,
  MessageRole.AskUser, MessageRole.UserAnswer, MessageRole.ToolResult,
  MessageRole.Command, MessageRole.Option, MessageRole.Error
]);

// ==================== Composable ====================

export function useMessageList(options: UseMessageListOptions) {
  const { messages, currentAgent, isGroupChat, isLoading, entryAgent, groups } = options;
  const chatStore = useChatStore();
  const messagesContainer = ref<HTMLElement | null>(null);

  // ==================== 辅助方法 ====================

  /** 解析实际的智能体名称 */
  const getActualAgentName = (agentName: string): string => {
    if (agentName === 'entry-agent' && entryAgent?.value) {
      return entryAgent.value;
    }
    return agentName;
  };

  /** 是否为用户消息（标记新 Turn 开始） */
  const isUserLike = (msg: HistoryMessage): boolean => {
    return msg.role === MessageRole.User || msg.role === MessageRole.UserAnswer;
  };

  /** 格式化时间（完整格式） */
  const formatTime = (timestamp: number | string): string => {
    if (!timestamp) return '';
    const d = new Date(timestamp);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  /** 短时间格式（仅时:分:秒） */
  const formatTimeShort = (timestamp: number): string => {
    if (!timestamp) return '';
    const d = new Date(timestamp);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  /** 获取文档名称 */
  const getDocName = (doc: any): string => {
    if (typeof doc === 'string') {
      return doc.split('/').pop() || doc.split('\\').pop() || doc;
    }
    return doc.fileName || '';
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

  // ==================== 消息过滤与排序 ====================

  /** 收集并去重所有消息 */
  const collectAllMessages = (): HistoryMessage[] => {
    const allMsgs: HistoryMessage[] = [];

    if (isGroupChat.value) {
      for (const agentName in messages.value) {
        for (const msg of messages.value[agentName]) {
          if (ALLOWED_ROLES.has(msg.role) && msg.content !== undefined) {
            allMsgs.push(msg);
          }
        }
      }
    } else {
      const group = groups?.value?.find(g => g.name === currentAgent.value);
      if (group) {
        const keys = [currentAgent.value, ...group.members];
        for (const key of keys) {
          const agentMessages = messages.value[key] || [];
          for (const msg of agentMessages) {
            if (ALLOWED_ROLES.has(msg.role) && msg.content !== undefined) {
              allMsgs.push(msg);
            }
          }
        }
      } else {
        const actualAgent = getActualAgentName(currentAgent.value);
        const agentMessages = messages.value[actualAgent] || [];
        for (const msg of agentMessages) {
          if (ALLOWED_ROLES.has(msg.role) && msg.content !== undefined) {
            allMsgs.push(msg);
          }
        }
      }
    }

    // 去重
    const seenIds = new Set<string>();
    const uniqueMsgs: HistoryMessage[] = [];
    for (const msg of allMsgs) {
      if (!seenIds.has(msg.id)) {
        seenIds.add(msg.id);
        uniqueMsgs.push(msg);
      }
    }

    // 按时间排序
    uniqueMsgs.sort((a, b) => a.timestamp - b.timestamp);
    return uniqueMsgs;
  };

  /** 缓存的消息列表（watch 驱动，避免 computed 每次分配新数组） */
  const sortedMessages = ref<HistoryMessage[]>([]);

  /** 监听源数据变化，仅在变化时重新计算 */
  watch(
    [messages, currentAgent, isGroupChat],
    () => { sortedMessages.value = collectAllMessages(); },
    { immediate: true, deep: true }
  );

  // ==================== Turn 构建 ====================

  /** 将扁平消息列表聚合为对话回合 */
  const turns = computed(() => {
    const result: Turn[] = [];
    let current: Turn | null = null;

    for (const msg of sortedMessages.value) {
      if (isUserLike(msg)) {
        if (current) result.push(current);
        current = { userMsg: msg, steps: [] };
      } else {
        if (!current) current = { userMsg: null, steps: [] };

        if (msg.role === MessageRole.AskUser) {
          current.steps.push({ type: 'askUser', msg });
        } else if (msg.role === MessageRole.AskAgent) {
          current.steps.push({ type: 'ask', msg });
        } else if (msg.role === MessageRole.Assistant) {
          if (msg.reasonContent) {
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
          current.steps.push({ type: 'step', msg });
        }
      }
    }
    if (current) result.push(current);
    return result;
  });

  // ==================== Turn 辅助方法 ====================

  /** 获取 Turn 的主智能体名称 */
  const getMainAgentName = (turn: Turn): string => {
    const contentStep = turn.steps.find(s => s.type === 'content');
    if (contentStep) return contentStep.msg.agent || 'AI';
    const stepAgent = turn.steps.find(s => s.msg.agent && s.type !== 'ask');
    return stepAgent?.msg.agent || 'AI';
  };

  /** 获取步骤标签文本 */
  const getStepLabel = (step: InternalStep): string => {
    if (step.type === 'ask') {
      return `${step.msg.fromAgent} → ${step.msg.toAgent || step.msg.agent}`;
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

  /** 获取 Turn 的时间戳（取最后一步的时间） */
  const getTurnTime = (turn: Turn): string => {
    if (turn.steps.length > 0) {
      return formatTime(turn.steps[turn.steps.length - 1].msg.timestamp);
    }
    return '';
  };

  // ==================== 分页加载 ====================

  const canLoadMore = computed(() => {
    if (isGroupChat.value) {
      return chatStore.hasMoreMessages['__global__'] !== false;
    }
    const actualAgent = getActualAgentName(currentAgent.value);
    return chatStore.hasMoreMessages[actualAgent] !== false;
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
      isGroupChat.value ? undefined : getActualAgentName(currentAgent.value)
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

  // ==================== 滚动控制 ====================

  const scrollToBottom = () => {
    nextTick(() => {
      if (messagesContainer.value) {
        messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
      }
    });
  };

  watch(sortedMessages, () => {
    scrollToBottom();
  }, { deep: true });

  watch(currentAgent, () => {
    scrollToBottom();
  });

  // ==================== 暴露 ====================

  return {
    // 状态
    messagesContainer,
    sortedMessages,
    turns,
    canLoadMore,
    isLoadingMore,
    // 方法
    onScroll,
    scrollToBottom,
    getActualAgentName,
    getMainAgentName,
    getStepLabel,
    isErrorMsg,
    formatTime,
    formatTimeShort,
    getDocName,
    getTurnTime,
    parseToolArg,
  };
}
