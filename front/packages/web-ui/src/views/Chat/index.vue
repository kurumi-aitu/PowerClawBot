<template>
  <div class="chat-container" ref="chatContainerRef">
    <!-- 顶部：会话标签页 -->
    <SessionTabs
      :current-session-id="chatStore.sessionId"
      @select-session="handleSwitchSession"
      @create-session="startNewConversation"
    />

    <!-- Timeline 聊天布局（包含消息列表 + 输入区域） -->
    <TimelineChatLayout
      ref="timelineRef"
      theme="light"
      :show-agent-info="true"
      :show-tokens-bar="true"
      :groups="groups"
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
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useChatStore } from '@xyxandwxx/agent-chat';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
// 从 agent-chat 导入 Timeline 布局组件及样式
import { TimelineChatLayout } from '@xyxandwxx/agent-chat';
import '@xyxandwxx/agent-chat/style.css';
// 保留 web-ui 特有的组件
import SessionTabs from './components/SessionTabs.vue';
import WorkspaceSidebar from './components/WorkspaceSidebar.vue';
import { Folder } from '@element-plus/icons-vue';
import { agentGroupsApi } from '@/api/index.js';
import type { AgentGroup } from '@xyxandwxx/api-gateway';

const { t } = useI18n();
const router = useRouter();
const chatStore = useChatStore();
const timelineRef = ref<InstanceType<typeof TimelineChatLayout> | null>(null);
const chatContainerRef = ref<HTMLElement | null>(null);

// 工作目录侧边栏状态
const isWorkspaceSidebarOpen = ref(false);

// 智能体组列表
const groups = ref<AgentGroup[]>([]);

onMounted(async () => {
  // 监听 token 异常，跳转登录页
  chatStore.setOnTokenExpired((code, message) => {
    console.warn('[Chat] Token expired:', code, message);
    ElMessage.error(message || t('chat.session_expired'));
    router.push('/login');
  });

  // 加载智能体组列表（传给 TimelineChatLayout 用于判断 agent/group 类型）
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
 * 切换到历史会话
 */
const handleSwitchSession = async (targetSessionId: string) => {
  if (targetSessionId === chatStore.sessionId) {
    return;
  }

  try {
    await timelineRef.value?.changeSession(targetSessionId);
    ElMessage.success(t('chat.switch_session_success'));
  } catch (error) {
    console.error('[Chat] Failed to switch session:', error);
    ElMessage.error(t('chat.switch_session_failed'));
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
      await timelineRef.value?.newSession();
      loadingMessage.close();
      ElMessage.success(t('chat.new_session_created'));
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
