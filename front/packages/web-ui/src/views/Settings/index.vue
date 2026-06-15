<template>
  <div class="settings-container">
    <div class="settings-header">
      <div>
        <h2>{{ t('settings.title') }}</h2>
        <p class="subtitle">{{ t('settings.subtitle') }}</p>
      </div>
      <el-button @click="loadConfig" :loading="loading">
        <el-icon><Refresh /></el-icon>
        {{ t('common.refresh') }}
      </el-button>
    </div>

    <el-skeleton :loading="loading" animated :count="3">
      <template #default>
        <!-- 上下文压缩策略配置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="card-header">
              <span class="card-title">{{ t('settings.context_compact_title') }}</span>
              <span class="card-subtitle">{{ t('settings.context_compact_subtitle') }}</span>
            </div>
          </template>

          <el-form :model="compactForm" label-width="200px" class="compact-form">
            <el-form-item :label="t('settings.compact_enabled')">
              <el-switch v-model="compactForm.enabled" />
            </el-form-item>

            <el-form-item :label="t('settings.compact_strategy')">
              <el-select v-model="compactForm.strategy" style="width: 320px">
                <el-option :label="t('settings.strategy_summarize')" value="summarize" />
                <el-option :label="t('settings.strategy_truncate')" value="truncate" />
                <el-option :label="t('settings.strategy_sliding_window')" value="slidingWindow" />
              </el-select>
            </el-form-item>

            <el-form-item :label="t('settings.percentage_threshold')">
              <el-slider
                v-model="compactForm.percentageThreshold"
                :min="0.1"
                :max="1"
                :step="0.05"
                show-input
                :format-tooltip="(v: number) => `${Math.round(v * 100)}%`"
                style="width: 320px"
              />
              <div class="form-tip">{{ t('settings.percentage_threshold_tip') }}</div>
            </el-form-item>

            <el-form-item :label="t('settings.target_percentage')">
              <el-slider
                v-model="compactForm.targetPercentage"
                :min="0.1"
                :max="0.8"
                :step="0.05"
                show-input
                :format-tooltip="(v: number) => `${Math.round(v * 100)}%`"
                style="width: 320px"
              />
              <div class="form-tip">{{ t('settings.target_percentage_tip') }}</div>
            </el-form-item>

            <el-form-item :label="t('settings.reserve_recent_messages')">
              <el-slider
                v-model="compactForm.reserveRecentMessages"
                :min="2"
                :max="20"
                :step="1"
                show-input
                style="width: 320px"
              />
              <div class="form-tip">{{ t('settings.reserve_recent_messages_tip') }}</div>
            </el-form-item>

            <el-form-item>
              <el-button type="primary" @click="saveCompactConfig" :loading="savingCompact">
                {{ t('common.save') }}
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- RAG 服务器配置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="card-header">
              <span class="card-title">{{ t('settings.rag_server_title') }}</span>
              <span class="card-subtitle">{{ t('settings.rag_server_subtitle') }}</span>
            </div>
          </template>

          <el-form :model="ragForm.powerClawRagServer" label-width="200px" class="rag-form">
            <el-form-item :label="t('settings.rag_server_url')">
              <el-input
                v-model="ragForm.powerClawRagServer.ragServerUrl"
                placeholder="http://localhost:9621"
                style="width: 400px"
              />
              <div class="form-tip">{{ t('settings.rag_server_url_tip') }}</div>
            </el-form-item>

            <el-form-item :label="t('settings.rag_admin_username')">
              <el-input
                v-model="ragForm.powerClawRagServer.adminUsername"
                placeholder="admin"
                style="width: 320px"
              />
            </el-form-item>

            <el-form-item :label="t('settings.rag_admin_password')">
              <el-input
                v-model="ragForm.powerClawRagServer.adminPassword"
                type="password"
                show-password
                placeholder="请输入管理员密码"
                style="width: 320px"
              />
            </el-form-item>

            <el-form-item :label="t('settings.rag_admin_token')">
              <el-input
                v-model="ragForm.powerClawRagServer.adminToken"
                type="password"
                show-password
                placeholder="请输入管理员 Token"
                style="width: 400px"
              />
              <div class="form-tip">{{ t('settings.rag_admin_token_tip') }}</div>
            </el-form-item>

            <el-form-item :label="t('settings.rag_admin_api_key')">
              <el-input
                v-model="ragForm.powerClawRagServer.adminApiKey"
                type="password"
                show-password
                placeholder="请输入管理员 API Key"
                style="width: 400px"
              />
              <div class="form-tip">{{ t('settings.rag_admin_api_key_tip') }}</div>
            </el-form-item>

            <el-form-item>
              <el-button type="primary" @click="saveRagConfig" :loading="savingRag">
                {{ t('common.save') }}
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 工具调用配置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="card-header">
              <span class="card-title">{{ t('settings.tool_call_title') }}</span>
              <span class="card-subtitle">{{ t('settings.tool_call_subtitle') }}</span>
            </div>
          </template>

          <el-form :model="toolCallForm" label-width="200px" class="tool-call-form">
            <el-form-item :label="t('settings.enable_persist_results')">
              <el-switch v-model="toolCallForm.enablePersistResults" />
              <div class="form-tip">{{ t('settings.enable_persist_results_tip') }}</div>
            </el-form-item>

            <el-form-item :label="t('settings.persist_result_size_chars')">
              <el-input-number
                v-model="toolCallForm.persistResultSizeChars"
                :min="100"
                :max="10000"
                :step="100"
                :disabled="!toolCallForm.enablePersistResults"
              />
              <div class="form-tip">{{ t('settings.persist_result_size_chars_tip') }}</div>
            </el-form-item>

            <el-form-item>
              <el-button type="primary" @click="saveToolCallConfig" :loading="savingToolCall">
                {{ t('common.save') }}
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 聊天设置配置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="card-header">
              <span class="card-title">{{ t('settings.chat_settings_title') }}</span>
              <span class="card-subtitle">{{ t('settings.chat_settings_subtitle') }}</span>
            </div>
          </template>

          <el-form :model="chatSettingsForm" label-width="200px" class="chat-settings-form">
            <el-form-item :label="t('settings.show_tool_call_log')">
              <el-switch v-model="chatSettingsForm.showToolCallLog" />
              <div class="form-tip">{{ t('settings.show_tool_call_log_tip') }}</div>
            </el-form-item>

            <el-form-item label="工具调用显示字符限制">
              <el-input-number
                v-model="chatSettingsForm.toolCallEventMaxChars"
                :min="100"
                :max="5000"
                :step="100"
                placeholder="500"
              />
              <div class="form-tip">
                工具调用参数和结果超过此字符数将被截断（默认500字符）
              </div>
            </el-form-item>

            <el-form-item label="默认加载消息数量">
              <el-input-number
                v-model="chatSettingsForm.defaultMessageLimit"
                :min="1"
                :max="200"
                :step="10"
                placeholder="50"
              />
              <div class="form-tip">
                聊天界面默认加载的历史消息数量，减少此值可以提升加载速度（默认50条）
              </div>
            </el-form-item>

            <el-form-item :label="t('settings.image_strategy')">
              <el-select v-model="chatSettingsForm.imageStrategy" style="width: 320px">
                <el-option :label="t('settings.image_strategy_latest_only')" value="latest-only" />
                <el-option :label="t('settings.image_strategy_all')" value="all" />
                <el-option :label="t('settings.image_strategy_recent_n')" value="recent-n" />
              </el-select>
              <div class="form-tip">{{ t('settings.image_strategy_tip') }}</div>
            </el-form-item>

            <el-form-item
              v-if="chatSettingsForm.imageStrategy === 'recent-n'"
              :label="t('settings.image_recent_count')"
            >
              <el-input-number
                v-model="chatSettingsForm.imageRecentCount"
                :min="1"
                :max="20"
                :step="1"
                placeholder="3"
              />
            </el-form-item>

            <el-form-item>
              <el-button type="primary" @click="saveChatSettings" :loading="savingChat">
                {{ t('common.save') }}
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 用户环境变量配置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="card-header">
              <span class="card-title">用户环境变量</span>
              <span class="card-subtitle">管理您的环境变量，可在智能体和工具中使用</span>
            </div>
          </template>

          <div class="env-actions">
            <el-button type="primary" @click="showAddEnvDialog">
              <el-icon><Plus /></el-icon>
              添加环境变量
            </el-button>
            <el-button @click="loadEnvs" :loading="loadingEnvs">
              <el-icon><Refresh /></el-icon>
              刷新
            </el-button>
          </div>

          <el-table :data="envList" style="width: 100%" v-loading="loadingEnvs">
            <el-table-column prop="key" label="变量名" min-width="200" />
            <el-table-column label="变量值" min-width="300">
              <template #default="{ row }">
                <span class="env-value">{{ maskValue(row.value) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="160" fixed="right">
              <template #default="{ row }">
                <el-button size="small" @click="showEditEnvDialog(row)">编辑</el-button>
                <el-button size="small" type="danger" @click="deleteEnv(row.key)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </template>
    </el-skeleton>

    <!-- 环境变量编辑对话框 -->
    <el-dialog
      v-model="envDialogVisible"
      :title="envDialogMode === 'add' ? '添加环境变量' : '编辑环境变量'"
      width="500px"
    >
      <el-form :model="envForm" label-width="100px">
        <el-form-item label="变量名" required>
          <el-input
            v-model="envForm.key"
            placeholder="请输入变量名，如 API_KEY"
            :disabled="envDialogMode === 'edit'"
          />
        </el-form-item>
        <el-form-item label="变量值" required>
          <el-input
            v-model="envForm.value"
            type="textarea"
            :rows="3"
            placeholder="请输入变量值"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="envDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveEnv">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { configApi, userEnvsApi } from '../../api/index.js';
import type { ContextCompactStrategyConfig, ContextCompactStrategy, ToolCallConfig, ChatSettings, KnowledgeRagConfig, UserEnvs } from '@xyxandwxx/api-gateway';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Refresh, Plus } from '@element-plus/icons-vue';

const { t } = useI18n();

const loading = ref(false);
const savingCompact = ref(false);
const savingToolCall = ref(false);
const savingChat = ref(false);
const savingRag = ref(false);

// 上下文压缩策略配置表单
interface CompactForm {
  enabled: boolean;
  percentageThreshold: number;
  targetPercentage: number;
  strategy: 'summarize' | 'truncate' | 'slidingWindow';
  reserveRecentMessages: number;
}

const compactForm = ref<CompactForm>({
  enabled: true,
  percentageThreshold: 0.85,
  targetPercentage: 0.2,
  strategy: 'summarize',
  reserveRecentMessages: 4,
});

const toolCallForm = ref<ToolCallConfig>({
  enablePersistResults: false,
  persistResultSizeChars: 200
});

const chatSettingsForm = ref<ChatSettings>({
  showToolCallLog: true,
  showThinking: true,
  toolCallEventMaxChars: 500,
  defaultMessageLimit: 50,
  imageStrategy: 'latest-only',
  imageRecentCount: 3,
  llmTtitle: false
});

const ragForm = ref<KnowledgeRagConfig>({
  powerClawRagServer: {
    ragServerUrl: '',
    adminApiKey: '',
    adminUsername: '',
    adminPassword: '',
    adminToken: ''
  }
});

// 环境变量相关状态
const loadingEnvs = ref(false);
const envDialogVisible = ref(false);
const envDialogMode = ref<'add' | 'edit'>('add');
const envForm = ref({ key: '', value: '' });
const envList = ref<Array<{ key: string; value: string }>>([]);

onMounted(() => {
  loadConfig();
  loadEnvs();
});

const loadConfig = async () => {
  loading.value = true;
  try {
    const res = await configApi.get();
    if (res.success) {
      // 加载上下文压缩配置
      if (res.data?.contextCompactStrategyConfig) {
        const compactConfig = res.data.contextCompactStrategyConfig;
        compactForm.value = {
          enabled: compactConfig.enabled ?? true,
          percentageThreshold: compactConfig.percentageThreshold ?? 0.85,
          targetPercentage: compactConfig.targetPercentage ?? 0.2,
          strategy: compactConfig.strategy ?? 'summarize',
          reserveRecentMessages: compactConfig.reserveRecentMessages ?? 4,
        };
      }

      // 加载工具调用配置
      if (res.data?.toolCallConfig) {
        const config = res.data.toolCallConfig;
        toolCallForm.value = {
          enablePersistResults: config.enablePersistResults ?? false,
          persistResultSizeChars: config.persistResultSizeChars ?? 200
        };
      }

      // 加载聊天设置配置
      if (res.data?.chatSettings) {
        const config = res.data.chatSettings;
        chatSettingsForm.value = {
          showThinking: config.showThinking ?? true,
          showToolCallLog: config.showToolCallLog ?? true,
          toolCallEventMaxChars: config.toolCallEventMaxChars ?? 500,
          defaultMessageLimit: config.defaultMessageLimit ?? 50,
          imageStrategy: config.imageStrategy ?? 'latest-only',
          imageRecentCount: config.imageRecentCount ?? 3,
          llmTtitle: config.llmTtitle ?? false
        };
      }

      // 加载 RAG 服务器配置
      if (res.data?.knowledgeRagConfig) {
        const config = res.data.knowledgeRagConfig;
        ragForm.value = {
          powerClawRagServer: {
            ragServerUrl: config.powerClawRagServer?.ragServerUrl ?? '',
            adminApiKey: config.powerClawRagServer?.adminApiKey ?? '',
            adminUsername: config.powerClawRagServer?.adminUsername ?? '',
            adminPassword: config.powerClawRagServer?.adminPassword ?? '',
            adminToken: config.powerClawRagServer?.adminToken ?? ''
          }
        };
      }
    }
  } catch (error) {
    console.error('Failed to load config:', error);
    ElMessage.error(t('common.error'));
  } finally {
    loading.value = false;
  }
};

// 保存上下文压缩配置
const saveCompactConfig = async () => {
  savingCompact.value = true;
  try {
    const configToSave: ContextCompactStrategyConfig = {
      enabled: compactForm.value.enabled,
      strategy: compactForm.value.strategy as ContextCompactStrategy,
      percentageThreshold: compactForm.value.percentageThreshold,
      targetPercentage: compactForm.value.targetPercentage,
      reserveRecentMessages: compactForm.value.reserveRecentMessages,
    };

    const res = await configApi.update({
      contextCompactStrategyConfig: configToSave
    });
    if (res.success) {
      ElMessage.success(t('common.save_success'));
      await loadConfig();
    } else {
      ElMessage.error(t('common.save_failed'));
    }
  } catch (error) {
    console.error('Failed to save compact config:', error);
    ElMessage.error(t('common.error'));
  } finally {
    savingCompact.value = false;
  }
};

// 保存工具调用配置
const saveToolCallConfig = async () => {
  savingToolCall.value = true;
  try {
    const res = await configApi.update({
      toolCallConfig: { ...toolCallForm.value }
    });
    if (res.success) {
      ElMessage.success(t('common.save_success'));
      await loadConfig();
    } else {
      ElMessage.error(t('common.save_failed'));
    }
  } catch (error) {
    console.error('Failed to save tool call config:', error);
    ElMessage.error(t('common.error'));
  } finally {
    savingToolCall.value = false;
  }
};

// 保存聊天设置配置
const saveChatSettings = async () => {
  savingChat.value = true;
  try {
    const res = await configApi.update({
      chatSettings: { ...chatSettingsForm.value }
    });
    if (res.success) {
      ElMessage.success(t('common.save_success'));
      await loadConfig();
    } else {
      ElMessage.error(t('common.save_failed'));
    }
  } catch (error) {
    console.error('Failed to save chat settings:', error);
    ElMessage.error(t('common.error'));
  } finally {
    savingChat.value = false;
  }
};

// 保存 RAG 服务器配置
const saveRagConfig = async () => {
  savingRag.value = true;
  try {
    const res = await configApi.update({
      knowledgeRagConfig: { ...ragForm.value }
    });
    if (res.success) {
      ElMessage.success(t('common.save_success'));
      await loadConfig();
    } else {
      ElMessage.error(t('common.save_failed'));
    }
  } catch (error) {
    console.error('Failed to save RAG config:', error);
    ElMessage.error(t('common.error'));
  } finally {
    savingRag.value = false;
  }
};

// 加载环境变量
const loadEnvs = async () => {
  loadingEnvs.value = true;
  try {
    const res = await userEnvsApi.getEnvs();
    if (res.success && res.data) {
      envList.value = Object.entries(res.data).map(([key, value]) => ({ key, value }));
    }
  } catch (error) {
    console.error('Failed to load envs:', error);
  } finally {
    loadingEnvs.value = false;
  }
};

// 显示添加环境变量对话框
const showAddEnvDialog = () => {
  envDialogMode.value = 'add';
  envForm.value = { key: '', value: '' };
  envDialogVisible.value = true;
};

// 显示编辑环境变量对话框
const showEditEnvDialog = (row: { key: string; value: string }) => {
  envDialogMode.value = 'edit';
  envForm.value = { key: row.key, value: row.value };
  envDialogVisible.value = true;
};

// 保存环境变量
const saveEnv = async () => {
  if (!envForm.value.key.trim()) {
    ElMessage.warning('请输入变量名');
    return;
  }

  try {
    const res = await userEnvsApi.putEnv(envForm.value.key.trim(), envForm.value.value);
    if (res.success) {
      ElMessage.success(envDialogMode.value === 'add' ? '环境变量已添加' : '环境变量已更新');
      envDialogVisible.value = false;
      await loadEnvs();
    } else {
      ElMessage.error(res.error || '操作失败');
    }
  } catch (error) {
    console.error('Failed to save env:', error);
    ElMessage.error('操作失败');
  }
};

// 删除环境变量
const deleteEnv = async (key: string) => {
  try {
    await ElMessageBox.confirm(`确定要删除环境变量 "${key}" 吗？`, '确认删除', {
      type: 'warning',
    });

    const res = await userEnvsApi.deleteEnv(key);
    if (res.success) {
      ElMessage.success('环境变量已删除');
      await loadEnvs();
    } else {
      ElMessage.error(res.error || '删除失败');
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('Failed to delete env:', error);
      ElMessage.error('删除失败');
    }
  }
};

// 遮罩显示敏感值
const maskValue = (value: string) => {
  if (!value) return '';
  if (value.length <= 4) return '****';
  return value.substring(0, 2) + '****' + value.substring(value.length - 2);
};
</script>

<style scoped>
.settings-container {
  padding: 24px;
  height: 100%;
  overflow-y: auto;
}

.settings-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 24px;
}

.settings-header h2 {
  margin: 0 0 8px 0;
  font-size: 24px;
  font-weight: 600;
}

.subtitle {
  margin: 0;
  font-size: 14px;
  color: var(--el-text-color-secondary);
}

.settings-card {
  margin-bottom: 24px;
}

.card-header {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.card-title {
  font-size: 16px;
  font-weight: 600;
}

.card-subtitle {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.compact-form,
.tool-call-form,
.chat-settings-form {
  padding: 8px 0;
}

.form-tip {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.4;
}

.env-actions {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.env-value {
  font-family: monospace;
  color: var(--el-text-color-regular);
}
</style>
