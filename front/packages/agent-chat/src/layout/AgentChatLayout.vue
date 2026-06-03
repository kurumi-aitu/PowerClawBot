<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import MessageList from '../components/messages/timeline/MessageList.vue';
import InputArea from '../components/inputs/InputArea.vue';
import AgentAvatar from '../components/avatars/AgentAvatar.vue';
import { useChatStore } from '../stores/chat.js';
import { useUserStore } from '../stores/user.js';
import type { DocumentInfo } from '@xyxandwxx/api-gateway';
import type { RunAgentInfo } from '@xyxandwxx/api-gateway';
import { RunAgentType } from '@xyxandwxx/api-gateway';

// Props
interface Props {
  /** 主题：dark（默认）/ light */
  theme?: 'dark' | 'light';
  /** 是否显示工具栏 */
  showToolbar?: boolean;
  /** 是否显示智能体 Tab */
  showAgentTabs?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  theme: 'dark',
  showToolbar: true,
  showAgentTabs: true
});

// Emits
const emit = defineEmits<{
  login: [];
  logout: [];
  newSession: [];
}>();

const chatStore = useChatStore();
const userStore = useUserStore();
const messageListRef = ref<InstanceType<typeof MessageList> | null>(null);

// 当前选择的智能体
const selectedAgent = ref<string>('group-chat');
const isGroupChat = computed(() => selectedAgent.value === 'group-chat');

// 入口智能体
const entryAgent = computed(() => userStore.user?.agent);

// 连接状态文本
const connectionStatusText = computed(() => {
  if (chatStore.isConnected) return '已连接';
  if (chatStore.connectionError) return '连接失败';
  return '未连接';
});

// 监听登录状态，登录后连接 WebSocket，登出后断开
watch(() => userStore.isLoggedIn, (loggedIn) => {
  if (loggedIn) {
    chatStore.connect(userStore.accessToken || undefined);
  } else {
    chatStore.disconnect();
  }
}, { immediate: true });

// 监听认证错误
watch(() => chatStore.connectionError, (error) => {
  if (error) {
    ElMessage.error(error);
  }
});

onMounted(() => {
  userStore.initFromStorage();
});

// 发送消息
const sendMessage = (
  content: string,
  documents: DocumentInfo[] = [],
  mention?: { type: 'agent' | 'group'; name: string },
  knowledgeIds?: string[]
) => {
  if (!chatStore.isConnected) {
    ElMessage.warning('未连接到服务器');
    return;
  }

  let targetAgent: string | RunAgentInfo;
  if (mention) {
    targetAgent = {
      name: mention.name,
      type: mention.type === 'group' ? RunAgentType.Group : RunAgentType.Agent
    };
  } else if (isGroupChat.value) {
    targetAgent = entryAgent.value || 'main';
  } else {
    targetAgent = selectedAgent.value;
  }

  chatStore.sendMessage(content, documents, targetAgent, knowledgeIds);
  setTimeout(() => messageListRef.value?.scrollToBottom(), 100);
};

// 终止对话
const terminateConversation = async () => {
  if (!chatStore.isConnected || !chatStore.isLoading) return;
  try {
    await chatStore.terminateSession();
    ElMessage.info('已终止当前对话');
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '终止失败');
  }
};

// 新建会话
const startNewConversation = async () => {
  const hasMessages = Object.values(chatStore.messages).some(msgs => msgs.length > 0);
  if (!hasMessages) {
    ElMessage.info('当前已是空会话');
    return;
  }

  try {
    await ElMessageBox.confirm('确定要开始新的会话吗？当前消息将被清空。', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    });
    await chatStore.newSession();
    selectedAgent.value = 'group-chat';
    ElMessage.success('新会话已创建');
    emit('newSession');
    messageListRef.value?.scrollToBottom();
  } catch {
    // 用户取消
  }
};

// 登出
const handleLogout = async () => {
  await userStore.logout();
  emit('logout');
};

// 新建会话（供外部调用）
const newSession = async () => {
  await chatStore.newSession();
  selectedAgent.value = 'group-chat';
  messageListRef.value?.scrollToBottom();
};

// 切换会话（供外部调用）
const changeSession = async (sessionId: string) => {
  await chatStore.changeSession(sessionId);
  selectedAgent.value = 'group-chat';
  messageListRef.value?.scrollToBottom();
};

// 暴露方法给外部使用
defineExpose({
  newSession,
  changeSession
});
</script>

<template>
  <div :class="['agent-chat-layout', theme === 'light' ? 'theme-light' : 'theme-dark']">
    <!-- 顶部工具栏 -->
    <div v-if="showToolbar" class="layout-toolbar">
      <div class="toolbar-left">
        <span class="toolbar-title">Agent Chat</span>
        <span :class="['toolbar-status', { 'status-connected': chatStore.isConnected }]">
          {{ connectionStatusText }}
        </span>
      </div>
      <div class="toolbar-right">
        <el-button size="small" @click="startNewConversation">新会话</el-button>
        <el-button size="small" type="danger" plain @click="handleLogout">登出</el-button>
      </div>
    </div>

    <!-- 智能体 Tab 切换 -->
    <div v-if="showAgentTabs && chatStore.agents.length > 0" class="layout-agent-tabs">
      <div
        :class="['agent-tab', { 'agent-tab--active': selectedAgent === 'group-chat' }]"
        @click="selectedAgent = 'group-chat'"
      >
        <span>群聊</span>
      </div>
      <div
        v-for="agent in chatStore.agents"
        :key="agent.name"
        :class="['agent-tab', { 'agent-tab--active': selectedAgent === agent.name }]"
        @click="selectedAgent = agent.name"
      >
        <AgentAvatar :agent-name="agent.name" size="small" />
        <span>{{ agent.name }}</span>
      </div>
    </div>

    <!-- 消息列表 -->
    <div class="layout-messages">
      <MessageList
        ref="messageListRef"
        :messages="chatStore.messages"
        :current-agent="selectedAgent"
        :is-group-chat="isGroupChat"
        :show-tool-call-log="chatStore.showToolCallLog"
        :is-loading="chatStore.isLoading"
        :entry-agent="entryAgent"
        :theme="theme"
      />
    </div>

    <!-- 输入区域 -->
    <div class="layout-input">
      <InputArea
        :is-connected="chatStore.isConnected"
        :is-loading="chatStore.isLoading"
        :connection-error="chatStore.connectionError"
        @send="sendMessage"
        @terminate="terminateConversation"
      />
    </div>
  </div>
</template>

<style scoped>
/* 布局容器 */
.agent-chat-layout {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

/* 暗色主题 */
.theme-dark {
  background-color: #0E1117;
  color: #c9d1d9;
}

/* 亮色主题 */
.theme-light {
  background-color: #ffffff;
  color: #1f2937;
}

/* 顶部工具栏 */
.layout-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  flex-shrink: 0;
}

.theme-light .layout-toolbar {
  border-bottom: 1px solid #e5e7eb;
  background-color: #ffffff;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.toolbar-title {
  font-size: 16px;
  font-weight: 600;
}

.toolbar-status {
  font-size: 12px;
  color: #ef4444;
}

.toolbar-status.status-connected {
  color: #10b981;
}

.toolbar-right {
  display: flex;
  gap: 8px;
}

/* 智能体 Tab */
.layout-agent-tabs {
  display: flex;
  gap: 4px;
  padding: 8px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  overflow-x: auto;
  flex-shrink: 0;
}

.theme-light .layout-agent-tabs {
  border-bottom: 1px solid #e5e7eb;
  background-color: #f9fafb;
}

.agent-tab {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px;
  border-radius: 20px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.agent-tab:hover {
  background-color: rgba(255, 255, 255, 0.1);
}

.theme-light .agent-tab:hover {
  background-color: rgba(0, 0, 0, 0.05);
}

.agent-tab--active {
  background-color: rgba(59, 130, 246, 0.2);
  color: #60a5fa;
}

.theme-light .agent-tab--active {
  background-color: rgba(59, 130, 246, 0.1);
  color: #2563eb;
}

/* 消息列表 */
.layout-messages {
  flex: 1;
  overflow: hidden;
  min-height: 0;
}

/* 输入区域 */
.layout-input {
  flex-shrink: 0;
}
</style>
