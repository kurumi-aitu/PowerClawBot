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
            @invite-agent="handleInviteAgent"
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
      @new-conversation="startNewConversation"
      @terminate="terminateConversation"
    />

    <!-- 工作目录侧边栏切换按钮 -->
    <button class="workspace-toggle-btn" @click="isWorkspaceSidebarOpen = !isWorkspaceSidebarOpen">
      <el-icon><Folder /></el-icon>
    </button>

    <!-- 工作目录侧边栏 -->
    <WorkspaceSidebar
      v-model:visible="isWorkspaceSidebarOpen"
      :session-id="chatStore.sessionId"
    />

    <!-- 邀请智能体对话框 -->
    <el-dialog v-model="inviteDialogVisible" :title="t('chat.invite_agent')" width="500px">
      <el-form>
        <el-form-item :label="t('chat.select_agent_to_invite')">
          <el-select
            v-model="selectedInviteAgent"
            :placeholder="t('chat.select_agent_to_invite')"
            style="width: 100%"
            filterable
          >
            <el-option
              v-for="agent in availableAgentsToInvite"
              :key="agent.name"
              :label="agent.name"
              :value="agent.name"
            >
              <div style="display: flex; align-items: center; gap: 8px;">
                <AgentAvatar
                  :agent-name="agent.name"
                  size="small"
                />
                <span>{{ agent.name }}</span>
              </div>
            </el-option>
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="inviteDialogVisible = false">{{ t('common.cancel') }}</el-button>
          <el-button type="primary" @click="confirmInviteAgent" :disabled="!selectedInviteAgent">
            {{ t('chat.confirm_invite') }}
          </el-button>
        </span>
      </template>
    </el-dialog>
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
import AgentAvatar from './components/AgentAvatar.vue';
import SessionTabs from './components/SessionTabs.vue';
import WorkspaceSidebar from './components/WorkspaceSidebar.vue';
import { Folder } from '@element-plus/icons-vue';
import { agentsApi } from '@/api/index.js';
import { agentGroupsApi } from '@/api/index.js';
import type { DocumentInfo, RunAgentInfo } from '@xyxandwxx/common';
import type { IAgent } from '@xyxandwxx/common';
import { RunAgentType } from '@xyxandwxx/common';
import type { AgentGroup } from '@xyxandwxx/common';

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

// 邀请智能体对话框状态
const inviteDialogVisible = ref(false);
const selectedInviteAgent = ref<string>('');
const allAvailableAgents = ref<IAgent[]>([]);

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

// 可邀请的智能体列表
const availableAgentsToInvite = computed(() => {
  const currentAgentNames = new Set(chatStore.agents.map(a => a.name));
  return allAvailableAgents.value.filter(agent => !currentAgentNames.has(agent.name));
});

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
 * 邀请智能体加入聊天
 */
const handleInviteAgent = () => {
  inviteDialogVisible.value = true;
  selectedInviteAgent.value = '';
  loadAllAgents();
};

/**
 * 加载所有可用的智能体列表
 */
const loadAllAgents = async () => {
  try {
    const response = await agentsApi.getAll();
    if (response.success && response.data) {
      allAvailableAgents.value = response.data;
    }
  } catch (error) {
    console.error('[Chat] Failed to load agents:', error);
  }
};

/**
 * 确认邀请智能体
 */
const confirmInviteAgent = () => {
  if (!selectedInviteAgent.value) {
    ElMessage.warning(t('chat.select_agent_to_invite'));
    return;
  }
  const agentName = selectedInviteAgent.value;
  chatStore.addAgent({ name: agentName, description: '' });
  selectedAgent.value = agentName;
  inviteDialogVisible.value = false;
  selectedInviteAgent.value = '';
  ElMessage.success(t('chat.agent_invited', { name: agentName }));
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

  if (!hasAgentBinding.value) {
    ElMessage.warning('请先绑定智能体后再进行聊天');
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

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
</style>
