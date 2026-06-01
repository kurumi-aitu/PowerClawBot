<template>
  <div class="messages-area" ref="messagesContainer" @scroll="onScroll">
    <!-- Sticky Header Slot for AgentTabs -->
    <div class="sticky-header">
      <slot name="sticky-header" />
    </div>

    <div v-if="displayMessages.length === 0" class="empty-state">
      <el-empty :description="t('chat.empty_message')" />
    </div>
    <div
      v-for="(msg, index) in displayMessages"
      :key="msg.id"
      :class="['message-wrapper', getMessagePosition(msg)]"
    >
      <!-- Agent Avatar (for assistant messages and left-side agent-to-agent messages) -->
      <div v-if="shouldShowAvatar(msg)" class="message-avatar">
        <AgentIcon
          :src="getAgentAvatarSrc(msg.role === MessageRole.AskAgent ? (msg.fromAgent || '') : (msg.agent || ''))"
          :text="getAgentAvatarText(msg.role === MessageRole.AskAgent ? (msg.fromAgent || '') : (msg.agent || ''))"
          size="medium"
        />
      </div>

      <MessageBubble
        :message="msg"
        :show-tool-calls="showToolCallLog"
        :selected="selectedMessageIndex === index"
        :sender-name="getMessageSender(msg)"
        @select="selectMessage(index)"
      />
    </div>
    <!-- 加载指示器 -->
    <div v-if="isLoading" class="loading-message">
      <el-skeleton :rows="2" animated />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue';
import { useI18n } from 'vue-i18n';
import { useChatStore } from '@/stores/index.js';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import type { HistoryMessage, Agent } from '@xyxandwxx/api-gateway';
import type { AgentGroup } from '@xyxandwxx/api-gateway';
import MessageBubble from './MessageBubble.vue';
import AgentIcon from '@/components/AgentIcon.vue';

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
const selectedMessageIndex = ref<number | null>(null);

/**
 * 是否可以加载更多消息
 */
const canLoadMore = computed(() => {
  if (props.isGroupChat) {
    // 群聊模式：检查全局标记
    return chatStore.hasMoreMessages['__global__'] !== false;
  } else {
    // 单个智能体模式：检查特定智能体的标记
    const actualAgent = getActualAgentName(props.currentAgent);
    return chatStore.hasMoreMessages[actualAgent] !== false;
  }
});

/**
 * 滚动到顶部时自动加载更多消息
 */
const onScroll = () => {
  if (!messagesContainer.value) return;
  const { scrollTop } = messagesContainer.value;
  if (scrollTop < 50 && canLoadMore.value && !chatStore.isLoadingMore) {
    handleLoadMore();
  }
};

/**
 * 处理加载更多消息
 */
const handleLoadMore = async () => {
  const scrollHeightBefore = messagesContainer.value?.scrollHeight || 0;
  const scrollTopBefore = messagesContainer.value?.scrollTop || 0;

  const success = await chatStore.loadMoreMessages(
    props.isGroupChat ? undefined : getActualAgentName(props.currentAgent)
  );

  // 加载成功后，保持当前滚动位置（不要自动滚动到底部）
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

/**
 * 获取实际显示的智能体名称（处理入口智能体映射）
 */
const getActualAgentName = (agentName: string): string => {
  if (agentName === 'entry-agent' && props.entryAgent) {
    return props.entryAgent;
  }
  return agentName;
};

/**
 * 根据当前选择的 agent 过滤消息
 * 群聊模式显示所有消息
 * 入口智能体模式显示对应绑定智能体的消息
 */
const displayMessages = computed(() => {
  if (props.isGroupChat) {
    // 群聊模式：合并所有 agent 的消息并按时间排序
    const allMsgs: HistoryMessage[] = [];
    for (const agentName in props.messages) {
      const agentMessages = props.messages[agentName];
      allMsgs.push(...agentMessages.filter(msg =>
        (msg.role === MessageRole.Assistant || msg.role === MessageRole.User || msg.role === MessageRole.AskAgent || msg.role === MessageRole.AskUser || msg.role === MessageRole.UserAnswer || msg.role === MessageRole.ToolResult || msg.role === MessageRole.Command || msg.role === MessageRole.Option || msg.role === MessageRole.Error) &&
        msg.content !== undefined
      ));
    }
    // 按消息 id 去重，避免同一条消息在多个 agent 数组中重复出现
    const seenIds = new Set<string>();
    const uniqueMsgs = allMsgs.filter(msg => {
      if (seenIds.has(msg.id)) {
        return false;
      }
      seenIds.add(msg.id);
      return true;
    });
    uniqueMsgs.sort((a, b) => {
      const timeA = a.timestamp;
      const timeB = b.timestamp;
      return timeA - timeB;
    });
    return uniqueMsgs;
  }

  // 检查组模式：如果 currentAgent 是组名
  const group = props.groups?.find(g => g.name === props.currentAgent);
  if (group) {
    // 组模式：合并组 key + 所有成员的消息
    const keys = [props.currentAgent, ...group.members];
    const allMsgs: HistoryMessage[] = [];
    for (const key of keys) {
      const agentMessages = props.messages[key] || [];
      allMsgs.push(...agentMessages.filter(msg =>
        (msg.role === MessageRole.Assistant || msg.role === MessageRole.User || msg.role === MessageRole.AskAgent || msg.role === MessageRole.AskUser || msg.role === MessageRole.UserAnswer || msg.role === MessageRole.ToolResult || msg.role === MessageRole.Command || msg.role === MessageRole.Option || msg.role === MessageRole.Error) &&
        msg.content !== undefined
      ));
    }
    // 去重并排序
    const seenIds = new Set<string>();
    const uniqueMsgs = allMsgs.filter(msg => {
      if (seenIds.has(msg.id)) return false;
      seenIds.add(msg.id);
      return true;
    });
    uniqueMsgs.sort((a, b) => a.timestamp - b.timestamp);
    return uniqueMsgs;
  }

  // 单个 agent 模式：只显示该 agent 的消息（处理入口智能体映射），并按时间排序
  const actualAgent = getActualAgentName(props.currentAgent);
  const agentMessages = props.messages[actualAgent] || [];
  return [...agentMessages].sort((a, b) => a.timestamp - b.timestamp);
});

/**
 * 监听消息变化，自动滚动到底部
 */
watch(() => props.messages, () => {
  scrollToBottom();
}, { deep: true });

/**
 * 监听 currentAgent 变化，自动滚动到底部
 */
watch(() => props.currentAgent, () => {
  scrollToBottom();
});

/**
 * 滚动消息容器到底部
 */
const scrollToBottom = () => {
  nextTick(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
    }
  });
};

/**
 * 选中指定索引的消息
 */
const selectMessage = (index: number) => {
  selectedMessageIndex.value = index;
};

/**
 * 判断消息位置（左边 'agent' 或右边 'user'）
 */
const getMessagePosition = (msg: HistoryMessage): 'user' | 'agent' => {
  // 普通用户消息和用户回答：显示在右边
  if (msg.role === MessageRole.User || msg.role === MessageRole.UserAnswer) {
    return 'user';
  }

  // 智能体间消息：根据当前上下文判断位置
  if (msg.role === MessageRole.AskAgent) {
    if (props.isGroupChat) {
      return 'agent';
    }
    const actualAgent = getActualAgentName(props.currentAgent);
    // 在接收方智能体(toAgent)的视图中，显示在右边作为用户输入
    if (msg.agent === actualAgent) {
      return 'user';
    }
    // 在发送方智能体(fromAgent)的视图中，显示在左边
    if (msg.fromAgent === actualAgent) {
      return 'agent';
    }
    return 'agent';
  }

  // 助手、询问用户、错误、工具结果等消息：显示在左边
  return 'agent';
};

/**
 * 判断是否显示头像
 */
const shouldShowAvatar = (msg: HistoryMessage): boolean => {
  const position = getMessagePosition(msg);
  // 只有左边的消息显示头像
  if (position === 'agent') {
    return msg.role === MessageRole.Assistant || msg.role === MessageRole.AskAgent || msg.role === MessageRole.ToolResult || msg.role === MessageRole.Command || msg.role === MessageRole.Option;
  }
  return false;
};

/**
 * 获取消息发送者名称
 * 注意：agent-to-agent 消息的格式化显示在 MessageBubble 组件中处理
 */
const getMessageSender = (msg: HistoryMessage) => {
  if (msg.role === MessageRole.User || msg.role === MessageRole.UserAnswer) {
    return t('chat.message_type.user');
  } else if (msg.role === MessageRole.Assistant || msg.role === MessageRole.ToolResult || msg.role === MessageRole.Command || msg.role === MessageRole.Option) {
    // 智能体消息，显示 agent 名称
    return msg.agent || t('chat.message_type.assistant');
  } else if (msg.role === MessageRole.AskAgent) {
    // Agent 间消息（MessageBubble 会自动格式化显示）
    return msg.fromAgent || msg.agent || t('chat.message_type.assistant');
  } else if (msg.role === MessageRole.AskUser) {
    return `${msg.agent || t('chat.message_type.assistant')} ${t('chat.message_type.ask_user')}`;
  } else if (msg.role === MessageRole.Error) {
    return t('chat.message_type.error');
  } else if (msg.role === MessageRole.System) {
    return t('chat.message_type.system');
  }
  return msg.role;
};

/**
 * 根据 agent 名称获取 agent 对象
 */
const getAgentByName = (agentName: string): Agent | undefined => {
  return chatStore.agents.find(a => a.name === agentName);
};

/**
 * 获取 agent 头像图片 URL
 * 如果 agent.avatar 存在且不为空，返回 avatar 作为图片 URL
 */
const getAgentAvatarSrc = (agentName: string): string => {
  const agent = getAgentByName(agentName);
  return agent?.avatar?.trim() || '';
};

/**
 * 获取 agent 文字头像（取 name 前 2 个字符）
 * 当没有 avatar 图片时返回
 */
const getAgentAvatarText = (agentName: string): string => {
  const agent = getAgentByName(agentName);
  if (agent?.avatar?.trim()) return '';
  // 取 name 前 2 个字符
  return agentName?.slice(0, 2) || '?';
};

// 暴露滚动方法给父组件
defineExpose({
  scrollToBottom
});
</script>

<style scoped>
.messages-area {
  flex: 1;
  overflow-y: auto;
  padding: 0 20px 20px;
  background-color: var(--el-fill-color-lighter);
}

.sticky-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background-color: var(--el-fill-color-lighter);
  padding: 12px 20px;
  margin: 0 -20px;
}

.empty-state {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Message Wrapper - WeChat Style Group Chat */
.message-wrapper {
  display: flex;
  margin-bottom: 16px;
  gap: 8px;
  width: 100%;
  max-width: 100%;
}

.message-wrapper.user {
  justify-content: flex-end;
  padding-left: 80px;
}

.message-wrapper.agent {
  justify-content: flex-start;
  padding-right: 80px;
}

/* Agent Avatar (only for agent messages) */
.message-avatar {
  flex-shrink: 0;
  margin-top: 4px;
  align-self: flex-start;
}

/* Loading Message */
.loading-message {
  display: flex;
  justify-content: flex-start;
  padding: 12px 16px;
  max-width: 80%;
}

</style>
