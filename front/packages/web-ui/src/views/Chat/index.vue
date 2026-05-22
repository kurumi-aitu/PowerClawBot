<template>
  <div class="chat-container" ref="chatContainerRef">
    <!-- 顶部：会话标签页 -->
    <SessionTabs
      :current-session-id="chatStore.sessionId"
      @select-session="handleSwitchSession"
      @create-session="startNewConversation"
    />

    <!-- 中部：消息区域 -->
    <div class="chat-content">
      <MessageList
        ref="messageListRef"
        :messages="chatStore.messages"
        :current-agent="selectedAgent"
        :is-group-chat="isGroupChat"
        :show-tool-call-log="chatStore.showToolCallLog"
        :is-loading="chatStore.isLoading"
        :entry-agent="entryAgent"
        :groups="groups"
      >
        <template #sticky-header>
          <AgentTabs
            :agents="chatStore.agents"
            :groups="groups"
            :current-agent="selectedAgent"
            :entry-agent-name="entryAgent"
            @select-agent="handleSelectAgent"
          />
        </template>
      </MessageList>
    </div>

    <!-- 底部：输入区域 -->
    <InputArea
      :is-connected="chatStore.isConnected"
      :is-loading="chatStore.isLoading"
      :connection-error="chatStore.connectionError"
      @send="sendMessage"
      @terminate="terminateConversation"
    />

    <!-- 上下文窗口能量条 - 固定在右侧 -->
    <div v-if="activeAgentName" class="agent-tokens-bar">
      <!-- 刻度标签 -->
      <div class="tokens-scale-labels">
        <span>1M</span>
        <span>512K</span>
        <span>256K</span>
        <span>128K</span>
        <span>0</span>
      </div>
      <!-- 能量条主体 -->
      <div class="tokens-bar-body">
        <span class="tokens-value">{{ formatTokens(activeAgentTokens) }}</span>
        <div class="tokens-track">
          <div
            class="tokens-fill"
            :class="getTokensColorClass(activeAgentTokens)"
            :style="{ height: `${Math.min((activeAgentTokens / (1024 * 1024)) * 100, 100)}%` }"
          />
          <!-- 刻度线 -->
          <div class="tokens-tick tokens-tick-32k" />
          <div class="tokens-tick tokens-tick-64k" />
          <div class="tokens-tick tokens-tick-128k" />
          <div class="tokens-tick tokens-tick-256k" />
          <div class="tokens-tick tokens-tick-512k" />
        </div>
        <span class="tokens-agent-name">{{ activeAgentName }}</span>
      </div>
    </div>

    <!-- 工作目录侧边栏切换按钮 -->
    <button class="workspace-toggle-btn" @click="isWorkspaceSidebarOpen = !isWorkspaceSidebarOpen">
      <el-icon><Folder /></el-icon>
    </button>

    <!-- 工作目录侧边栏 -->
    <WorkspaceSidebar
      v-model:visible="isWorkspaceSidebarOpen"
      :session-id="chatStore.sessionId"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useChatStore } from '@/stores/index.js';
import { useUserStore } from '@/stores/index.js';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import MessageList from './components/MessageList.vue';
import InputArea from './components/InputArea.vue';
import AgentTabs from './components/AgentTabs.vue';
import SessionTabs from './components/SessionTabs.vue';
import WorkspaceSidebar from './components/WorkspaceSidebar.vue';
import { Folder } from '@element-plus/icons-vue';
import { agentGroupsApi } from '@/api/index.js';
import type { DocumentInfo, RunAgentInfo } from '@xyxandwxx/api-gateway';
import { RunAgentType } from '@xyxandwxx/api-gateway';
import type { AgentGroup } from '@xyxandwxx/api-gateway';

const { t } = useI18n();
const router = useRouter();
const chatStore = useChatStore();
const userStore = useUserStore();
const messageListRef = ref<InstanceType<typeof MessageList> | null>(null);
const chatContainerRef = ref<HTMLElement | null>(null);

// 当前选择的智能体（可以是 'group-chat' 或具体的 agent 名称）
const selectedAgent = ref<string>('group-chat');

// 工作目录侧边栏状态
const isWorkspaceSidebarOpen = ref(false);

// 智能体组列表
const groups = ref<AgentGroup[]>([]);

// 是否为群聊模式（入口智能体也视为单聊模式，非群聊）
const isGroupChat = computed(() => selectedAgent.value === 'group-chat');

// 入口智能体（用户绑定的智能体）
const entryAgent = computed(() => {
  return userStore.user?.agent;
});

// 是否已绑定智能体
const hasAgentBinding = computed(() => {
  return !!userStore.user?.agent;
});

// 当前活跃智能体的 token 数量
const activeAgentTokens = computed(() => {
  if (selectedAgent.value === 'group-chat') {
    const target = entryAgent.value;
    return target ? chatStore.agentTokens[target] ?? 0 : 0;
  }
  return chatStore.agentTokens[selectedAgent.value] ?? 0;
});

const activeAgentName = computed(() => {
  if (selectedAgent.value === 'group-chat') {
    return entryAgent.value || '';
  }
  return selectedAgent.value;
});

// 格式化 token 数值
const formatTokens = (tokens: number): string => {
  if (tokens >= 1024 * 1024) return `${(tokens / (1024 * 1024)).toFixed(1)}M`;
  if (tokens >= 1024) return `${(tokens / 1024).toFixed(1)}K`;
  return tokens.toString();
};

// 能量条颜色
const getTokensColorClass = (tokens: number): string => {
  if (tokens >= 256 * 1024) return 'tokens-red';
  if (tokens >= 128 * 1024) return 'tokens-amber';
  return 'tokens-emerald';
};

/**
 * 监听认证错误码，自动跳转到登录页
 */
watch(() => chatStore.authErrorCode, (code) => {
  if (code === 'TOKEN_EXPIRED' || code === 'TOKEN_INVALID' || code === 'TOKEN_MISSING') {
    ElMessage.error(t('chat.session_expired'));
    userStore.logout();
    setTimeout(() => {
      router.push({ name: 'Login' });
    }, 1500);
  }
});

onMounted(async () => {
  // 连接由 App.vue 统一管理
  messageListRef.value?.scrollToBottom();

  // 加载智能体组列表
  try {
    const groupsRes = await agentGroupsApi.getAll();
    if (groupsRes.success && groupsRes.data) {
      groups.value = groupsRes.data;
    }
  } catch (error) {
    console.error('[Chat] Failed to load agent groups:', error);
  }
});

/**
 * 选择智能体或群聊
 */
const handleSelectAgent = (agent: string) => {
  selectedAgent.value = agent;
  setTimeout(() => {
    messageListRef.value?.scrollToBottom();
  }, 100);
};

/**
 * 切换到历史会话
 * 切换成功后，后端会自动切换 sessionId 并重新注册消息通道
 * 前端只需要重新加载历史消息即可
 */
const handleSwitchSession = async (targetSessionId: string) => {
  if (targetSessionId === chatStore.sessionId) {
    return;
  }

  const transport = chatStore.getTransport();
  if (!transport) {
    ElMessage.error('Transport not available');
    return;
  }

  try {
    const response = await transport.request<{ success: boolean; message?: string; sessionId?: string }>('messageChannel/switchToHistory', [targetSessionId]);
    if (response.success) {
      chatStore.sessionId = targetSessionId;
      await chatStore.reloadHistory();
      selectedAgent.value = 'group-chat';
      ElMessage.success(t('chat.switch_session_success'));
      setTimeout(() => {
        messageListRef.value?.scrollToBottom();
      }, 100);
    } else {
      ElMessage.warning(t('chat.switch_session_failed') + ': ' + (response.message || ''));
    }
  } catch (error) {
    console.error('[Chat] Failed to switch session:', error);
    ElMessage.error(t('chat.switch_session_failed'));
  }
};

/**
 * 发送消息
 * 群聊模式发送到用户绑定的 agent
 * 单 agent 模式发送到当前选中的 agent
 * 入口智能体模式发送到绑定的智能体
 */
const sendMessage = (content: string, documents: DocumentInfo[] = [], mention?: { type: 'agent' | 'group'; name: string }) => {
  if (!chatStore.isConnected) {
    ElMessage.warning(t('chat.not_connected'));
    return;
  }

  // InputArea 已经处理了智能体选择逻辑，这里直接使用 mention
  let targetAgent: string | RunAgentInfo;

  if (mention) {
    targetAgent = {
      name: mention.name,
      type: mention.type === 'group' ? RunAgentType.Group : RunAgentType.Agent
    };
  } else if (isGroupChat.value) {
    targetAgent = entryAgent.value || 'main';
  } else if (selectedAgent.value === 'entry-agent') {
    targetAgent = entryAgent.value || 'main';
  } else {
    targetAgent = selectedAgent.value;
  }

  chatStore.sendMessage(content, documents, targetAgent);
};

/**
 * 终止当前对话
 */
const terminateConversation = async () => {
  if (!chatStore.isConnected || !chatStore.isLoading) {
    return;
  }

  try {
    await chatStore.terminateSession();
    ElMessage.info(t('chat.terminated'));
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : t('chat.terminate_failed');
    ElMessage.error(errorMessage);
    console.error('[Chat] Failed to terminate conversation:', error);
  }
};

/**
 * 开始新的会话对话
 */
const startNewConversation = async () => {
  const hasMessages = Object.values(chatStore.messages).some(msgs => msgs.length > 0);
  if (!hasMessages) {
    ElMessage.info(t('chat.already_empty'));
    return;
  }

  try {
    await ElMessageBox.confirm(
      t('chat.new_conversation_confirm'),
      t('common.warning'),
      {
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
        type: 'warning',
      }
    );

    const loadingMessage = ElMessage({
      message: t('chat.creating_new_session'),
      type: 'info',
      duration: 0,
      icon: 'Loading'
    });

    try {
      await chatStore.startNewSession();
      selectedAgent.value = 'group-chat';
      loadingMessage.close();
      ElMessage.success(t('chat.new_session_created'));
      messageListRef.value?.scrollToBottom();
    } catch (error) {
      loadingMessage.close();
      const errorMessage = error instanceof Error ? error.message : t('chat.new_session_failed');
      ElMessage.error(errorMessage);
      console.error('[Chat] Failed to start new session:', error);
    }
  } catch {
    // 用户取消
  }
};
</script>

<style scoped>
.chat-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--el-fill-color-lighter);
  position: relative;
}

.chat-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 0;
}

.workspace-toggle-btn {
  position: fixed;
  right: 20px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 99;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 1px solid var(--el-border-color);
  background-color: var(--el-bg-color);
  color: var(--el-color-primary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  transition: all 0.3s ease;
}

.workspace-toggle-btn:hover {
  background-color: var(--el-color-primary);
  color: #fff;
  transform: translateY(-50%) scale(1.1);
}

/* 上下文窗口能量条 */
.agent-tokens-bar {
  position: fixed;
  right: 80px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 98;
  display: flex;
  align-items: flex-end;
  gap: 6px;
}

.tokens-scale-labels {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 208px;
  font-size: 9px;
  font-family: monospace;
  color: var(--el-text-color-placeholder);
  user-select: none;
  pointer-events: none;
}

.tokens-bar-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.tokens-value {
  font-size: 10px;
  font-family: monospace;
  color: var(--el-text-color-regular);
  font-weight: 500;
}

.tokens-track {
  position: relative;
  width: 16px;
  height: 208px;
  border-radius: 8px;
  border: 1px solid var(--el-border-color);
  background-color: var(--el-fill-color-lighter);
  overflow: hidden;
}

.tokens-fill {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  transition: height 0.5s ease;
}

.tokens-fill.tokens-emerald {
  background-color: #10b981;
}

.tokens-fill.tokens-amber {
  background-color: #f59e0b;
}

.tokens-fill.tokens-red {
  background-color: #ef4444;
}

.tokens-tick {
  position: absolute;
  left: 0;
  right: 0;
  height: 1px;
  background-color: var(--el-border-color);
}

.tokens-tick-32k  { bottom: 3.125%; }
.tokens-tick-64k  { bottom: 6.25%; }
.tokens-tick-128k { bottom: 12.5%; }
.tokens-tick-256k { bottom: 25%; }
.tokens-tick-512k { bottom: 50%; }

.tokens-agent-name {
  font-size: 10px;
  color: var(--el-text-color-placeholder);
  max-width: 56px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: center;
}
</style>
