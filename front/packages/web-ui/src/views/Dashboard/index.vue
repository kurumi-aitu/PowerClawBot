<template>
  <div class="dashboard-container">
    <!-- 头部 -->
    <div class="dashboard-header">
      <div class="header-left">
        <h1 class="dashboard-title">{{ t('dashboard.title') }}</h1>
        <p class="dashboard-subtitle">{{ t('dashboard.subtitle') }}</p>
      </div>
      <div class="header-right">
        <div class="connection-status" :class="{ connected: isConnected }">
          <span class="status-dot"></span>
          <span class="status-text">{{ isConnected ? t('dashboard.connected') : t('dashboard.disconnected') }}</span>
        </div>
        <el-button class="refresh-btn" @click="loadData" :loading="loading" type="primary" :icon="Refresh">
          {{ t('common.refresh') }}
        </el-button>
      </div>
    </div>

    <!-- 数据大屏内容 -->
    <div v-if="loading && !sessionData" class="loading-container">
      <el-skeleton animated :rows="5" />
    </div>

    <div v-else-if="sessionData" class="dashboard-content">
      <!-- 核心指标卡片 -->
      <div class="metrics-grid">
        <!-- 运行时间 -->
        <div class="metric-card time-card">
          <div class="metric-icon">
            <el-icon><Clock /></el-icon>
          </div>
          <div class="metric-info">
            <div class="metric-label">{{ t('dashboard.session_duration') }}</div>
            <div class="metric-value">{{ sessionDuration }}</div>
            <div class="metric-detail">{{ t('dashboard.started_at') }}: {{ formatTime(sessionData.startTime) }}</div>
          </div>
        </div>

        <!-- Token 消耗 -->
        <div class="metric-card tokens-card">
          <div class="metric-icon">
            <el-icon><Coin /></el-icon>
          </div>
          <div class="metric-info">
            <div class="metric-label">{{ t('dashboard.total_tokens') }}</div>
            <div class="metric-value">{{ formatNumber(totalTokens) }}</div>
            <div class="metric-detail">
              <span class="token-pill prompt">{{ t('dashboard.prompt') }}: {{ formatNumber(totalPromptTokens) }}</span>
              <span class="token-pill completion">{{ t('dashboard.completion') }}: {{ formatNumber(totalCompletionTokens) }}</span>
            </div>
          </div>
        </div>

        <!-- Agent 数量 -->
        <div class="metric-card agents-card">
          <div class="metric-icon">
            <el-icon><UserFilled /></el-icon>
          </div>
          <div class="metric-info">
            <div class="metric-label">{{ t('dashboard.agent_count') }}</div>
            <div class="metric-value">{{ sessionData.agentContexts?.length || 0 }}</div>
            <div class="metric-detail">{{ t('dashboard.active_agents') }}</div>
          </div>
        </div>

        <!-- 消息数量 -->
        <div class="metric-card messages-card">
          <div class="metric-icon">
            <el-icon><ChatDotRound /></el-icon>
          </div>
          <div class="metric-info">
            <div class="metric-label">{{ t('dashboard.messages_count') }}</div>
            <div class="metric-value">{{ formatNumber(totalMessages) }}</div>
            <div class="metric-detail">{{ t('dashboard.total_messages') }}</div>
          </div>
        </div>

        <!-- 工具调用统计 -->
        <div class="metric-card tools-card">
          <div class="metric-icon">
            <el-icon><Tools /></el-icon>
          </div>
          <div class="metric-info">
            <div class="metric-label">{{ t('dashboard.tool_calls') }}</div>
            <div class="metric-value">{{ formatNumber(totalToolCalls) }}</div>
            <div class="metric-detail">
              <span class="token-pill prompt">{{ t('dashboard.success') }}: {{ formatNumber(totalToolSuccess) }}</span>
              <span class="token-pill completion">{{ t('dashboard.fail') }}: {{ formatNumber(totalToolFail) }}</span>
            </div>
          </div>
        </div>

        <!-- 技能调用统计 -->
        <div class="metric-card skills-card">
          <div class="metric-icon">
            <el-icon><MagicStick /></el-icon>
          </div>
          <div class="metric-info">
            <div class="metric-label">{{ t('dashboard.skill_calls') }}</div>
            <div class="metric-value">{{ formatNumber(totalSkillCalls) }}</div>
            <div class="metric-detail">
              <span class="token-pill prompt">{{ t('dashboard.success') }}: {{ formatNumber(totalSkillSuccess) }}</span>
              <span class="token-pill completion">{{ t('dashboard.fail') }}: {{ formatNumber(totalSkillFail) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 模型使用情况 -->
      <div class="models-section" v-if="allModels.length > 0">
        <div class="section-header">
          <h3 class="section-title">
            <el-icon><Cpu /></el-icon>
            {{ t('dashboard.models_used') }}
          </h3>
          <span class="section-count">{{ allModels.length }} {{ t('dashboard.models') }}</span>
        </div>
        <div class="models-grid">
          <div
            v-for="(model, index) in allModels"
            :key="index"
            class="model-item"
            :style="{ '--model-color': getModelColor(index) }"
          >
            <div class="model-header">
              <span class="model-name">{{ model.id }}</span>
              <span class="model-temp">T: {{ model.temperature ?? '-' }}</span>
            </div>
            <div class="model-progress">
              <div class="progress-bar">
                <div class="progress-fill" :style="{ width: getModelUsagePercent(model.tokens) + '%' }"></div>
              </div>
              <span class="progress-value">{{ formatNumber(model.tokens || 0) }} tokens</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Agent 详情列表 -->
      <div class="agents-section" v-if="sessionData.agentContexts && sessionData.agentContexts.length > 0">
        <div class="section-header">
          <h3 class="section-title">
            <el-icon><User /></el-icon>
            {{ t('dashboard.agent_consumption') }}
          </h3>
        </div>
        <div class="agents-list">
          <div
            v-for="(agentCtx, index) in sessionData.agentContexts"
            :key="index"
            class="agent-item"
          >
            <div class="agent-main">
              <div class="agent-avatar" :style="{ background: getAgentColor(index) }">
                {{ getAgentInitials(agentCtx.agent?.name) }}
              </div>
              <div class="agent-content">
                <div class="agent-header">
                  <span class="agent-name">{{ agentCtx.agent?.name || t('dashboard.unknown_agent') }}</span>
                  <el-tag size="small" type="info" effect="dark">
                    {{ formatNumber(agentCtx.tokensUsage?.totalTokens || 0) }} tokens
                  </el-tag>
                </div>
                <div v-if="agentCtx.agent?.describe" class="agent-desc">
                  {{ agentCtx.agent.describe }}
                </div>
                <div class="agent-stats">
                  <span class="stat-item">
                    <el-icon><ChatLineRound /></el-icon>
                    {{ agentCtx.messagesCount }} {{ t('dashboard.messages') }}
                  </span>
                  <span class="stat-item">
                    <el-icon><ArrowUp /></el-icon>
                    {{ formatNumber(agentCtx.tokensUsage?.promptTokens || 0) }} {{ t('dashboard.prompt_short') }}
                  </span>
                  <span class="stat-item">
                    <el-icon><ArrowDown /></el-icon>
                    {{ formatNumber(agentCtx.tokensUsage?.completionTokens || 0) }} {{ t('dashboard.completion_short') }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <el-empty v-else :description="t('dashboard.no_session')" class="empty-state" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useChatStore } from '../../stores/index.js';
import { messagesApi } from '@xyxandwxx/api-gateway/api';
import { ElMessage } from 'element-plus';
import {
  Refresh,
  Clock,
  Coin,
  UserFilled,
  ChatDotRound,
  Cpu,
  User,
  ChatLineRound,
  ArrowUp,
  ArrowDown,
  Tools,
  MagicStick
} from '@element-plus/icons-vue';
import { storeToRefs } from 'pinia';

const { t } = useI18n();
const chatStore = useChatStore();

// 从 store 获取响应式数据
const { isConnected } = storeToRefs(chatStore);

// 本地状态
const loading = ref(false);
const sessionOverview = ref<any>(null);
const sessionData = computed(() => sessionOverview.value);

// 计算总 tokens
const totalTokens = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum: number, agent: any) => {
    return sum + (agent.tokensUsage?.totalTokens || 0);
  }, 0);
});

// 计算 prompt tokens
const totalPromptTokens = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum: number, agent: any) => {
    return sum + (agent.tokensUsage?.promptTokens || 0);
  }, 0);
});

// 计算 completion tokens
const totalCompletionTokens = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum: number, agent: any) => {
    return sum + (agent.tokensUsage?.completionTokens || 0);
  }, 0);
});

// 计算总消息数
const totalMessages = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum: number, agent: any) => {
    return sum + (agent.messagesCount || 0);
  }, 0);
});

// 计算总工具调用次数
const totalToolCalls = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum: number, agent: any) => {
    return sum + (agent.toolUsage?.totals || 0);
  }, 0);
});

// 计算工具调用成功次数
const totalToolSuccess = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum: number, agent: any) => {
    if (!agent.toolUsage?.success) return sum;
    return sum + (Object.values(agent.toolUsage.success) as number[]).reduce((a: number, b: number) => a + b, 0);
  }, 0);
});

// 计算工具调用失败次数
const totalToolFail = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum: number, agent: any) => {
    if (!agent.toolUsage?.fail) return sum;
    return sum + (Object.values(agent.toolUsage.fail) as number[]).reduce((a: number, b: number) => a + b, 0);
  }, 0);
});

// 计算总技能调用次数
const totalSkillCalls = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum: number, agent: any) => {
    return sum + (agent.skillUsage?.totals || 0);
  }, 0);
});

// 计算技能调用成功次数
const totalSkillSuccess = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum: number, agent: any) => {
    if (!agent.skillUsage?.success) return sum;
    return sum + (Object.values(agent.skillUsage.success) as number[]).reduce((a: number, b: number) => a + b, 0);
  }, 0);
});

// 计算技能调用失败次数
const totalSkillFail = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum: number, agent: any) => {
    if (!agent.skillUsage?.fail) return sum;
    return sum + (Object.values(agent.skillUsage.fail) as number[]).reduce((a: number, b: number) => a + b, 0);
  }, 0);
});

// 计算会话持续时间
const sessionDuration = computed(() => {
  if (!sessionData.value?.startTime) return '-';
  const start = sessionData.value.startTime;
  const end = sessionData.value.endTime || Date.now();
  const duration = end - start;

  const hours = Math.floor(duration / (1000 * 60 * 60));
  const minutes = Math.floor((duration % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((duration % (1000 * 60)) / 1000);

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  } else {
    return `${seconds}s`;
  }
});

// 获取所有模型（从 usedModels 获取实际使用统计）
const allModels = computed(() => {
  if (!sessionData.value?.usedModels) return [];

  return sessionData.value.usedModels.map((model: any) => ({
    id: model.modelId,
    tokens: model.tokensUsage.totalTokens,
    promptTokens: model.tokensUsage.promptTokens,
    completionTokens: model.tokensUsage.completionTokens,
    temperature: undefined // 新的 usedModels 不包含 temperature 信息
  }));
});

// 颜色数组
const colors = [
  '#409EFF', '#67C23A', '#E6A23C', '#F56C6C', '#909399',
  '#00CED1', '#FF69B4', '#9370DB', '#20B2AA', '#F4A460'
];

const getModelColor = (index: number | string) => colors[(index as number) % colors.length];
const getAgentColor = (index: number | string) => {
  const hue = ((index as number) * 137) % 360;
  return `linear-gradient(135deg, hsl(${hue}, 70%, 60%), hsl(${hue}, 70%, 45%))`;
};

const getAgentInitials = (name?: string) => {
  if (!name) return '?';
  return name.slice(0, 2).toUpperCase();
};

const getModelUsagePercent = (tokens?: number) => {
  if (!tokens || totalTokens.value === 0) return 0;
  return Math.min((tokens / totalTokens.value) * 100, 100);
};

// 监听连接状态变化 - 仅在首次连接且没有数据时自动加载
watch(isConnected, (connected, wasConnected) => {
  if (connected && !wasConnected && !sessionData.value) {
    loadData();
  }
});

onMounted(() => {
  if (isConnected.value && !sessionData.value) {
    loadData();
  }
});

// 刷新按钮 - 主动更新数据
const loadData = async () => {
  if (!isConnected.value || !chatStore.sessionId) {
    console.warn('[Dashboard] Not connected or no session, skipping data load');
    return;
  }

  loading.value = true;
  try {
    const result = await messagesApi.getSessionOverview(chatStore.sessionId);
    if (result.success) {
      sessionOverview.value = result.data || null;
    } else {
      ElMessage.error(t('common.error'));
    }
  } catch (error) {
    console.error('[Dashboard] Failed to load session overview:', error);
    ElMessage.error(t('common.error'));
  } finally {
    loading.value = false;
  }
};

const formatNumber = (num: number): string => {
  return num.toLocaleString();
};

const formatTime = (timestamp: number | string): string => {
  if (!timestamp) return '-';
  return new Date(timestamp).toLocaleString();
};
</script>

<style scoped>
.dashboard-container {
  height: 100%;
  padding: 24px;
  overflow-y: auto;
}

/* 头部 */
.dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 32px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--el-border-color);
}

.header-left {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dashboard-title {
  font-size: 32px;
  font-weight: 700;
  margin: 0;
  color: var(--el-text-color-primary);
}

.dashboard-subtitle {
  font-size: 14px;
  color: var(--el-text-color-secondary);
  margin: 0;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.connection-status {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  background: var(--el-color-danger-light-9);
  border: 1px solid var(--el-color-danger-light-7);
  border-radius: 20px;
  font-size: 13px;
  color: var(--el-color-danger);
  transition: all 0.3s;
}

.connection-status.connected {
  background: var(--el-color-success-light-9);
  border-color: var(--el-color-success-light-7);
  color: var(--el-color-success);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

/* 核心指标网格 */
.metrics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 24px;
  margin-bottom: 32px;
}

.metric-card {
  display: flex;
  align-items: flex-start;
  gap: 20px;
  padding: 24px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 16px;
  box-shadow: var(--el-box-shadow-lighter);
  transition: all 0.3s ease;
}

.metric-card:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow);
  border-color: var(--el-border-color-darker);
}

.metric-icon {
  width: 56px;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  font-size: 28px;
  flex-shrink: 0;
}

.time-card .metric-icon {
  background: linear-gradient(135deg, rgba(64, 158, 255, 0.2), rgba(64, 158, 255, 0.1));
  color: #409eff;
}

.tokens-card .metric-icon {
  background: linear-gradient(135deg, rgba(230, 162, 60, 0.2), rgba(230, 162, 60, 0.1));
  color: #e6a23c;
}

.agents-card .metric-icon {
  background: linear-gradient(135deg, rgba(103, 194, 58, 0.2), rgba(103, 194, 58, 0.1));
  color: #67c23a;
}

.messages-card .metric-icon {
  background: linear-gradient(135deg, rgba(144, 147, 153, 0.2), rgba(144, 147, 153, 0.1));
  color: #909399;
}

.tools-card .metric-icon {
  background: linear-gradient(135deg, rgba(230, 126, 34, 0.2), rgba(230, 126, 34, 0.1));
  color: #e67e22;
}

.skills-card .metric-icon {
  background: linear-gradient(135deg, rgba(155, 89, 182, 0.2), rgba(155, 89, 182, 0.1));
  color: #9b59b6;
}

.metric-info {
  flex: 1;
  min-width: 0;
}

.metric-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-transform: uppercase;
  letter-spacing: 1px;
  margin-bottom: 8px;
}

.metric-value {
  font-size: 36px;
  font-weight: 700;
  color: var(--el-text-color-primary);
  margin-bottom: 12px;
  line-height: 1;
}

.metric-detail {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.token-pill {
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
}

.token-pill.prompt {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.token-pill.completion {
  background: var(--el-color-success-light-9);
  color: var(--el-color-success);
}

/* 分区头部 */
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 18px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin: 0;
}

.section-title .el-icon {
  color: var(--el-color-primary);
}

.section-count {
  padding: 4px 12px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  border-radius: 12px;
  font-size: 13px;
  font-weight: 500;
}

/* 模型区域 */
.models-section {
  margin-bottom: 32px;
}

.models-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.model-item {
  padding: 20px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-left: 4px solid var(--model-color, var(--el-color-primary));
  border-radius: 12px;
  box-shadow: var(--el-box-shadow-lighter);
  transition: all 0.3s ease;
}

.model-item:hover {
  transform: translateX(4px);
  box-shadow: var(--el-box-shadow);
}

.model-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.model-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.model-temp {
  padding: 2px 8px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.model-progress {
  display: flex;
  align-items: center;
  gap: 12px;
}

.progress-bar {
  flex: 1;
  height: 6px;
  background: var(--el-fill-color);
  border-radius: 3px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--model-color, var(--el-color-primary));
  border-radius: 3px;
  transition: width 0.5s ease;
}

.progress-value {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  min-width: 80px;
  text-align: right;
}

/* Agent 区域 */
.agents-section {
  margin-bottom: 24px;
}

.agents-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.agent-item {
  padding: 20px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 12px;
  box-shadow: var(--el-box-shadow-lighter);
  transition: all 0.3s ease;
}

.agent-item:hover {
  box-shadow: var(--el-box-shadow);
}

.agent-main {
  display: flex;
  gap: 16px;
}

.agent-avatar {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 700;
  color: white;
  flex-shrink: 0;
}

.agent-content {
  flex: 1;
  min-width: 0;
}

.agent-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.agent-name {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.agent-desc {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-bottom: 12px;
  line-height: 1.5;
}

.agent-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.stat-item .el-icon {
  font-size: 14px;
}

/* 空状态 */
.empty-state {
  padding: 60px 20px;
  background: var(--el-fill-color-light);
  border-radius: 16px;
  border: 1px dashed var(--el-border-color);
}

.loading-container {
  padding: 40px;
  background: var(--el-fill-color-light);
  border-radius: 16px;
}
</style>
