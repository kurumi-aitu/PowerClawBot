<template>
  <div class="models-container">
    <div class="models-header">
      <div>
        <h2>{{ t('models.title') }}</h2>
        <p class="subtitle">{{ t('models.subtitle') }}</p>
      </div>
      <div class="header-actions">
        <el-button type="primary" @click="showCreateDialog = true">
          <el-icon><Plus /></el-icon>
          {{ t('models.add_model') }}
        </el-button>
        <el-button @click="loadData" :loading="loading">
          <el-icon><Refresh /></el-icon>
          {{ t('common.refresh') }}
        </el-button>
      </div>
    </div>

    <el-skeleton :loading="loading" animated :count="6">
      <template #default>
        <div class="models-grid">
          <el-card
            v-for="model in models"
            :key="model.id"
            class="model-card"
            :class="{ 'is-configured': isConfigured(model.id) }"
            shadow="hover"
            @click="selectModel(model)"
          >
            <div class="model-header">
              <div class="model-info">
                <h3 class="model-name">{{ model.id }}</h3>
                <span class="model-company">{{ model.companyName }}</span>
              </div>
              <div class="model-actions">
                <!-- 启用/禁用开关 -->
                <el-switch
                  v-if="isConfigured(model.id)"
                  :model-value="getModelConfig(model.id)?.isEnable !== false"
                  @click.stop
                  @change="(val: boolean) => handleToggleEnable(model.id, val)"
                  class="enable-switch"
                />
                <el-tag v-if="isConfigured(model.id)" type="success" size="small">
                  {{ t('models.configured') }}
                </el-tag>
                <el-tag v-else type="info" size="small">
                  {{ t('models.not_configured') }}
                </el-tag>
                <!-- 只有非内置模型才显示删除按钮 -->
                <el-button
                  v-if="!isBuiltinModel(model.id)"
                  type="danger"
                  size="small"
                  text
                  @click.stop="handleDelete(model.id)"
                >
                  <el-icon><Delete /></el-icon>
                </el-button>
              </div>
            </div>

            <p class="model-description">{{ model.description || t('models.no_description') }}</p>

            <div v-if="isConfigured(model.id)" class="model-config-info">
              <div class="config-item">
                <span class="config-label">{{ t('models.api_keys') }}:</span>
                <span class="config-value">{{ getModelConfig(model.id)?.apiKeys.length || 0 }} {{ t('models.keys') }}</span>
              </div>
              <div class="config-item">
                <span class="config-label">{{ t('models.temperature') }}:</span>
                <span class="config-value">{{ getModelConfig(model.id)?.temperature || 0.7 }}</span>
              </div>
            </div>
          </el-card>
        </div>
      </template>
    </el-skeleton>

    <!-- Model Configuration Dialog -->
    <el-dialog
      v-model="dialogVisible"
      :title="selectedModel?.id"
      width="600px"
      :close-on-click-modal="false"
    >
      <div v-if="selectedModel">
        <el-form :model="configForm" label-width="120px">
          <!-- 模型名称 -->
          <el-form-item :label="t('models.model_name')">
            <el-input v-model="configForm.modelName" :placeholder="t('models.model_name_placeholder')" />
          </el-form-item>

          <!-- Base URL -->
          <el-form-item label="Base URL">
            <el-input v-model="configForm.baseUrl" placeholder="https://api.example.com" />
          </el-form-item>

          <!-- API Keys Section -->
          <el-form-item :label="t('models.api_keys')">
            <div class="api-keys-section">
              <div v-if="modelConfig" class="api-keys-list">
                <el-tag
                  v-for="(key, index) in modelConfig.apiKeys"
                  :key="index"
                  closable
                  @close="removeApiKey(index)"
                  class="api-key-tag"
                >
                  {{ maskApiKey(key) }}
                </el-tag>
              </div>
              <el-button
                type="primary"
                size="small"
                @click="showAddKeyDialog = true"
              >
                <el-icon><Plus /></el-icon>
                {{ t('models.add_key') }}
              </el-button>
            </div>
          </el-form-item>

          <!-- Temperature Section -->
          <el-form-item :label="t('models.temperature')">
            <el-slider
              v-model="configForm.temperature"
              :min="0"
              :max="2"
              :step="0.1"
              show-input
            />
            <p class="form-tip">{{ t('models.temperature_tip') }}</p>
          </el-form-item>

          <!-- Supports Section -->
          <el-form-item :label="t('models.supports')">
            <el-checkbox-group v-model="configForm.supports">
              <el-checkbox label="text">Text</el-checkbox>
              <el-checkbox label="image">Image</el-checkbox>
              <el-checkbox label="document">Document</el-checkbox>
            </el-checkbox-group>
          </el-form-item>

          <!-- Reasoning Section -->
          <el-form-item :label="t('models.reasoning')">
            <el-switch v-model="configForm.reasoning" />
            <p class="form-tip">{{ t('models.reasoning_tip') }}</p>
          </el-form-item>
        </el-form>
      </div>

      <template #footer>
        <el-button @click="dialogVisible = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button type="primary" @click="saveConfig" :loading="saving">
          {{ t('common.save') }}
        </el-button>
      </template>
    </el-dialog>

    <!-- Add API Key Dialog -->
    <el-dialog
      v-model="showAddKeyDialog"
      :title="t('models.add_key')"
      width="500px"
      :close-on-click-modal="false"
    >
      <el-form :model="newKeyForm" label-width="100px">
        <el-form-item :label="t('models.api_key')">
          <el-input
            v-model="newKeyForm.apiKey"
            type="password"
            show-password
            :placeholder="t('models.key_placeholder')"
          />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="showAddKeyDialog = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button type="primary" @click="addApiKey">
          {{ t('common.add') }}
        </el-button>
      </template>
    </el-dialog>

    <!-- Create Model Dialog -->
    <el-dialog
      v-model="showCreateDialog"
      :title="t('models.add_model')"
      width="600px"
      :close-on-click-modal="false"
    >
      <el-form :model="createForm" label-width="150px" :rules="createRules" ref="createFormRef">
        <el-form-item :label="t('models.model_id')" prop="id">
          <el-input v-model="createForm.id" :placeholder="t('models.id_placeholder')" />
        </el-form-item>

        <el-form-item :label="t('models.company_name')" prop="companyName">
          <el-input v-model="createForm.companyName" />
        </el-form-item>

        <el-form-item :label="t('models.vendor')" prop="vendor">
          <el-input v-model="createForm.vendor" />
        </el-form-item>

        <el-form-item :label="t('models.model_name')" prop="modelName">
          <el-input v-model="createForm.modelName" />
        </el-form-item>

        <el-form-item :label="t('models.description')" prop="description">
          <el-input v-model="createForm.description" type="textarea" :rows="3" />
        </el-form-item>

        <el-form-item :label="t('models.base_url')" prop="baseUrl">
          <el-input v-model="createForm.baseUrl" placeholder="https://api.example.com" />
        </el-form-item>

        <el-form-item :label="t('models.supports')" prop="supports">
          <el-checkbox-group v-model="createForm.supports">
            <el-checkbox label="text">Text</el-checkbox>
            <el-checkbox label="image">Image</el-checkbox>
            <el-checkbox label="document">Document</el-checkbox>
          </el-checkbox-group>
        </el-form-item>

        <el-form-item :label="t('models.reasoning')">
          <el-switch v-model="createForm.reasoning" />
        </el-form-item>

        <el-form-item :label="t('models.max_tokens')" prop="maxContextTokenLength">
          <el-input-number v-model="createForm.maxContextTokenLength" :min="1000" :step="1000" />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="showCreateDialog = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button type="primary" @click="handleCreate" :loading="creating">
          {{ t('common.create') }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { modelsApi } from '@/api/index.js';
import { configApi } from '@/api/index.js';
import type { ModelInfo, UseModelContext } from '@xyxandwxx/api-gateway';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Refresh, Plus, Delete } from '@element-plus/icons-vue';

// 浏览器安全的配置接口（仅包含前端需要的字段）
interface BrowserSafeConfig {
  useModelContext?: UseModelContext[];
}

// 内置模型列表（与后端 builtinModelInfos 保持一致）
const BUILTIN_MODEL_IDS = [
  'deepseek-chat',
  'deepseek-reasoner',
  'qwen-turbo',
  'qwen-plus',
  'qwen-max',
  'qwen-coder-plus',
  'kimi-k2.5',
  'kimi-latest'
];

const { t } = useI18n();

const models = ref<ModelInfo[]>([]);
const config = ref<BrowserSafeConfig | null>(null);
const selectedModel = ref<ModelInfo | null>(null);
const dialogVisible = ref(false);
const showAddKeyDialog = ref(false);
const showCreateDialog = ref(false);
const loading = ref(false);
const saving = ref(false);
const creating = ref(false);
const createFormRef = ref();

const configForm = ref({
  modelName: '',
  baseUrl: '',
  temperature: 0.7,
  reasoning: false,
  supports: ['text'] as ('text' | 'image' | 'document')[],
});

const newKeyForm = ref({
  apiKey: ''
});

const createForm = ref({
  id: '',
  companyName: '',
  vendor: '',
  modelName: '',
  description: '',
  baseUrl: '',
  supports: ['text'] as ('text' | 'image' | 'document')[],
  reasoning: false,
  maxContextTokenLength: 128000
});

const createRules = computed(() => ({
  id: [{ required: true, message: t('models.id_required'), trigger: 'blur' }],
  companyName: [{ required: true, message: t('models.company_required'), trigger: 'blur' }],
  vendor: [{ required: true, message: t('models.vendor_required'), trigger: 'blur' }],
  modelName: [{ required: true, message: t('models.model_name_required'), trigger: 'blur' }],
  baseUrl: [
    { required: true, message: t('models.base_url_required'), trigger: 'blur' }
  ],
  supports: [{ type: 'array', min: 1, message: t('models.supports_required'), trigger: 'change' }],
  maxContextTokenLength: [{ required: true, message: t('models.max_tokens_required'), trigger: 'blur' }]
}));

const modelConfig = computed(() => {
  if (!selectedModel.value || !config.value?.useModelContext) return null;
  return config.value.useModelContext.find(
    (ctx: UseModelContext) => ctx.id === selectedModel.value?.id
  );
});

onMounted(() => {
  loadData();
});

const loadData = async () => {
  loading.value = true;
  try {
    const [modelsRes, configRes] = await Promise.all([
      modelsApi.getAll(),
      configApi.get()
    ]);

    if (modelsRes.success && modelsRes.data) {
      models.value = modelsRes.data;
    }

    if (configRes.success && configRes.data) {
      config.value = configRes.data;
      console.log('Loaded config:', config.value);
      console.log('useModelContext:', config.value.useModelContext);
    }
  } catch (error) {
    console.error('Failed to load data:', error);
    ElMessage.error(t('common.error'));
  } finally {
    loading.value = false;
  }
};

const isConfigured = (modelId: string): boolean => {
  if (!config.value?.useModelContext || !Array.isArray(config.value.useModelContext)) {
    return false;
  }
  // 使用不区分大小写的匹配，并 trim 处理空格
  const normalizedModelId = modelId.trim().toLowerCase();
  return config.value.useModelContext.some(
    (ctx: UseModelContext) => ctx.id.trim().toLowerCase() === normalizedModelId &&
                              ctx.apiKeys && ctx.apiKeys.length > 0
  );
};

const getModelConfig = (modelId: string): UseModelContext | undefined => {
  if (!config.value?.useModelContext) return undefined;
  const normalizedModelId = modelId.trim().toLowerCase();
  return config.value.useModelContext.find(
    (ctx: UseModelContext) => ctx.id.trim().toLowerCase() === normalizedModelId
  );
};

const selectModel = (model: ModelInfo) => {
  selectedModel.value = model;
  const existingConfig = getModelConfig(model.id);
  configForm.value.modelName = model.modelName || '';
  configForm.value.baseUrl = model.baseUrl || '';
  configForm.value.temperature = existingConfig?.temperature || 0.7;
  configForm.value.reasoning = model.reasoning || false;
  configForm.value.supports = model.supports || ['text'];
  dialogVisible.value = true;
};

const maskApiKey = (key: string): string => {
  if (!key || key.length < 8) return '********';
  return `${key.slice(0, 4)}${'*'.repeat(Math.min(12, key.length - 8))}${key.slice(-4)}`;
};

const addApiKey = async () => {
  if (!newKeyForm.value.apiKey.trim()) {
    ElMessage.warning(t('models.key_required'));
    return;
  }

  if (!selectedModel.value) return;

  try {
    const res = await modelsApi.addApiKey(selectedModel.value.id, newKeyForm.value.apiKey);
    if (res.success) {
      newKeyForm.value.apiKey = '';
      showAddKeyDialog.value = false;
      ElMessage.success(t('models.key_added'));
      await loadData();
    } else {
      ElMessage.error(res.error || t('common.error'));
    }
  } catch (error: any) {
    console.error('Failed to add API Key:', error);
    const errorMsg = error.response?.data?.error || t('common.error');
    ElMessage.error(errorMsg);
  }
};

const removeApiKey = async (index: number) => {
  if (!selectedModel.value) return;

  try {
    const res = await modelsApi.removeApiKey(selectedModel.value.id, index);
    if (res.success) {
      ElMessage.success(t('models.key_removed'));
      await loadData();
    } else {
      ElMessage.error(res.error || t('common.error'));
    }
  } catch (error: any) {
    console.error('Failed to remove API Key:', error);
    const errorMsg = error.response?.data?.error || t('common.error');
    ElMessage.error(errorMsg);
  }
};

const saveConfig = async () => {
  if (!config.value || !selectedModel.value) return;

  const existingConfig = config.value.useModelContext?.find(
    (ctx: UseModelContext) => ctx.id === selectedModel.value?.id
  );

  if (!existingConfig) {
    ElMessage.warning(t('models.add_key_first'));
    return;
  }

  saving.value = true;
  try {
    // 更新单个模型上下文配置（temperature 和 isEnable）
    const contextRes = await modelsApi.updateContextById(selectedModel.value.id, {
      temperature: configForm.value.temperature,
      isEnable: modelConfig.value?.isEnable !== false
    });
    if (!contextRes.success) {
      ElMessage.error(t('common.save_failed'));
      return;
    }

    // 更新模型信息（modelName、baseUrl、reasoning、supports 等字段）
    const modelRes = await modelsApi.update(selectedModel.value.id, {
      modelName: configForm.value.modelName,
      baseUrl: configForm.value.baseUrl,
      reasoning: configForm.value.reasoning,
      supports: configForm.value.supports
    });
    if (!modelRes.success) {
      ElMessage.error(t('common.save_failed'));
      return;
    }

    ElMessage.success(t('common.save_success'));
    dialogVisible.value = false;
    await loadData();
  } catch (error) {
    console.error('Failed to save config:', error);
    ElMessage.error(t('common.error'));
  } finally {
    saving.value = false;
  }
};

const isBuiltinModel = (modelId: string): boolean => {
  return BUILTIN_MODEL_IDS.includes(modelId);
};

const handleCreate = async () => {
  if (!createFormRef.value) return;

  await createFormRef.value.validate(async (valid: boolean) => {
    if (!valid) return;

    creating.value = true;
    try {
      const res = await modelsApi.create(createForm.value);
      if (res.success) {
        ElMessage.success(t('models.create_success'));
        showCreateDialog.value = false;
        createFormRef.value.resetFields();
        await loadData();
      } else {
        ElMessage.error(t('models.create_failed'));
      }
    } catch (error) {
      console.error('Failed to create model:', error);
      ElMessage.error(t('common.error'));
    } finally {
      creating.value = false;
    }
  });
};

const handleToggleEnable = async (modelId: string, enabled: boolean) => {
  try {
    const currentConfig = getModelConfig(modelId);
    const res = await modelsApi.updateContextById(modelId, {
      isEnable: enabled,
      temperature: currentConfig?.temperature ?? 0.7
    });
    if (res.success) {
      ElMessage.success(enabled ? t('models.enabled') : t('models.disabled'));
      await loadData();
    } else {
      ElMessage.error(t('common.save_failed'));
    }
  } catch (error) {
    console.error('Failed to toggle enable:', error);
    ElMessage.error(t('common.error'));
  }
};

const handleDelete = async (modelId: string) => {
  // 双重检查：不允许删除内置模型
  if (isBuiltinModel(modelId)) {
    ElMessage.warning(t('models.cannot_delete_builtin'));
    return;
  }

  try {
    await ElMessageBox.confirm(
      t('models.delete_confirm'),
      t('common.warning'),
      {
        type: 'warning',
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel')
      }
    );

    const res = await modelsApi.delete(modelId);
    if (res.success) {
      ElMessage.success(t('models.delete_success'));
      await loadData();
    } else {
      ElMessage.error(t('models.delete_failed'));
    }
  } catch (error) {
    if (error === 'cancel') return;
    console.error('Failed to delete model:', error);
    ElMessage.error(t('common.error'));
  }
};
</script>

<style scoped>
.models-container {
  padding: 24px;
  height: 100%;
  overflow-y: auto;
}

.models-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 24px;
}

.models-header h2 {
  margin: 0 0 8px 0;
  font-size: 24px;
  font-weight: 600;
}

.subtitle {
  margin: 0;
  font-size: 14px;
  color: var(--el-text-color-secondary);
}

.models-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: 20px;
}

.model-card {
  cursor: pointer;
  transition: all 0.3s ease;
  border: 2px solid transparent;
}

.model-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.model-card.is-configured {
  border-color: var(--el-color-success-light);
  background-color: var(--el-color-success-light-9);
}

.model-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
  gap: 12px;
}

.model-info {
  flex: 1;
  min-width: 0;
}

.model-name {
  margin: 0 0 4px 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.model-company {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background-color: var(--el-fill-color-light);
  padding: 2px 8px;
  border-radius: 4px;
}

.model-description {
  margin: 0 0 16px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
  min-height: 40px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.model-config-info {
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.config-item {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
}

.config-label {
  color: var(--el-text-color-secondary);
}

.config-value {
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.api-keys-section {
  width: 100%;
}

.api-keys-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.api-key-tag {
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: 12px;
}

.form-tip {
  margin: 8px 0 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.header-actions {
  display: flex;
  gap: 12px;
}

.model-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.enable-switch {
  margin-right: 4px;
}
</style>
