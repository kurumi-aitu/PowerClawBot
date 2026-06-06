<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="900px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <div class="test-tool-container">
      <!-- 工具信息 -->
      <div class="tool-info">
        <h4>{{ toolData?.name }}</h4>
        <p class="tool-description">{{ toolData?.describe }}</p>
      </div>

      <!-- 主要内容区 -->
      <div class="content-area">
        <!-- 左侧：参数 Schema -->
        <div class="schema-panel">
          <div class="panel-header">
            <span class="panel-title">参数 Schema</span>
          </div>
          <div class="panel-content">
            <el-input
              v-model="schemaDisplay"
              type="textarea"
              :rows="15"
              readonly
              class="schema-textarea"
            />
          </div>
        </div>

        <!-- 右侧：参数输入 -->
        <div class="input-panel">
          <div class="panel-header">
            <span class="panel-title">参数输入 (JSON)</span>
          </div>
          <div class="panel-content">
            <el-input
              v-model="paramInput"
              type="textarea"
              :rows="15"
              placeholder='输入 JSON 参数，例如: {"param1": "value1"}'
              class="input-textarea"
            />
          </div>
        </div>
      </div>

      <!-- 测试按钮 -->
      <div class="action-area">
        <el-button
          type="primary"
          size="large"
          :loading="testing"
          @click="handleTest"
        >
          <el-icon><VideoPlay /></el-icon>
          <span>执行测试</span>
        </el-button>
      </div>

      <!-- 结果展示区 -->
      <div v-if="hasResult" class="result-area">
        <div class="panel-header">
          <span class="panel-title">返回结果</span>
          <el-tag :type="resultStatus === 'success' ? 'success' : 'danger'" size="small">
            {{ resultStatus === 'success' ? '成功' : '失败' }}
          </el-tag>
        </div>
        <div class="panel-content">
          <el-input
            v-model="resultDisplay"
            type="textarea"
            :rows="10"
            readonly
            class="result-textarea"
          />
        </div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { VideoPlay } from '@element-plus/icons-vue';
import { toolsApi } from '../../../api/index.js';
import type { ITools } from '@xyxandwxx/api-gateway';

const props = defineProps<{
  modelValue: boolean;
  tool?: ITools;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
}>();

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
});

const toolData = ref<ITools | null>(null);
const schemaDisplay = ref('');
const paramInput = ref('{}');
const testing = ref(false);
const hasResult = ref(false);
const resultDisplay = ref('');
const resultStatus = ref<'success' | 'error'>('success');

const dialogTitle = computed(() => {
  return toolData.value ? `测试工具: ${toolData.value.name}` : '测试工具';
});

// 监听 tool 变化
watch(() => props.tool, (newTool) => {
  if (newTool) {
    toolData.value = newTool;
    // 格式化显示参数 schema
    try {
      const schema = typeof newTool?.params === 'string'
        ? JSON.parse(newTool.params)
        : newTool.params;
      schemaDisplay.value = JSON.stringify(schema, null, 2);
    } catch (error) {
      schemaDisplay.value = String(newTool.params || '{}');
    }
    // 重置
    paramInput.value = '{}';
    hasResult.value = false;
    resultDisplay.value = '';
  }
}, { immediate: true });

const handleTest = async () => {
  if (!toolData.value) return;

  // 验证 JSON 格式
  let params: any;
  try {
    params = JSON.parse(paramInput.value);
  } catch (error) {
    ElMessage.error('参数格式错误，请输入有效的 JSON');
    return;
  }

  testing.value = true;
  hasResult.value = false;

  try {
    const response = await toolsApi.test(toolData.value.name, params);

    if (response.success) {
      resultStatus.value = 'success';
      resultDisplay.value = JSON.stringify(response.data, null, 2);
      ElMessage.success('测试执行成功');
    } else {
      resultStatus.value = 'error';
      resultDisplay.value = JSON.stringify({
        error: response.error || '执行失败',
        message: response.message
      }, null, 2);
      ElMessage.error(response.error || '测试执行失败');
    }
    hasResult.value = true;
  } catch (error: any) {
    resultStatus.value = 'error';
    resultDisplay.value = JSON.stringify({
      error: '请求失败',
      message: error.message || error.toString()
    }, null, 2);
    hasResult.value = true;
    ElMessage.error('测试请求失败');
  } finally {
    testing.value = false;
  }
};

const handleClose = () => {
  visible.value = false;
  hasResult.value = false;
  resultDisplay.value = '';
  paramInput.value = '{}';
};
</script>

<style scoped>
.test-tool-container {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.tool-info {
  padding: 16px;
  background: var(--el-fill-color-light);
  border-radius: 8px;
}

.tool-info h4 {
  margin: 0 0 8px 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.tool-description {
  margin: 0;
  font-size: 14px;
  color: var(--el-text-color-secondary);
}

.content-area {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.schema-panel,
.input-panel {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  overflow: hidden;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color);
}

.panel-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.panel-content {
  flex: 1;
  padding: 12px;
}

.schema-textarea :deep(.el-textarea__inner),
.input-textarea :deep(.el-textarea__inner),
.result-textarea :deep(.el-textarea__inner) {
  font-family: 'Courier New', Consolas, monospace;
  font-size: 13px;
  line-height: 1.6;
}

.schema-textarea :deep(.el-textarea__inner) {
  background-color: var(--el-fill-color-lighter);
  color: var(--el-text-color-regular);
}

.action-area {
  display: flex;
  justify-content: center;
  padding: 8px 0;
}

.result-area {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  overflow: hidden;
}

.result-textarea :deep(.el-textarea__inner) {
  background-color: var(--el-fill-color-lighter);
}
</style>
