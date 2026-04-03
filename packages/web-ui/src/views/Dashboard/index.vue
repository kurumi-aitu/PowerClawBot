<template>
  <div class="dashboard-container">
    <div class="dashboard-header">
      <div>
        <h2>{{ t('dashboard.title') }}</h2>
        <p class="subtitle">{{ t('dashboard.subtitle') }}</p>
      </div>
      <el-button @click="loadData" :loading="loading">
        <el-icon><Refresh /></el-icon>
        {{ t('common.refresh') }}
      </el-button>
    </div>

    <el-skeleton :loading="loading" animated :count="3">
      <template #default>
        <div v-if="sessionData" class="dashboard-content">
          <!-- 总体统计卡片 -->
          <div class="stats-cards">
            <el-card class="stat-card">
              <div class="stat-content">
                <div class="stat-icon">📊</div>
                <div class="stat-info">
                  <div class="stat-label">{{ t('dashboard.total_tokens') }}</div>
                  <div class="stat-value">{{ formatNumber(totalTokens) }}</div>
                </div>
              </div>
            </el-card>

            <el-card class="stat-card">
              <div class="stat-content">
                <div class="stat-icon">⏱️</div>
                <div class="stat-info">
                  <div class="stat-label">{{ t('dashboard.start_time') }}</div>
                  <div class="stat-value">{{ formatTime(sessionData.startTime) }}</div>
                </div>
              </div>
            </el-card>

            <el-card class="stat-card">
              <div class="stat-content">
                <div class="stat-icon">📁</div>
                <div class="stat-info">
                  <div class="stat-label">{{ t('dashboard.workspace_dir') }}</div>
                  <div class="stat-value workspace-path">{{ sessionData.workspaceDir || '-' }}</div>
                </div>
              </div>
            </el-card>

            <el-card class="stat-card">
              <div class="stat-content">
                <div class="stat-icon">🤖</div>
                <div class="stat-info">
                  <div class="stat-label">{{ t('dashboard.agent_count') }}</div>
                  <div class="stat-value">{{ sessionData.agentContexts?.length || 0 }}</div>
                </div>
              </div>
            </el-card>
          </div>

          <!-- 使用模型列表 -->
          <el-card v-if="sessionData.useModels && sessionData.useModels.length > 0" class="models-card">
            <template #header>
              <div class="card-header">
                <span class="card-title">{{ t('dashboard.models_used') }}</span>
              </div>
            </template>
            <el-table :data="sessionData.useModels" style="width: 100%">
              <el-table-column prop="id" :label="t('dashboard.model_id')" />
              <el-table-column prop="temperature" :label="t('dashboard.temperature')">
                <template #default="scope">
                  {{ scope.row.temperature ?? '-' }}
                </template>
              </el-table-column>
            </el-table>
          </el-card>

          <!-- Agent 消耗情况 -->
          <el-card class="agents-card">
            <template #header>
              <div class="card-header">
                <span class="card-title">{{ t('dashboard.agent_consumption') }}</span>
              </div>
            </template>
            <el-collapse v-if="sessionData.agentContexts && sessionData.agentContexts.length > 0">
              <el-collapse-item
                v-for="(agentCtx, index) in sessionData.agentContexts"
                :key="index"
                :name="index"
              >
                <template #title>
                  <div class="agent-title">
                    <span class="agent-name">{{ agentCtx.agent?.name || t('dashboard.unknown_agent') }}</span>
                    <el-tag type="info" size="small">
                      {{ formatNumber(agentCtx.tokensUsage?.totalTokens || 0) }} tokens
                    </el-tag>
                  </div>
                </template>
                <div class="agent-details">
                  <div v-if="agentCtx.agent?.describe" class="agent-describe">
                    {{ agentCtx.agent.describe }}
                  </div>
                  <el-descriptions :column="2" border>
                    <el-descriptions-item :label="t('dashboard.messages_count')">
                      {{ agentCtx.messagesCount }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('dashboard.prompt_tokens')">
                      {{ formatNumber(agentCtx.tokensUsage?.promptTokens || 0) }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('dashboard.completion_tokens')">
                      {{ formatNumber(agentCtx.tokensUsage?.completionTokens || 0) }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('dashboard.total_tokens')">
                      {{ formatNumber(agentCtx.tokensUsage?.totalTokens || 0) }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('dashboard.start_time')" v-if="agentCtx.startTime">
                      {{ formatTime(agentCtx.startTime) }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('dashboard.end_time')" v-if="agentCtx.endTime">
                      {{ formatTime(agentCtx.endTime) }}
                    </el-descriptions-item>
                  </el-descriptions>
                  <div v-if="agentCtx.useModels && agentCtx.useModels.length > 0" class="agent-models">
                    <div class="models-label">{{ t('dashboard.used_models') }}:</div>
                    <el-tag
                      v-for="(model, idx) in agentCtx.useModels"
                      :key="idx"
                      size="small"
                      class="model-tag"
                    >
                      {{ model.id }} (T: {{ model.temperature ?? '-' }})
                    </el-tag>
                  </div>
                </div>
              </el-collapse-item>
            </el-collapse>
            <el-empty v-else :description="t('dashboard.no_agents')" />
          </el-card>
        </div>
        <el-empty v-else :description="t('dashboard.no_session')" />
      </template>
    </el-skeleton>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useChatStore, type SessionOverview } from '../../stores/chat';
import { ElMessage } from 'element-plus';
import { Refresh } from '@element-plus/icons-vue';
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

// 监听连接状态变化 - 仅在首次连接且没有数据时自动加载
watch(isConnected, (connected, wasConnected) => {
  // 从断开到连接，且当前没有数据时，才自动加载
  if (connected && !wasConnected && !sessionData.value) {
    loadData();
  }
});

onMounted(() => {
  // 初始化时：已连接且没有数据，才加载
  if (isConnected.value && !sessionData.value) {
    loadData();
  }
});

// 刷新按钮 - 主动更新数据（强制刷新）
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
  padding: 24px;
  height: 100%;
  overflow-y: auto;
}

.dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 24px;
}

.dashboard-header h2 {
  margin: 0 0 8px 0;
  font-size: 24px;
  font-weight: 600;
}

.subtitle {
  margin: 0;
  font-size: 14px;
  color: var(--el-text-color-secondary);
}

.dashboard-content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* 统计卡片 */
.stats-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 20px;
}

.stat-card {
  cursor: default;
  transition: all 0.3s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.stat-content {
  display: flex;
  align-items: center;
  gap: 16px;
}

.stat-icon {
  font-size: 32px;
  line-height: 1;
}

.stat-info {
  flex: 1;
}

.stat-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-bottom: 4px;
}

.stat-value {
  font-size: 20px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.workspace-path {
  font-size: 14px;
  word-break: break-all;
}

/* 模型卡片 */
.models-card,
.agents-card {
  margin-top: 20px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.card-title {
  font-size: 16px;
  font-weight: 600;
}

/* Agent 详情 */
.agent-title {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-right: 20px;
}

.agent-name {
  font-size: 15px;
  font-weight: 500;
}

.agent-details {
  padding: 16px;
  background-color: var(--el-fill-color-lighter);
  border-radius: 4px;
}

.agent-describe {
  margin-bottom: 16px;
  padding: 12px;
  background-color: var(--el-bg-color);
  border-radius: 4px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.agent-models {
  margin-top: 16px;
}

.models-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-bottom: 8px;
}

.model-tag {
  margin-right: 8px;
  margin-bottom: 8px;
}
</style>
