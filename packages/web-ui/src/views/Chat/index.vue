<template>
  <div class="chat-container" ref="chatContainerRef">
    <!-- 左侧：智能体列表 -->
    <div class="agent-list-wrapper" :style="{ width: sidebarWidth + 'px' }">
      <AgentList
        :agents="chatStore.agents"
        :current-agent="selectedAgent"
        :messages="chatStore.messages"
        :entry-agent-name="entryAgent"
        :current-session-id="chatStore.sessionId"
        @select-agent="handleSelectAgent"
        @invite-agent="handleInviteAgent"
        @switch-session="handleSwitchSession"
      />
    </div>

    <!-- 可拖动分隔条 -->
    <div class="resize-handle" @mousedown="startResize" />

    <!-- 右侧：消息区域和输入区域 -->
    <div class="chat-main">
      <MessageList
        ref="messageListRef"
        :messages="chatStore.messages"
        :current-agent="selectedAgent"
        :is-group-chat="isGroupChat"
        :show-tool-call-log="chatStore.showToolCallLog"
        :is-loading="chatStore.isLoading"
        :entry-agent="entryAgent"
      />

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
    </div>

    <!-- 工作目录侧边栏 -->
    <WorkspaceSidebar
      v-model:visible="isWorkspaceSidebarOpen"
      :session-id="chatStore.sessionId"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { useChatStore } from '@/stores/index.js';
import { useUserStore } from '@/stores/index.js';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import AgentList from './components/AgentList.vue';
import MessageList from './components/MessageList.vue';
import InputArea from './components/InputArea.vue';
import WorkspaceSidebar from './components/WorkspaceSidebar.vue';
import { Folder } from '@element-plus/icons-vue';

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

// 左侧智能体列表宽度
const sidebarWidth = ref(200);
const isResizing = ref(false);
const MIN_SIDEBAR_WIDTH = 200;
const MAX_SIDEBAR_WIDTH = 500;

/**
 * 开始拖动调整宽度
 */
const startResize = () => {
  isResizing.value = true;
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
};

/**
 * 拖动中调整宽度
 */
const onResizeMove = (e: MouseEvent) => {
  if (!isResizing.value || !chatContainerRef.value) return;
  const containerRect = chatContainerRef.value.getBoundingClientRect();
  let newWidth = e.clientX - containerRect.left;
  if (newWidth < MIN_SIDEBAR_WIDTH) newWidth = MIN_SIDEBAR_WIDTH;
  if (newWidth > MAX_SIDEBAR_WIDTH) newWidth = MAX_SIDEBAR_WIDTH;
  sidebarWidth.value = newWidth;
};

/**
 * 停止拖动
 */
const stopResize = () => {
  if (!isResizing.value) return;
  isResizing.value = false;
  document.body.style.cursor = '';
  document.body.style.userSelect = '';
};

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

/**
 * 监听认证错误码，自动跳转到登录页
 */
import { watch } from 'vue';
import type { DocumentInfo, RunAgentInfo } from '@xyxandwxx/common';
import { RunAgentType } from '@xyxandwxx/common';

watch(() => chatStore.authErrorCode, (code) => {
  if (code === 'TOKEN_EXPIRED' || code === 'TOKEN_INVALID' || code === 'TOKEN_MISSING') {
    ElMessage.error(t('chat.session_expired'));
    // 清除用户状态
    userStore.logout();
    // 跳转到登录页
    setTimeout(() => {
      router.push({ name: 'Login' });
    }, 1500);
  }
});

onMounted(async () => {
  // 连接由 App.vue 统一管理
  // 滚动到底部
  messageListRef.value?.scrollToBottom();

  window.addEventListener('mousemove', onResizeMove);
  window.addEventListener('mouseup', stopResize);
});

onUnmounted(() => {
  window.removeEventListener('mousemove', onResizeMove);
  window.removeEventListener('mouseup', stopResize);
});

/**
 * 选择智能体或群聊
 */
const handleSelectAgent = (agent: string) => {
  selectedAgent.value = agent;
  // 滚动到底部
  setTimeout(() => {
    messageListRef.value?.scrollToBottom();
  }, 100);
};

/**
 * 邀请智能体加入聊天
 */
const handleInviteAgent = (agentName: string) => {
  // 将智能体添加到 agents 列表
  chatStore.addAgent({ name: agentName, description: '' });
  // 切换到该智能体
  selectedAgent.value = agentName;
  // 滚动到底部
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
  try {
    // 重新加载历史消息（后端已经切换到新的 sessionId）
    await chatStore.reloadHistory();

    // 切换到群聊视图
    selectedAgent.value = 'group-chat';

    // 滚动到底部
    setTimeout(() => {
      messageListRef.value?.scrollToBottom();
    }, 100);
  } catch (error) {
    console.error('[Chat] Failed to switch session:', error);
    ElMessage.error('切换会话后加载数据失败');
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

  // 检查是否已绑定智能体
  if (!hasAgentBinding.value) {
    ElMessage.warning('请先绑定智能体后再进行聊天');
    return;
  }

  // 确定目标智能体
  let targetAgent: string | RunAgentInfo;

  if (mention) {
    // @ 提及优先
    targetAgent = {
      name: mention.name,
      type: mention.type === 'group' ? RunAgentType.Group : RunAgentType.Agent
    };
  } else if (isGroupChat.value) {
    // 群聊模式：使用用户绑定的智能体
    targetAgent = entryAgent.value || 'main';
  } else if (selectedAgent.value === 'entry-agent') {
    // 入口智能体模式：使用用户绑定的智能体
    targetAgent = entryAgent.value || 'main';
  } else {
    // 单智能体模式：使用选中的智能体
    targetAgent = selectedAgent.value;
  }

  // 传入目标智能体作为消息路由参数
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
  // 检查是否有消息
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

    // 显示加载提示
    const loadingMessage = ElMessage({
      message: t('chat.creating_new_session'),
      type: 'info',
      duration: 0,
      icon: 'Loading'
    });

    try {
      // 调用 store 的方法开始新会话
      await chatStore.startNewSession();

      // 重置为群聊模式
      selectedAgent.value = 'group-chat';

      // 关闭加载提示
      loadingMessage.close();
      ElMessage.success(t('chat.new_session_created'));

      // 滚动到顶部（因为是新会话）
      messageListRef.value?.scrollToBottom();
    } catch (error) {
      // 关闭加载提示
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
  background-color: var(--el-fill-color-lighter);
}

.agent-list-wrapper {
  flex-shrink: 0;
  height: 100%;
  overflow: hidden;
}

.resize-handle {
  width: 6px;
  height: 100%;
  cursor: col-resize;
  background-color: var(--el-fill-color-darker);
  border-left: 1px solid var(--el-border-color);
  border-right: 1px solid var(--el-border-color);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color 0.2s;
}

.resize-handle::before {
  content: '';
  width: 2px;
  height: 24px;
  border-radius: 1px;
  background-color: var(--el-text-color-secondary);
  opacity: 0.6;
}

.resize-handle:hover,
.resize-handle:active {
  background-color: var(--el-color-primary-light-7);
}

.resize-handle:hover::before,
.resize-handle:active::before {
  background-color: var(--el-color-primary);
}

.chat-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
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
</style>
