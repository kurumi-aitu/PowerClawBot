<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import A2UIMessageList from '../components/messages/a2ui/MessageList.vue';
import InputArea from '../components/inputs/InputArea.vue';
import { useChatStore } from '../stores/chat.js';
import { useUserStore } from '../stores/user.js';
import type { DocumentInfo } from '@xyxandwxx/api-gateway';
import type { RunAgentInfo, AgentGroup } from '@xyxandwxx/api-gateway';
import { RunAgentType, MessageRole } from '@xyxandwxx/api-gateway';
import type { ExtraAgentData } from '../datastructs/index.js';

// Props
interface Props {
  theme?: 'dark' | 'light';
  /** 是否显示当前聊天智能体/组信息 */
  showAgentInfo?: boolean;
  /** 是否启用文件上传功能 */
  isEnableFile?: boolean;
  /** 是否启用知识库选择功能 */
  input_isEnableKnowledge?: boolean;
  /** 自定义占位符文本 */
  placeholder?: string;
  /** 智能体分组列表（用于判断目标是 agent 还是 group） */
  groups?: AgentGroup[];
  /** 是否显示上下文窗口能量条 */
  showTokensBar?: boolean;
  /** 水平对齐方式 */
  inputAreaHorizontalAlignment?: 'Left' | 'Center' | 'Right' | 'Full';
  /** 边距 */
  inputAreaMargin?: string;
  /** 输入框宽度 */
  inputWidth?: string;
  /** 外部传入的智能体数据 */
  inputAgentsData?: ExtraAgentData[];
}

const props = withDefaults(defineProps<Props>(), {
  theme: 'dark',
  showAgentInfo: false,
  isEnableFile: true,
  input_isEnableKnowledge: true,
  placeholder: '',
  groups: () => [],
  showTokensBar: false,
  inputAreaHorizontalAlignment: 'Full',
  inputAreaMargin: '10px',
  inputWidth: '',
  inputAgentsData: () => []
});

const emit = defineEmits<{
  'a2ui-action': [action: any];
  'surface-created': [surface: any];
  'components-updated': [surfaceId: string, components: any[]];
  'data-model-updated': [surfaceId: string, path: string, value: any];
  'surface-deleted': [surfaceId: string];
}>();

const chatStore = useChatStore();
const userStore = useUserStore();
const a2uiMessageListRef = ref<InstanceType<typeof A2UIMessageList> | null>(null);

// 入口智能体
const entryAgent = computed(() => userStore.user?.agent);

// 监听登录状态
watch(() => userStore.isLoggedIn, (loggedIn) => {
  if (loggedIn) {
    chatStore.connect();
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

/**
 * 处理 A2UI 用户操作
 */
const handleA2UIAction = (event: any) => {
  console.log('[A2UIChatLayout] User action:', event);
  emit('a2ui-action', event);

  // 发送操作到后端
  if (chatStore.isConnected && event.action) {
    const actionMessage = `A2UI_USER_ACTION: ${JSON.stringify(event)}`;
    const agentName = entryAgent.value || 'main';
    const isGroup = props.groups.some(g => g.name === agentName);
    const targetAgent: RunAgentInfo = {
      name: agentName,
      type: isGroup ? RunAgentType.Group : RunAgentType.Agent
    };
    chatStore.sendMessage(actionMessage, [], targetAgent);
  }
};

/**
 * 处理 Surface 创建
 */
const handleSurfaceCreated = (surface: any) => {
  emit('surface-created', surface);
};

/**
 * 处理组件更新
 */
const handleComponentsUpdated = (surfaceId: string, components: any[]) => {
  emit('components-updated', surfaceId, components);
};

/**
 * 处理数据模型更新
 */
const handleDataModelUpdated = (surfaceId: string, path: string, value: any) => {
  emit('data-model-updated', surfaceId, path, value);
};

/**
 * 处理 Surface 删除
 */
const handleSurfaceDeleted = (surfaceId: string) => {
  emit('surface-deleted', surfaceId);
};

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

  let targetAgent: RunAgentInfo;
  if (mention) {
    targetAgent = {
      name: mention.name,
      type: mention.type === 'group' ? RunAgentType.Group : RunAgentType.Agent
    };
  } else {
    const agentName = entryAgent.value || 'main';
    const isGroup = props.groups.some(g => g.name === agentName);
    targetAgent = {
      name: agentName,
      type: isGroup ? RunAgentType.Group : RunAgentType.Agent
    };
  }

  chatStore.sendMessage(content, documents, targetAgent, knowledgeIds);

  // 通知 A2UI 消息列表清理缓存，准备接收新消息
  a2uiMessageListRef.value?.resetPendingCache();

  // 添加用户消息到 A2UI 时间线
  a2uiMessageListRef.value?.addUserMessage({
    id: `${chatStore.sessionId}-${Date.now()}`,
    role: MessageRole.User,
    content,
    agent: targetAgent.name,
    timestamp: Date.now()
  });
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

// 新建会话（供外部调用）
const newSession = async () => {
  await chatStore.newSession();
  a2uiMessageListRef.value?.loadLatest();
};

// 切换会话（供外部调用）
const changeSession = async (sessionId: string) => {
  await chatStore.changeSession(sessionId);
  a2uiMessageListRef.value?.loadLatest();
};

// 暴露方法给外部使用
defineExpose({
  newSession,
  changeSession,
  a2uiMessageListRef
});
</script>

<template>
  <div :class="['a2ui-chat-layout', theme === 'light' ? 'theme-light' : 'theme-dark']">
    <!-- A2UI 渲染区域 -->
    <div class="layout-messages">
      <A2UIMessageList
        ref="a2uiMessageListRef"
        :theme="theme"
        @surface-created="handleSurfaceCreated"
        @components-updated="handleComponentsUpdated"
        @data-model-updated="handleDataModelUpdated"
        @surface-deleted="handleSurfaceDeleted"
        @user-action="handleA2UIAction"
      />
    </div>

    <!-- 输入区域 -->
    <div class="layout-input">
      <InputArea
        :is-connected="chatStore.isConnected"
        :is-loading="chatStore.isLoading"
        :connection-error="chatStore.connectionError"
        :theme="theme"
        :show-agent-info="showAgentInfo"
        :is-enable-file="isEnableFile"
        :input_is-enable-knowledge="input_isEnableKnowledge"
        :placeholder="placeholder"
        :show-tokens-bar="showTokensBar"
        :current-agent-name="entryAgent || ''"
        :agent-tokens="chatStore.agentTokens"
        :horizontal-alignment="inputAreaHorizontalAlignment"
        :margin="inputAreaMargin"
        :input-width="inputWidth"
        :input-agents-data="inputAgentsData"
        @send="sendMessage"
        @terminate="terminateConversation"
      />
    </div>
  </div>
</template>

<style scoped>
/* 布局容器 */
.a2ui-chat-layout {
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

/* 消息列表区域 */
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
