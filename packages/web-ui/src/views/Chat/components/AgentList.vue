<template>
  <div class="agent-list" ref="agentListRef">
    <div class="agent-list-header">
      <h3>{{ t('chat.conversations') }}</h3>
      <el-button type="primary" size="small" @click="handleInviteAgent">
        <el-icon><Plus /></el-icon>
        邀请
      </el-button>
    </div>
    <div class="agent-list-content">
    <div
      class="agent-list-items"
      :style="!isHistoryCollapsed ? { height: agentListHeight + 'px' } : {}"
    >
      <!-- 群聊选项 -->
      <div
        :class="['agent-item', { 'active': currentAgent === 'group-chat' }]"
        @click="selectAgent('group-chat')"
      >
        <div class="agent-avatar">
          <AgentIcon :svg="groupChatIconSvg" size="large" />
        </div>
        <div class="agent-info">
          <div class="agent-name-row">
            <span class="agent-name">{{ t('chat.group_chat') }}</span>
            <span class="latest-time">{{ getLatestTime('group-chat') }}</span>
          </div>
          <div class="latest-message">{{ getLatestMessage('group-chat') }}</div>
        </div>
      </div>

      <!-- 入口智能体选项 - 只有当用户绑定了智能体时才显示 -->
      <div
        v-if="entryAgentName"
        :class="['agent-item', { 'active': currentAgent === 'entry-agent' }]"
        @click="selectAgent('entry-agent')"
      >
        <div class="agent-avatar">
          <AgentIcon
            :src="getAgentAvatarSrcByName(entryAgentName)"
            :text="getAgentAvatarTextByName(entryAgentName)"
            :emoji="getAgentAvatarEmojiByName(entryAgentName)"
            :svg="getAgentAvatarSvgByName(entryAgentName)"
            size="large"
          />
        </div>
        <div class="agent-info">
          <div class="agent-name-row">
            <span class="agent-name">{{ entryAgentName }}</span>
            <span class="latest-time">{{ getLatestTime(entryAgentName) }}</span>
          </div>
          <div class="latest-message">{{ getLatestMessage(entryAgentName) }}</div>
        </div>
      </div>

      <!-- 未绑定智能体提示 -->
      <div v-if="!entryAgentName" class="no-agent-tip">
        <el-icon><InfoFilled /></el-icon>
        <span>您还未绑定智能体，请联系管理员进行绑定</span>
      </div>

      <!-- 各个智能体（排除入口智能体，避免重复显示） -->
      <div
        v-for="agent in filteredAgents"
        :key="agent.name"
        :class="['agent-item', { 'active': currentAgent === agent.name && currentAgent !== 'group-chat' }]"
        @click="selectAgent(agent.name)"
      >
        <div class="agent-avatar">
          <AgentIcon
            :src="getAgentAvatarSrc(agent)"
            :text="getAgentAvatarText(agent)"
            :emoji="getAgentAvatarEmoji(agent)"
            size="large"
          />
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

    <!-- 可拖动分隔条 - 始终显示 -->
    <div class="resize-handle" @mousedown="startResize" />

    <!-- 会话历史 -->
    <div class="session-history" :class="{ 'collapsed': isHistoryCollapsed }">
      <div class="session-history-header" @click="toggleHistoryCollapse">
        <div class="header-left">
          <el-icon class="collapse-icon">
            <ArrowUp v-if="!isHistoryCollapsed" />
            <ArrowDown v-if="isHistoryCollapsed" />
          </el-icon>
          <h4>{{ t('chat.session_history') }}</h4>
        </div>
        <el-button
          v-if="!isHistoryCollapsed"
          text
          size="small"
          @click.stop="loadHistorySessions"
        >
          <el-icon><Refresh /></el-icon>
        </el-button>
      </div>
      <div v-if="!isHistoryCollapsed" class="session-history-items">
        <div
          v-if="historySessions.length === 0"
          class="no-history-tip"
        >
          {{ t('chat.no_history') }}
        </div>
        <div
          v-for="session in historySessions"
          :key="session.sessionId"
          :class="['session-item', { 'active': currentSessionId === session.sessionId }]"
          @click="switchToSession(session.sessionId)"
        >
          <div class="session-info">
            <div class="session-id">{{ formatSessionId(session.sessionId) }}</div>
            <div class="session-time">{{ formatSessionTime(session.timestamp) }}</div>
          </div>
        </div>
      </div>
    </div>
    </div>

    <!-- 邀请智能体对话框 -->
    <el-dialog v-model="inviteDialogVisible" title="邀请智能体" width="500px">
      <el-form>
        <el-form-item label="选择智能体">
          <el-select
            v-model="selectedInviteAgent"
            placeholder="请选择要邀请的智能体"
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
                <AgentIcon
                  :src="getAgentAvatarSrc(agent as any)"
                  :text="getAgentAvatarText(agent as any)"
                  :emoji="getAgentAvatarEmoji(agent as any)"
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
          <el-button @click="inviteDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="confirmInviteAgent" :disabled="!selectedInviteAgent">
            确认邀请
          </el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { InfoFilled, Plus, Refresh, ArrowUp, ArrowDown } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import type { HistoryMessage, Agent } from '@xyxandwxx/api-gateway';
import type { IAgent } from '@xyxandwxx/common';
import AgentIcon from '../../../components/AgentIcon.vue';
import { agentsApi } from '../../../api/index.js';
import { messagesApi } from '../../../api/index.js';
import { useChatStore } from '../../../stores/index.js';

interface Props {
  agents: Agent[];
  currentAgent: string;
  messages: Record<string, HistoryMessage[]>;
  entryAgentName?: string;
  currentSessionId?: string;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  selectAgent: [agent: string];
  inviteAgent: [agentName: string];
  switchSession: [sessionId: string];
}>();

const { t } = useI18n();
const chatStore = useChatStore();

// 邀请智能体对话框状态
const inviteDialogVisible = ref(false);
const selectedInviteAgent = ref<string>('');
const allAvailableAgents = ref<IAgent[]>([]); // 所有可用的智能体列表

// 会话历史
const historySessions = ref<Array<{
  sessionId: string;
  username: string;
  timestamp: number;
}>>([]);

// DOM 引用
const agentListRef = ref<HTMLElement | null>(null);

// 拖拽调整大小相关状态
const agentListHeight = ref(300);
const isResizing = ref(false);
const MIN_AGENT_LIST_HEIGHT = 100;
const MAX_AGENT_LIST_HEIGHT = 600;

// 会话历史折叠状态，默认折叠
const isHistoryCollapsed = ref(true);

/**
 * 过滤后的智能体列表（排除入口智能体，避免重复显示）
 */
const filteredAgents = computed(() => {
  return (props.agents || []).filter(agent => agent && agent.name !== props.entryAgentName);
});

/**
 * 可邀请的智能体列表（排除已经在聊天中的智能体）
 */
const availableAgentsToInvite = computed(() => {
  const currentAgentNames = new Set((props.agents || []).map(a => a.name));
  return allAvailableAgents.value.filter(agent => !currentAgentNames.has(agent.name));
});

// 群聊默认 SVG 图标
const groupChatIconSvg = `<svg viewBox="0 0 1025 1024" xmlns="http://www.w3.org/2000/svg"><path d="M268.8 494.933333c-12.8 0-21.333333-4.266667-29.866667-12.8-8.533333-8.533333-12.8-17.066667-12.8-29.866666 0-12.8 4.266667-21.333333 12.8-29.866667 4.266667-4.266667 8.533333-8.533333 12.8-8.533333 8.533333-4.266667 21.333333-4.266667 34.133334 0 4.266667 0 8.533333 4.266667 12.8 8.533333 8.533333 8.533333 12.8 17.066667 12.8 29.866667 0 12.8-4.266667 21.333333-12.8 29.866666-8.533333 8.533333-21.333333 12.8-29.866667 12.8zM448 494.933333c-4.266667 0-12.8 0-17.066667-4.266666-4.266667-4.266667-8.533333-4.266667-12.8-8.533334-8.533333-8.533333-12.8-17.066667-12.8-29.866666 0-12.8 4.266667-21.333333 12.8-29.866667 17.066667-17.066667 42.666667-17.066667 59.733334 0 8.533333 8.533333 12.8 17.066667 12.8 29.866667 0 12.8-4.266667 21.333333-12.8 29.866666-4.266667 4.266667-8.533333 8.533333-12.8 8.533334s-12.8 4.266667-17.066667 4.266666zM627.2 494.933333c-4.266667 0-12.8 0-17.066667-4.266666-4.266667-4.266667-8.533333-4.266667-12.8-8.533334-8.533333-8.533333-12.8-17.066667-12.8-29.866666 0-12.8 4.266667-21.333333 12.8-29.866667 17.066667-17.066667 42.666667-17.066667 59.733334 0 8.533333 8.533333 12.8 17.066667 12.8 29.866667 0 12.8-4.266667 21.333333-12.8 29.866666-4.266667 4.266667-8.533333 8.533333-12.8 8.533334s-12.8 4.266667-17.066667 4.266666z" fill="currentColor"></path><path d="M972.8 785.066667c34.133333-55.466667 51.2-115.2 51.2-179.2 0-115.2-59.733333-221.866667-157.866667-290.133334h-4.266666c-64-153.6-226.133333-260.266667-418.133334-260.266666C200.533333 51.2 0 230.4 0 452.266667c0 72.533333 17.066667 136.533333 59.733333 196.266666L4.266667 793.6c-4.266667 12.8-4.266667 29.866667 8.533333 42.666667 4.266667 12.8 17.066667 17.066667 29.866667 17.066666h8.533333l196.266667-38.4c17.066667 8.533333 34.133333 12.8 51.2 17.066667 76.8 85.333333 192 136.533333 315.733333 136.533333 64 0 123.733333-12.8 179.2-34.133333l179.2 34.133333h8.533333c12.8 0 25.6-4.266667 34.133334-17.066666 8.533333-12.8 12.8-29.866667 8.533333-42.666667l-51.2-123.733333zM251.733333 729.6h-8.533333l-136.533333 25.6 34.133333-93.866667c4.266667-12.8 4.266667-29.866667-4.266667-38.4-34.133333-55.466667-51.2-110.933333-51.2-170.666666 0-174.933333 162.133333-315.733333 362.666667-315.733334S810.666667 277.333333 810.666667 452.266667 644.266667 768 448 768c-64 0-123.733333-12.8-174.933333-38.4h-21.333334z m635.733334 64l29.866666 76.8-115.2-21.333333c-8.533333 0-17.066667 0-25.6 4.266666-46.933333 21.333333-102.4 34.133333-157.866666 34.133334-51.2 0-102.4-12.8-149.333334-34.133334 234.666667-8.533333 422.4-183.466667 422.4-396.8 29.866667 42.666667 46.933333 93.866667 46.933334 149.333334 0 51.2-17.066667 102.4-51.2 149.333333-4.266667 12.8-4.266667 25.6 0 38.4z" fill="currentColor"></path></svg>`;

// 入口智能体默认 SVG 图标
const entryAgentIconSvg = `<svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg"><path d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64z m0 820c-205.4 0-372-166.6-372-372s166.6-372 372-372 372 166.6 372 372-166.6 372-372 372z" fill="currentColor"/><path d="M512 512m-80 0a80 80 0 1 0 160 0 80 80 0 1 0-160 0Z" fill="currentColor"/><path d="M512 352m-48 0a48 48 0 1 0 96 0 48 48 0 1 0-96 0Z" fill="currentColor"/><path d="M512 672m-48 0a48 48 0 1 0 96 0 48 48 0 1 0-96 0Z" fill="currentColor"/></svg>`;

const selectAgent = (agent: string) => {
  emit('selectAgent', agent);
};

/**
 * 打开邀请智能体对话框
 */
const handleInviteAgent = () => {
  inviteDialogVisible.value = true;
  selectedInviteAgent.value = '';
};

/**
 * 确认邀请智能体
 */
const confirmInviteAgent = () => {
  if (!selectedInviteAgent.value) {
    ElMessage.warning('请选择要邀请的智能体');
    return;
  }

  const agentName = selectedInviteAgent.value;
  emit('inviteAgent', agentName);
  inviteDialogVisible.value = false;
  selectedInviteAgent.value = '';
  ElMessage.success(`已邀请智能体：${agentName}`);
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
    console.error('[AgentList] Failed to load agents:', error);
  }
};

/**
 * 切换会话历史的折叠/展开状态
 */
const toggleHistoryCollapse = () => {
  isHistoryCollapsed.value = !isHistoryCollapsed.value;

  // 如果展开，加载会话历史
  if (!isHistoryCollapsed.value && historySessions.value.length === 0) {
    loadHistorySessions();
  }
};

/**
 * 开始拖动调整对话列表高度
 */
const startResize = () => {
  isResizing.value = true;
  document.body.style.cursor = 'row-resize';
  document.body.style.userSelect = 'none';
};

/**
 * 拖动中调整高度
 */
const onResizeMove = (e: MouseEvent) => {
  if (!isResizing.value || !agentListRef.value) return;
  const containerRect = agentListRef.value.getBoundingClientRect();
  let newHeight = e.clientY - containerRect.top;
  if (newHeight < MIN_AGENT_LIST_HEIGHT) newHeight = MIN_AGENT_LIST_HEIGHT;
  if (newHeight > MAX_AGENT_LIST_HEIGHT) newHeight = MAX_AGENT_LIST_HEIGHT;
  agentListHeight.value = newHeight;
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

onMounted(() => {
  loadAllAgents();
  // 默认折叠，不自动加载会话历史
  // loadHistorySessions();

  // 监听鼠标移动和释放事件
  window.addEventListener('mousemove', onResizeMove);
  window.addEventListener('mouseup', stopResize);
});

onUnmounted(() => {
  // 清理事件监听
  window.removeEventListener('mousemove', onResizeMove);
  window.removeEventListener('mouseup', stopResize);
});

/**
 * 根据名称从 agents 列表中查找智能体
 */
const getAgentByName = (agentName: string): Agent | undefined => {
  return (props.agents || []).find(a => a && a.name === agentName);
};

/**
 * 获取智能体头像图片 URL
 * 如果 agent.avatar 存在且不为空，返回 avatar 作为图片 URL
 */
const getAgentAvatarSrc = (agent: Agent): string => {
  return agent.avatar?.trim() || '';
};

const getAgentAvatarSrcByName = (agentName: string): string => {
  const agent = getAgentByName(agentName);
  return agent ? getAgentAvatarSrc(agent) : '';
};

/**
 * 获取智能体文字头像（取 name 前 2 个字符）
 * 当没有 avatar 图片时返回
 */
const getAgentAvatarText = (agent: Agent): string => {
  if (agent.avatar?.trim()) return '';
  // 取 name 前 2 个字符，如果 name 为空则返回 '?'
  return agent.name?.slice(0, 2) || '?';
};

const getAgentAvatarTextByName = (agentName: string): string => {
  const agent = getAgentByName(agentName);
  if (agent) return getAgentAvatarText(agent);
  return agentName?.slice(0, 2) || '?';
};

/**
 * 获取智能体 emoji 头像
 * 当既没有 avatar 也没有 name 时作为后备
 */
const getAgentAvatarEmoji = (agent: Agent): string => {
  if (agent.avatar?.trim() || agent.name?.trim()) return '';
  return '🤖';
};

const getAgentAvatarEmojiByName = (agentName: string): string => {
  const agent = getAgentByName(agentName);
  if (agent) return getAgentAvatarEmoji(agent);
  return agentName?.trim() ? '' : '🤖';
};

/**
 * 获取智能体 SVG 头像
 * 当没有任何头像信息时，入口智能体使用默认 SVG
 */
const getAgentAvatarSvgByName = (agentName: string): string => {
  const agent = getAgentByName(agentName);
  if (agent?.avatar?.trim() || agent?.name?.trim() || agentName?.trim()) {
    return '';
  }
  return entryAgentIconSvg;
};

/**
 * 获取最新消息摘要
 */
const getLatestMessage = (agent: string): string => {
  if (agent === 'group-chat') {
    // 群聊：获取所有消息的最新一条
    let latestMsg: HistoryMessage | null = null;
    let latestTime = 0;

    for (const agentName in props.messages) {
      const agentMessages = props.messages[agentName];
      if (agentMessages.length > 0) {
        const lastMsg = agentMessages[agentMessages.length - 1];
        const msgTime = lastMsg.timestamp;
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
        const msgTime = lastMsg.timestamp;
        if (msgTime > latestTime) {
          latestTime = msgTime;
        }
      }
    }

    if (latestTime > 0) {
      return formatTime(latestTime);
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
const formatTime = (timestamp: number | string): string => {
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

/**
 * 加载用户的会话历史
 */
const loadHistorySessions = async () => {
  try {
    const response = await messagesApi.getHistorySessions();
    if (response.success && response.data) {
      historySessions.value = response.data;
    } else {
      console.warn('[AgentList] Failed to load history sessions:', response.message);
      if (response.message) {
        ElMessage.warning(t('chat.load_history_failed') + ': ' + response.message);
      }
    }
  } catch (error) {
    console.error('[AgentList] Failed to load history sessions:', error);
    ElMessage.error(t('chat.load_history_failed'));
  }
};

/**
 * 切换到指定的历史会话
 */
const switchToSession = async (targetSessionId: string) => {
  if (targetSessionId === props.currentSessionId) {
    // 已经是当前会话，不需要切换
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
      // 更新 chatStore 的 sessionId，使当前会话高亮显示
      chatStore.sessionId = targetSessionId;

      ElMessage.success(t('chat.switch_session_success'));
      emit('switchSession', targetSessionId);
    } else {
      ElMessage.warning(t('chat.switch_session_failed') + ': ' + (response.message || ''));
    }
  } catch (error) {
    console.error('[AgentList] 切换会话失败:', error);
    ElMessage.error(t('chat.switch_session_failed'));
  }
};

/**
 * 格式化 sessionId 显示（只显示时间戳部分）
 */
const formatSessionId = (sessionId: string): string => {
  const match = sessionId.match(/^(.+?)(\d+)$/);
  if (match) {
    const timestamp = parseInt(match[2]);
    const date = new Date(timestamp);
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
  return sessionId;
};

/**
 * 格式化会话时间
 */
const formatSessionTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const diffDays = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return '今天 ' + date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  } else if (diffDays === 1) {
    return '昨天 ' + date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  } else if (diffDays < 7) {
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    return '周' + weekdays[date.getDay()] + ' ' + date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  } else {
    return date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }) + ' ' +
           date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  }
};
</script>

<style scoped>
.agent-list {
  width: 100%;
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
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.agent-list-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  flex: 1;
}

.agent-list-content {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: 0; /* 确保 flex 子元素可以正确收缩 */
}

.agent-list-items {
  overflow-y: auto;
  min-height: 0; /* 确保 flex 子元素可以正确收缩 */
}

/* 当历史会话折叠时，智能体列表占据所有剩余空间 */
.session-history.collapsed ~ .agent-list-content .agent-list-items {
  flex: 1;
}

/* 当历史会话展开时，智能体列表使用固定高度 */
.agent-list-content .agent-list-items {
  flex-shrink: 0;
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

.no-agent-tip {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.5;
  background-color: var(--el-fill-color-lighter);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.no-agent-tip .el-icon {
  font-size: 16px;
  flex-shrink: 0;
}

/* 拖拽分隔条 */
.resize-handle {
  height: 6px;
  width: 100%;
  cursor: row-resize;
  background-color: var(--el-fill-color-darker);
  border-top: 1px solid var(--el-border-color);
  border-bottom: 1px solid var(--el-border-color);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color 0.2s ease;
}

.resize-handle::before {
  content: '';
  height: 2px;
  width: 24px;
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
  opacity: 1;
}

/* 会话历史 */
.session-history {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 0; /* 确保可以收缩 */
}

.session-history.collapsed {
  flex: 0 0 auto; /* 折叠时不占据剩余空间，只显示标题栏 */
}

.session-history-header {
  padding: 16px 20px;
  border-top: 1px solid var(--el-border-color);
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color 0.2s ease;
  user-select: none;
}

.session-history-header:hover {
  background-color: var(--el-fill-color-light);
}

.session-history.collapsed .session-history-header {
  border-bottom: none;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.collapse-icon {
  font-size: 16px;
  color: var(--el-text-color-secondary);
  transition: transform 0.2s ease;
}

.session-history-header h4 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.session-history-items {
  flex: 1;
  overflow-y: auto;
  border-bottom: 1px solid var(--el-border-color);
}

.session-item {
  padding: 12px 20px;
  cursor: pointer;
  transition: all 0.2s ease;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.session-item:hover {
  background-color: var(--el-fill-color-light);
}

.session-item.active {
  background-color: var(--el-color-primary-light-9);
  border-left: 3px solid var(--el-color-primary);
  padding-left: 17px;
}

.session-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.session-id {
  font-size: 14px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.session-item.active .session-id {
  color: var(--el-color-primary);
}

.session-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.session-item.active .session-time {
  color: var(--el-color-primary);
}

.no-history-tip {
  padding: 16px 20px;
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
</style>
