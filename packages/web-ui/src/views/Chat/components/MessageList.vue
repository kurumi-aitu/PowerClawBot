<template>
  <div class="messages-area" ref="messagesContainer">
    <div v-if="displayMessages.length === 0" class="empty-state">
      <el-empty :description="t('chat.empty_message')" />
    </div>
    <div
      v-for="(msg, index) in displayMessages"
      :key="msg.id || index"
      :class="['message-wrapper', getMessagePosition(msg)]"
    >
      <!-- Agent Avatar (for assistant messages and left-side agent-to-agent messages) -->
      <div v-if="shouldShowAvatar(msg)" class="message-avatar">
        <AgentIcon :emoji="getAgentIcon(msg.from === 'agent' ? (msg.fromAgent || '') : (msg.agent || ''))" size="medium" />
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
import type { ChatMessage } from '../../../stores/chat.js';
import MessageBubble from './MessageBubble.vue';
import AgentIcon from '../../../components/AgentIcon.vue';

interface Props {
  messages: Record<string, ChatMessage[]>;
  currentAgent: string;
  isGroupChat: boolean;
  showToolCallLog: boolean;
  isLoading: boolean;
}

const props = defineProps<Props>();

const { t } = useI18n();
const messagesContainer = ref<HTMLElement | null>(null);
const selectedMessageIndex = ref<number | null>(null);

/**
 * 根据当前选择的 agent 过滤消息
 * 群聊模式显示所有消息
 */
const displayMessages = computed(() => {
  if (props.isGroupChat) {
    // 群聊模式：合并所有 agent 的消息并按时间排序
    const allMsgs: ChatMessage[] = [];
    for (const agentName in props.messages) {
      const agentMessages = props.messages[agentName];
      allMsgs.push(...agentMessages.filter(msg =>
        (msg.type === 'assistant' || msg.type === 'user') &&
        msg.content !== undefined
      ));
    }
    allMsgs.sort((a, b) => {
      const timeA = new Date(a.timestamp).getTime();
      const timeB = new Date(b.timestamp).getTime();
      return timeA - timeB;
    });
    return allMsgs;
  } else {
    // 单个 agent 模式：只显示该 agent 的消息
    return props.messages[props.currentAgent] || [];
  }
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
const getMessagePosition = (msg: ChatMessage): 'user' | 'agent' => {
  // 普通用户消息：显示在右边
  if (msg.type === 'user' && msg.from !== 'agent') {
    return 'user';
  }

  // Agent 间消息
  if (msg.type === 'user' && msg.from === 'agent' && msg.fromAgent) {
    // 调试日志
    console.log('[MessageList] Agent-to-agent message:', {
      fromAgent: msg.fromAgent,
      toAgent: msg.agent,
      content: msg.content,
      currentAgent: props.currentAgent,
      isGroupChat: props.isGroupChat,
      shouldBeRight: !props.isGroupChat
    });

    // 在单独智能体对话模式下
    if (!props.isGroupChat) {
      return 'user';
    }
    // 其他情况（群聊或接收方）显示在左边
    return 'agent';
  }

  // 助手消息：显示在左边
  return 'agent';
};

/**
 * 判断是否显示头像
 */
const shouldShowAvatar = (msg: ChatMessage): boolean => {
  const position = getMessagePosition(msg);
  // 只有左边的消息显示头像
  if (position === 'agent') {
    return msg.type === 'assistant' || (msg.type === 'user' && msg.from === 'agent');
  }
  return false;
};

/**
 * 获取消息发送者名称
 */
const getMessageSender = (msg: ChatMessage) => {
  if (msg.type === 'user') {
    // 用户消息
    if (msg.from === 'agent' && msg.fromAgent) {
      // Agent 间消息
      if (props.isGroupChat) {
        // 群聊模式：显示 "agentA 发送给 agentB"
        return t('chat.agent_to_agent', { from: msg.fromAgent, to: msg.agent });
      } else {
        // 单独对话模式：只显示发送方名称
        return msg.fromAgent;
      }
    }
    return t('chat.message_type.user');
  } else if (msg.type === 'assistant') {
    // 智能体消息，显示 agent 名称
    return msg.agent || t('chat.message_type.assistant');
  } else if (msg.type === 'error') {
    return t('chat.message_type.error');
  } else if (msg.type === 'system') {
    return t('chat.message_type.system');
  }
  return msg.type;
};

/**
 * 获取 agent 的图标
 */
const getAgentIcon = (agentName: string): string => {
  // TODO: 从 agent 对象获取真实图标
  return '🤖';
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
  padding: 20px;
  background-color: var(--el-fill-color-lighter);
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
