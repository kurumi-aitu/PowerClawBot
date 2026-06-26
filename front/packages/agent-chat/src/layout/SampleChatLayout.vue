<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import SampleMessageList from '../components/messages/sample/MessageList.vue';
import InputArea from '../components/inputs/InputArea.vue';
import { useChatStore } from '../stores/chat.js';
import { useUserStore } from '../stores/user.js';
import type { DocumentInfo } from '@xyxandwxx/api-gateway';
import type { RunAgentInfo, AgentGroup } from '@xyxandwxx/api-gateway';
import { RunAgentType } from '@xyxandwxx/api-gateway';
import type { ExtraAgentData } from '../datastructs/index.js';

// Props
interface Props {
  theme?: 'dark' | 'light';
  /** 思考中...区域最大显示条数 */
  activityMaxEntries?: number;
  /** 是否显示当前聊天智能体/组信息 */
  showAgentInfo?: boolean;
  /** 是否启用文件上传功能 */
  isEnableFile?: boolean;
  /** 是否启用知识库选择功能 */
  input_isEnableKnowledge?: boolean;
  /** 自定义占位符文本，支持打字机效果 */
  placeholder?: string;
  /** 默认查询列表（消息为空时显示） */
  defaultQuerys?: string[];
  /** 智能体分组列表（用于判断目标是 agent 还是 group） */
  groups?: AgentGroup[];
  /** 是否显示上下文窗口能量条 */
  showTokensBar?: boolean;
  /** 用户是否使用默认头像（true 时显示通用图标，false 时显示用户名前2字符） */
  isUserDefaultAvatar?: boolean;
  /** 水平对齐方式：Left（左对齐）、Center（居中）、Right（右对齐）、Full（填充） */
  inputAreaHorizontalAlignment?: 'Left' | 'Center' | 'Right' | 'Full';
  /** 边距，格式 '左 右'，如 '10px 10px'，分别表示距离左边和右边的距离 */
  inputAreaMargin?: string;
  /** 输入框宽度，如 '600px'、'80%' */
  inputWidth?: string;
  /** 外部传入的智能体数据，有值时 @ 列表直接使用，否则从后端获取 */
  inputAgentsData?: ExtraAgentData[];
}

const props = withDefaults(defineProps<Props>(), {
  theme: 'dark',
  activityMaxEntries: 5,
  showAgentInfo: false,
  isEnableFile: true,
  input_isEnableKnowledge: true,
  placeholder: '',
  defaultQuerys: () => [],
  groups: () => [],
  showTokensBar: false,
  isUserDefaultAvatar: true,
  inputAreaHorizontalAlignment: 'Full',
  inputAreaMargin: '10px',
  inputWidth: '',
  inputAgentsData: () => []
});

const chatStore = useChatStore();
const userStore = useUserStore();
const messageListRef = ref<InstanceType<typeof SampleMessageList> | null>(null);

// 当前选择的智能体
const selectedAgent = ref<string>('group-chat');
const isGroupChat = computed(() => selectedAgent.value === 'group-chat');

// 入口智能体
const entryAgent = computed(() => userStore.user?.agent);

// 监听登录状态，登录后自动连接 WebSocket，登出后断开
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
    // 无 @ 指定时，使用入口智能体，根据 groups 列表判断真实类型
    const agentName = entryAgent.value || 'main';
    const isGroup = props.groups.some(g => g.name === agentName);
    targetAgent = {
      name: agentName,
      type: isGroup ? RunAgentType.Group : RunAgentType.Agent
    };
  }
  chatStore.sendMessage(content, documents, targetAgent, knowledgeIds);
  setTimeout(() => messageListRef.value?.scrollToBottom(), 100);
};

// 处理默认查询选择
const handleSelectQuery = (query: string) => {
  sendMessage(query);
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
  <div :class="['sample-chat-layout', theme === 'light' ? 'theme-light' : 'theme-dark']">
    <!-- 消息列表 -->
    <div class="layout-messages">
      <SampleMessageList
        ref="messageListRef"
        :messages="chatStore.messages"
        :current-agent="selectedAgent"
        :is-group-chat="isGroupChat"
        :show-tool-call-log="chatStore.showToolCallLog"
        :is-loading="chatStore.isLoading"
        :entry-agent="entryAgent"
        :theme="theme"
        :activity-max-entries="activityMaxEntries"
        :default-querys="defaultQuerys"
        :is-user-default-avatar="isUserDefaultAvatar"
        @select-query="handleSelectQuery"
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
        :current-agent-name="selectedAgent === 'group-chat' ? (entryAgent || '') : selectedAgent"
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
.sample-chat-layout {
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
