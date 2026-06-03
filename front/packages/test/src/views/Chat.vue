<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useChatStore, useUserStore, MessageList, InputArea } from '@xyxandwxx/agent-chat';
import type { DocumentInfo, RunAgentInfo } from '@xyxandwxx/api-gateway';
import { RunAgentType } from '@xyxandwxx/api-gateway';

const router = useRouter();
const chatStore = useChatStore();
const userStore = useUserStore();
const messageListRef = ref<InstanceType<typeof MessageList> | null>(null);

// 当前选择的智能体
const selectedAgent = ref<string>('group-chat');
const isGroupChat = computed(() => selectedAgent.value === 'group-chat');

// 入口智能体
const entryAgent = computed(() => userStore.user?.agent);

// 监听认证错误，跳转登录
watch(() => chatStore.authErrorCode, (code) => {
  if (code === 'TOKEN_EXPIRED' || code === 'TOKEN_INVALID' || code === 'TOKEN_MISSING') {
    ElMessage.error('会话已过期，请重新登录');
    userStore.logout();
    router.push({ name: 'Login' });
  }
});

// 发送消息
const sendMessage = (content: string, documents: DocumentInfo[] = [], mention?: { type: 'agent' | 'group'; name: string }, knowledgeIds?: string[]) => {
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
    await chatStore.startNewSession();
    selectedAgent.value = 'group-chat';
    ElMessage.success('新会话已创建');
    messageListRef.value?.scrollToBottom();
  } catch {
    // 用户取消
  }
};

// 登出
const handleLogout = async () => {
  await userStore.logout();
  router.push({ name: 'Login' });
};
</script>

<template>
  <div class="chat-page">
    <!-- 顶部工具栏 -->
    <div class="toolbar">
      <span class="toolbar-title">Agent Chat Test</span>
      <div class="toolbar-actions">
        <el-button size="small" @click="startNewConversation">新会话</el-button>
        <el-button size="small" type="danger" plain @click="handleLogout">登出</el-button>
      </div>
    </div>

    <!-- 消息列表 -->
    <div class="chat-body">
      <MessageList
        ref="messageListRef"
        :messages="chatStore.messages"
        :current-agent="selectedAgent"
        :is-group-chat="isGroupChat"
        :show-tool-call-log="chatStore.showToolCallLog"
        :is-loading="chatStore.isLoading"
        :entry-agent="entryAgent"
      />
    </div>

    <!-- 输入区域 -->
    <InputArea
      :is-connected="chatStore.isConnected"
      :is-loading="chatStore.isLoading"
      :connection-error="chatStore.connectionError"
      @send="sendMessage"
      @terminate="terminateConversation"
    />
  </div>
</template>

<style scoped>
.chat-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: #f5f7fa;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
  flex-shrink: 0;
}

.toolbar-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.toolbar-actions {
  display: flex;
  gap: 8px;
}

.chat-body {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}
</style>
