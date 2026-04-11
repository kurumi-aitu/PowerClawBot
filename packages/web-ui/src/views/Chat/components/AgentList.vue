<template>
  <div class="agent-list">
    <div class="agent-list-header">
      <h3>{{ t('chat.conversations') }}</h3>
    </div>
    <div class="agent-list-items">
      <!-- 群聊选项 -->
      <div
        :class="['agent-item', { 'active': currentAgent === 'group-chat' }]"
        @click="selectAgent('group-chat')"
      >
        <div class="agent-avatar">
          <AgentIcon emoji="💬" size="large" />
        </div>
        <div class="agent-info">
          <div class="agent-name-row">
            <span class="agent-name">{{ t('chat.group_chat') }}</span>
            <span class="latest-time">{{ getLatestTime('group-chat') }}</span>
          </div>
          <div class="latest-message">{{ getLatestMessage('group-chat') }}</div>
        </div>
      </div>

      <!-- 各个智能体 -->
      <div
        v-for="agent in agents"
        :key="agent.name"
        :class="['agent-item', { 'active': currentAgent === agent.name && currentAgent !== 'group-chat' }]"
        @click="selectAgent(agent.name)"
      >
        <div class="agent-avatar">
          <AgentIcon :emoji="getAgentIcon(agent.name)" size="large" />
        </div>
        <div class="agent-info">
          <div class="agent-name-row">
            <span class="agent-name">{{ agent.name }}</span>
            <span class="latest-time">{{ getLatestTime(agent.name) }}</span>
          </div>
          <div class="latest-message">{{ getLatestMessage(agent.name) }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Agent, ChatMessage } from '../../../stores/chat.js';
import AgentIcon from '../../../components/AgentIcon.vue';

interface Props {
  agents: Agent[];
  currentAgent: string;
  messages: Record<string, ChatMessage[]>;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  selectAgent: [agent: string];
}>();

const { t } = useI18n();

const selectAgent = (agent: string) => {
  emit('selectAgent', agent);
};

/**
 * 获取智能体图标
 */
const getAgentIcon = (agentName: string): string => {
  // TODO: 从 agent 对象获取真实图标
  if (agentName === 'main') return '🏠';
  return '🤖';
};

/**
 * 获取最新消息摘要
 */
const getLatestMessage = (agent: string): string => {
  if (agent === 'group-chat') {
    // 群聊：获取所有消息的最新一条
    let latestMsg: ChatMessage | null = null;
    let latestTime = 0;

    for (const agentName in props.messages) {
      const agentMessages = props.messages[agentName];
      if (agentMessages.length > 0) {
        const lastMsg = agentMessages[agentMessages.length - 1];
        const msgTime = new Date(lastMsg.timestamp).getTime();
        if (msgTime > latestTime) {
          latestTime = msgTime;
          latestMsg = lastMsg;
        }
      }
    }

    if (latestMsg) {
      return truncateMessage(latestMsg.content);
    }
    return t('chat.no_message');
  } else {
    // 单个智能体：获取该智能体的最新消息
    const agentMessages = props.messages[agent];
    if (agentMessages && agentMessages.length > 0) {
      const lastMsg = agentMessages[agentMessages.length - 1];
      return truncateMessage(lastMsg.content);
    }
    return t('chat.no_message');
  }
};

/**
 * 获取最新消息时间
 */
const getLatestTime = (agent: string): string => {
  if (agent === 'group-chat') {
    // 群聊：获取所有消息的最新一条
    let latestTime = 0;

    for (const agentName in props.messages) {
      const agentMessages = props.messages[agentName];
      if (agentMessages.length > 0) {
        const lastMsg = agentMessages[agentMessages.length - 1];
        const msgTime = new Date(lastMsg.timestamp).getTime();
        if (msgTime > latestTime) {
          latestTime = msgTime;
        }
      }
    }

    if (latestTime > 0) {
      return formatTime(new Date(latestTime).toISOString());
    }
    return '';
  } else {
    // 单个智能体：获取该智能体的最新消息
    const agentMessages = props.messages[agent];
    if (agentMessages && agentMessages.length > 0) {
      const lastMsg = agentMessages[agentMessages.length - 1];
      return formatTime(lastMsg.timestamp);
    }
    return '';
  }
};

/**
 * 截断消息内容
 */
const truncateMessage = (content: string): string => {
  if (!content) return '';
  // 移除 markdown 标记和换行符
  const plainText = content.replace(/[#*`_\[\]()!]/g, '').replace(/\n/g, ' ').trim();
  if (plainText.length > 20) {
    return plainText.substring(0, 20) + '...';
  }
  return plainText;
};

/**
 * 格式化时间为简短格式
 */
const formatTime = (timestamp: string): string => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const diffDays = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    // 今天：显示时分秒
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } else if (diffDays === 1) {
    // 昨天
    return t('chat.yesterday');
  } else if (diffDays < 7) {
    // 一周内：显示星期
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    return '周' + weekdays[date.getDay()];
  } else {
    // 一周以上：显示日期
    return date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
  }
};
</script>

<style scoped>
.agent-list {
  width: 320px;
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--el-bg-color);
  border-right: 1px solid var(--el-border-color);
}

.agent-list-header {
  padding: 20px;
  border-bottom: 1px solid var(--el-border-color);
  flex-shrink: 0;
}

.agent-list-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.agent-list-items {
  flex: 1;
  overflow-y: auto;
}

.agent-item {
  display: flex;
  gap: 12px;
  padding: 16px 20px;
  cursor: pointer;
  transition: all 0.2s ease;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.agent-item:hover {
  background-color: var(--el-fill-color-light);
}

.agent-item.active {
  background-color: var(--el-color-primary-light-9);
  border-left: 3px solid var(--el-color-primary);
  padding-left: 17px;
}

.agent-avatar {
  flex-shrink: 0;
  margin-top: 2px;
}

.agent-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.agent-name-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.agent-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.agent-item.active .agent-name {
  color: var(--el-color-primary);
}

.latest-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}

.agent-item.active .latest-time {
  color: var(--el-color-primary);
}

.latest-message {
  font-size: 13px;
  color: var(--el-text-color-regular);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.agent-item.active .latest-message {
  color: var(--el-color-primary);
  font-weight: 500;
}
</style>
