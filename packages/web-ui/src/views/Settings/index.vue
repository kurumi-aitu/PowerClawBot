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

            <el-form-item :label="t('settings.use_percentage_threshold')">
              <el-switch v-model="compactForm.usePercentage" />
              <div class="form-tip">{{ t('settings.use_percentage_threshold_tip') }}</div>
            </el-form-item>

            <!-- 百分比阈值（当 usePercentage 为 true 时显示） -->
            <template v-if="compactForm.usePercentage">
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
            </template>

            <!-- 固定 Token 阈值（当 usePercentage 为 false 时显示） -->
            <template v-else>
              <el-form-item :label="t('settings.threshold_tokens')">
                <el-slider
                  v-model="compactForm.thresholdTokens"
                  :min="1000"
                  :max="32000"
                  :step="500"
                  show-input
                  style="width: 320px"
                />
                <div class="form-tip">{{ t('settings.threshold_tokens_tip') }}</div>
              </el-form-item>

              <el-form-item :label="t('settings.target_tokens')">
                <el-slider
                  v-model="compactForm.targetTokens"
                  :min="500"
                  :max="16000"
                  :step="500"
                  show-input
                  style="width: 320px"
                />
                <div class="form-tip">{{ t('settings.target_tokens_tip') }}</div>
              </el-form-item>
            </template>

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

            <el-form-item :label="t('settings.min_messages_to_compact')">
              <el-slider
                v-model="compactForm.minMessagesToCompact"
                :min="1"
                :max="10"
                :step="1"
                show-input
                style="width: 320px"
              />
              <div class="form-tip">{{ t('settings.min_messages_to_compact_tip') }}</div>
            </el-form-item>

            <el-form-item :label="t('settings.summary_prompt')">
              <el-input
                v-model="compactForm.summaryPrompt"
                type="textarea"
                :rows="4"
                style="width: 320px"
                :placeholder="t('settings.summary_prompt_placeholder')"
              />
              <div class="form-tip">{{ t('settings.summary_prompt_tip') }}</div>
            </el-form-item>

            <el-form-item>
              <el-button type="primary" @click="saveCompactConfig" :loading="savingCompact">
                {{ t('common.save') }}
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 知识库 RAG 配置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="card-header">
              <span class="card-title">{{ t('settings.knowledge_rag_title') }}</span>
              <span class="card-subtitle">{{ t('settings.knowledge_rag_subtitle') }}</span>
            </div>
          </template>

          <el-form :model="ragForm" label-width="160px" class="rag-form">
            <el-form-item :label="t('settings.embedding_mode')">
              <el-select v-model="ragForm.embeddingMode" style="width: 320px">
                <el-option label="OpenAI" value="openai" />
                <el-option label="Local" value="local" />
                <el-option label="ModelScope" value="modelscope" />
                <el-option label="HuggingFace" value="huggingface" />
              </el-select>
            </el-form-item>

            <el-form-item :label="t('settings.model_name')">
              <el-input v-model="ragForm.modelName" style="width: 320px" />
            </el-form-item>

            <el-form-item :label="t('settings.openai_api_key')">
              <el-input
                v-model="ragForm.openaiApiKey"
                type="password"
                show-password
                style="width: 320px"
                :placeholder="t('settings.openai_api_key_placeholder')"
              />
              <div class="form-tip">{{ t('settings.openai_api_key_tip') }}</div>
            </el-form-item>

            <el-form-item :label="t('settings.top_k')">
              <el-slider v-model="ragForm.topK" :min="1" :max="20" :step="1" show-input style="width: 320px" />
            </el-form-item>

            <el-form-item :label="t('settings.confidence_threshold')">
              <el-slider
                v-model="ragForm.confidenceThreshold"
                :min="0"
                :max="1"
                :step="0.05"
                show-input
                style="width: 320px"
              />
            </el-form-item>

            <el-form-item :label="t('settings.chunk_size')">
              <el-input-number v-model="ragForm.chunkSize" :min="100" :max="5000" :step="100" />
            </el-form-item>

            <el-form-item :label="t('settings.chunk_overlap')">
              <el-input-number v-model="ragForm.chunkOverlap" :min="0" :max="1000" :step="50" />
            </el-form-item>

            <el-form-item :label="t('settings.execute_path')">
              <el-input
                v-model="ragForm.executePath"
                style="width: 320px"
                :placeholder="t('settings.execute_path_placeholder')"
              />
              <div class="form-tip">{{ t('settings.execute_path_tip') }}</div>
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

            <el-divider content-position="left">记忆系统设置</el-divider>

            <el-form-item label="记忆提取数量">
              <el-input-number
                v-model="chatSettingsForm.memoryExtractCount"
                :min="1"
                :max="20"
                :step="1"
                placeholder="5"
              />
              <div class="form-tip">
                rememory 时提取的相关记忆片段数量（默认5）
              </div>
            </el-form-item>

            <el-form-item label="记忆精炼">
              <el-switch v-model="chatSettingsForm.memoryRefineEnabled" />
              <div class="form-tip">
                开启后，通过 LLM 筛选查询到的记忆，只保留对用户当前问题最有用的信息
              </div>
            </el-form-item>

            <el-form-item label="记忆归档阈值">
              <el-input-number
                v-model="chatSettingsForm.memoryArchiveThreshold"
                :min="0.1"
                :max="10"
                :step="0.1"
                :precision="1"
                placeholder="3.0"
              />
              <div class="form-tip">
                重要性 = 召回次数 / 创建天数，超过此阈值则归档到长期记忆（默认3.0）
              </div>
            </el-form-item>

            <el-form-item label="记忆遗忘阈值">
              <el-input-number
                v-model="chatSettingsForm.memoryForgetThreshold"
                :min="0.01"
                :max="1"
                :step="0.01"
                :precision="2"
                placeholder="0.1"
              />
              <div class="form-tip">
                低于此阈值且存在超过7天的长期记忆将被自动遗忘（默认0.1）
              </div>
            </el-form-item>

            <el-form-item>
              <el-button type="primary" @click="saveChatSettings" :loading="savingChat">
                {{ t('common.save') }}
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </template>
    </el-skeleton>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { configApi } from '../../api/index.js';
import type { KnowledgeRagConfig, ContextCompactStrategyConfig, ContextCompactStrategy, ToolCallConfig, ChatSettings } from '@xyxandwxx/common';
import { ElMessage } from 'element-plus';
import { Refresh } from '@element-plus/icons-vue';

const { t } = useI18n();

const loading = ref(false);
const savingRag = ref(false);
const savingCompact = ref(false);
const savingToolCall = ref(false);
const savingChat = ref(false);

// 上下文压缩策略配置表单（前端扩展版本，包含 usePercentage 标记）
interface CompactForm {
  enabled: boolean;
  usePercentage: boolean;
  percentageThreshold: number;
  targetPercentage: number;
  thresholdTokens: number;
  targetTokens: number;
  strategy: 'summarize' | 'truncate' | 'slidingWindow';
  reserveRecentMessages: number;
  minMessagesToCompact: number;
  summaryPrompt: string;
}

const compactForm = ref<CompactForm>({
  enabled: true,
  usePercentage: true,
  percentageThreshold: 0.8,
  targetPercentage: 0.4,
  thresholdTokens: 8000,
  targetTokens: 4000,
  strategy: 'summarize',
  reserveRecentMessages: 4,
  minMessagesToCompact: 2,
  summaryPrompt: ''
});

const ragForm = ref<KnowledgeRagConfig>({
  embeddingMode: 'modelscope',
  modelName: '',
  openaiApiKey: '',
  topK: 5,
  confidenceThreshold: 0.7,
  chunkSize: 1000,
  chunkOverlap: 200,
  executePath: ''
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
  memoryExtractCount: 5,
  memoryRefineEnabled: false,
  memoryArchiveThreshold: 3.0,
  memoryForgetThreshold: 0.1
});

onMounted(() => {
  loadConfig();
});

const loadConfig = async () => {
  loading.value = true;
  try {
    const res = await configApi.get();
    if (res.success) {
      // 加载上下文压缩配置
      if (res.data?.contextCompactStrategyConfig) {
        const compactConfig = res.data.contextCompactStrategyConfig;
        // 判断使用哪种阈值方式
        const usePercentage = compactConfig.percentageThreshold !== undefined;

        compactForm.value = {
          enabled: compactConfig.enabled ?? true,
          usePercentage: usePercentage,
          percentageThreshold: usePercentage
            ? (compactConfig.percentageThreshold ?? 0.8)
            : 0.8,
          targetPercentage: usePercentage
            ? (compactConfig.targetPercentage ?? 0.4)
            : 0.4,
          thresholdTokens: compactConfig.thresholdTokens ?? 8000,
          targetTokens: compactConfig.targetTokens ?? 4000,
          strategy: compactConfig.strategy ?? 'summarize',
          reserveRecentMessages: compactConfig.reserveRecentMessages ?? 4,
          minMessagesToCompact: compactConfig.minMessagesToCompact ?? 2,
          summaryPrompt: compactConfig.summaryPrompt || ''
        };
      }

      // 加载知识检索配置
      if (res.data?.knowledgeRagConfig) {
        const config = res.data.knowledgeRagConfig;
        ragForm.value = {
          embeddingMode: config.embeddingMode || 'modelscope',
          modelName: config.modelName || '',
          openaiApiKey: config.openaiApiKey || '',
          topK: config.topK ?? 5,
          confidenceThreshold: config.confidenceThreshold ?? 0.7,
          chunkSize: config.chunkSize ?? 1000,
          chunkOverlap: config.chunkOverlap ?? 200,
          executePath: config.executePath || ''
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
          memoryExtractCount: config.memoryExtractCount ?? 5,
          memoryRefineEnabled: config.memoryRefineEnabled ?? false,
          memoryArchiveThreshold: config.memoryArchiveThreshold ?? 3.0,
          memoryForgetThreshold: config.memoryForgetThreshold ?? 0.1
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
    // 根据选择的模式构建配置
    const configToSave: Partial<ContextCompactStrategyConfig> = {
      enabled: compactForm.value.enabled,
      strategy: compactForm.value.strategy as ContextCompactStrategy,
      reserveRecentMessages: compactForm.value.reserveRecentMessages,
      minMessagesToCompact: compactForm.value.minMessagesToCompact,
      summaryPrompt: compactForm.value.summaryPrompt || undefined
    };

    if (compactForm.value.usePercentage) {
      // 使用百分比模式
      configToSave.percentageThreshold = compactForm.value.percentageThreshold;
      configToSave.targetPercentage = compactForm.value.targetPercentage;
    } else {
      // 使用固定 Token 模式
      configToSave.thresholdTokens = compactForm.value.thresholdTokens;
      configToSave.targetTokens = compactForm.value.targetTokens;
    }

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
    console.error('Failed to save config:', error);
    ElMessage.error(t('common.error'));
  } finally {
    savingRag.value = false;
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

.rag-form,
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
</style>
