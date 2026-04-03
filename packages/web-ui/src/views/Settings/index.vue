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
              <el-button type="primary" @click="saveRagConfig" :loading="saving">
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
import { configApi } from '../../api/config';
import type { KnowledgeRagConfig } from '@xyxandwxx/common';
import { ElMessage } from 'element-plus';
import { Refresh } from '@element-plus/icons-vue';

const { t } = useI18n();

const loading = ref(false);
const saving = ref(false);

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

onMounted(() => {
  loadConfig();
});

const loadConfig = async () => {
  loading.value = true;
  try {
    const res = await configApi.get();
    if (res.success && res.data?.knowledgeRagConfig) {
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
  } catch (error) {
    console.error('Failed to load config:', error);
    ElMessage.error(t('common.error'));
  } finally {
    loading.value = false;
  }
};

const saveRagConfig = async () => {
  saving.value = true;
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
    saving.value = false;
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

.rag-form {
  padding: 8px 0;
}

.form-tip {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.4;
}
</style>
