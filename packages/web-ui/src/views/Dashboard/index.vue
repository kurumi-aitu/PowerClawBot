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
import { useChatStore } from '../../stores/chat';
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
  ArrowDown
} from '@element-plus/icons-vue';
import { storeToRefs } from 'pinia';

const { t } = useI18n();
const chatStore = useChatStore();

// 从 store 获取响应式数据
const { sessionOverview, sessionOverviewLoading, isConnected } = storeToRefs(chatStore);

// 本地状态
const loading = computed(() => sessionOverviewLoading.value);
const sessionData = computed(() => sessionOverview.value);

// 计算总 tokens
const totalTokens = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum, agent) => {
    return sum + (agent.tokensUsage?.totalTokens || 0);
  }, 0);
});

// 计算 prompt tokens
const totalPromptTokens = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum, agent) => {
    return sum + (agent.tokensUsage?.promptTokens || 0);
  }, 0);
});

// 计算 completion tokens
const totalCompletionTokens = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum, agent) => {
    return sum + (agent.tokensUsage?.completionTokens || 0);
  }, 0);
});

// 计算总消息数
const totalMessages = computed(() => {
  if (!sessionData.value?.agentContexts) return 0;
  return sessionData.value.agentContexts.reduce((sum, agent) => {
    return sum + (agent.messagesCount || 0);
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

// 获取所有模型（去重）
const allModels = computed(() => {
  if (!sessionData.value) return [];

  const models = new Map();

  // 从全局模型列表获取
  sessionData.value.useModels?.forEach(model => {
    models.set(model.id, { ...model, tokens: 0 });
  });

  // 从 agent 使用的模型统计 token
  sessionData.value.agentContexts?.forEach(agent => {
    agent.useModels?.forEach(model => {
      if (models.has(model.id)) {
        const existing = models.get(model.id);
        existing.tokens = (existing.tokens || 0) + (agent.tokensUsage?.totalTokens || 0);
      } else {
        models.set(model.id, { ...model, tokens: agent.tokensUsage?.totalTokens || 0 });
      }
    });
  });

  return Array.from(models.values());
});

// 颜色数组
const colors = [
  '#409EFF', '#67C23A', '#E6A23C', '#F56C6C', '#909399',
  '#00CED1', '#FF69B4', '#9370DB', '#20B2AA', '#F4A460'
];

const getModelColor = (index: number) => colors[index % colors.length];
const getAgentColor = (index: number) => {
  const hue = (index * 137) % 360;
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
  if (!isConnected.value) {
    console.warn('[Dashboard] Not connected, skipping data load');
    return;
  }

  const success = await chatStore.fetchSessionOverview();
  if (!success) {
    ElMessage.error(t('common.error'));
  }
};

const formatNumber = (num: number): string => {
  return num.toLocaleString();
};

const formatTime = (timestamp: number): string => {
  if (!timestamp) return '-';
  return new Date(timestamp).toLocaleString();
};
</script>

<style scoped>
.dashboard-container {
  height: 100%;
  padding: 24px;
  background: linear-gradient(135deg, #0f1419 0%, #1a1f2e 50%, #0d1117 100%);
  color: #e6edf3;
  overflow-y: auto;
}

/* 头部 */
.dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 32px;
  padding-bottom: 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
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
  background: linear-gradient(90deg, #58a6ff, #7ee787);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.dashboard-subtitle {
  font-size: 14px;
  color: #8b949e;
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
  background: rgba(245, 108, 108, 0.2);
  border: 1px solid rgba(245, 108, 108, 0.3);
  border-radius: 20px;
  font-size: 13px;
  color: #f56c6c;
  transition: all 0.3s;
}

.connection-status.connected {
  background: rgba(103, 194, 58, 0.2);
  border-color: rgba(103, 194, 58, 0.3);
  color: #67c23a;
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

.refresh-btn {
  background: linear-gradient(135deg, #238636, #2ea043);
  border: none;
}

.refresh-btn:hover {
  background: linear-gradient(135deg, #2ea043, #3fb950);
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
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0.02) 100%);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  backdrop-filter: blur(10px);
  transition: all 0.3s ease;
}

.metric-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
  border-color: rgba(255, 255, 255, 0.2);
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

.metric-info {
  flex: 1;
  min-width: 0;
}

.metric-label {
  font-size: 13px;
  color: #8b949e;
  text-transform: uppercase;
  letter-spacing: 1px;
  margin-bottom: 8px;
}

.metric-value {
  font-size: 36px;
  font-weight: 700;
  color: #e6edf3;
  margin-bottom: 12px;
  line-height: 1;
}

.metric-detail {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  font-size: 13px;
  color: #8b949e;
}

.token-pill {
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
}

.token-pill.prompt {
  background: rgba(64, 158, 255, 0.2);
  color: #409eff;
}

.token-pill.completion {
  background: rgba(103, 194, 58, 0.2);
  color: #67c23a;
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
  color: #e6edf3;
  margin: 0;
}

.section-title .el-icon {
  color: #58a6ff;
}

.section-count {
  padding: 4px 12px;
  background: rgba(88, 166, 255, 0.15);
  color: #58a6ff;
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
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0.02) 100%);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-left: 4px solid var(--model-color, #409eff);
  border-radius: 12px;
  transition: all 0.3s ease;
}

.model-item:hover {
  transform: translateX(4px);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.03) 100%);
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
  color: #e6edf3;
}

.model-temp {
  padding: 2px 8px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  font-size: 12px;
  color: #8b949e;
}

.model-progress {
  display: flex;
  align-items: center;
  gap: 12px;
}

.progress-bar {
  flex: 1;
  height: 6px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--model-color, #409eff), rgba(255, 255, 255, 0.3));
  border-radius: 3px;
  transition: width 0.5s ease;
}

.progress-value {
  font-size: 12px;
  color: #8b949e;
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
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0.02) 100%);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  transition: all 0.3s ease;
}

.agent-item:hover {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.03) 100%);
  border-color: rgba(255, 255, 255, 0.15);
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
  color: #e6edf3;
}

.agent-desc {
  font-size: 13px;
  color: #8b949e;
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
  color: #8b949e;
}

.stat-item .el-icon {
  font-size: 14px;
}

/* 空状态 */
.empty-state {
  padding: 60px 20px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.03) 0%, rgba(255, 255, 255, 0.01) 100%);
  border-radius: 16px;
  border: 1px dashed rgba(255, 255, 255, 0.1);
}

.loading-container {
  padding: 40px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.03) 0%, rgba(255, 255, 255, 0.01) 100%);
  border-radius: 16px;
}
</style>
