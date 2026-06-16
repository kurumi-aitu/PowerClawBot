<template>
  <div class="json-editor">
    <div class="json-editor-toolbar">
      <el-button size="small" @click="formatJson" :disabled="!modelValue">
        格式化
      </el-button>
      <el-button size="small" @click="compressJson" :disabled="!modelValue">
        压缩
      </el-button>
      <el-button size="small" @click="clearContent" :disabled="!modelValue">
        清空
      </el-button>
      <span v-if="errorMsg" class="json-error">{{ errorMsg }}</span>
      <span v-else-if="modelValue && !errorMsg" class="json-valid">✓ JSON 格式正确</span>
    </div>
    <el-input
      v-model="content"
      type="textarea"
      :rows="rows"
      :placeholder="placeholder"
      class="json-textarea"
      @input="onInput"
      @blur="onBlur"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue';

interface Props {
  modelValue: string | undefined;
  placeholder?: string;
  rows?: number;
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: '请输入 JSON 格式数据，例如: {"key": "value"}',
  rows: 4
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'change': [value: string, isValid: boolean];
}>();

const content = ref(props.modelValue || '');
const errorMsg = ref('');

// 监听外部值变化
watch(() => props.modelValue, (val) => {
  if (val !== content.value) {
    content.value = val || '';
    validateJson(content.value);
  }
});

// 输入时验证
const onInput = (val: string) => {
  content.value = val;
  emit('update:modelValue', val);
  validateJson(val);
};

// 失去焦点时尝试格式化
const onBlur = () => {
  if (content.value && !errorMsg.value) {
    try {
      const parsed = JSON.parse(content.value);
      const formatted = JSON.stringify(parsed, null, 2);
      if (formatted !== content.value) {
        content.value = formatted;
        emit('update:modelValue', formatted);
      }
    } catch {
      // 忽略，已经在 onInput 中验证过了
    }
  }
};

// 验证 JSON
const validateJson = (val: string) => {
  if (!val || !val.trim()) {
    errorMsg.value = '';
    emit('change', val, true);
    return;
  }

  try {
    JSON.parse(val);
    errorMsg.value = '';
    emit('change', val, true);
  } catch (e: any) {
    errorMsg.value = e.message || 'JSON 格式错误';
    emit('change', val, false);
  }
};

// 格式化 JSON
const formatJson = () => {
  if (!content.value) return;
  try {
    const parsed = JSON.parse(content.value);
    const formatted = JSON.stringify(parsed, null, 2);
    content.value = formatted;
    emit('update:modelValue', formatted);
    errorMsg.value = '';
  } catch (e: any) {
    errorMsg.value = e.message || 'JSON 格式错误，无法格式化';
  }
};

// 压缩 JSON
const compressJson = () => {
  if (!content.value) return;
  try {
    const parsed = JSON.parse(content.value);
    const compressed = JSON.stringify(parsed);
    content.value = compressed;
    emit('update:modelValue', compressed);
    errorMsg.value = '';
  } catch (e: any) {
    errorMsg.value = e.message || 'JSON 格式错误，无法压缩';
  }
};

// 清空内容
const clearContent = () => {
  content.value = '';
  errorMsg.value = '';
  emit('update:modelValue', '');
};
</script>

<style scoped>
.json-editor {
  width: 100%;
}

.json-editor-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.json-error {
  color: var(--el-color-danger);
  font-size: 12px;
  margin-left: 8px;
}

.json-valid {
  color: var(--el-color-success);
  font-size: 12px;
  margin-left: 8px;
}

.json-textarea :deep(.el-textarea__inner) {
  font-family: 'Courier New', Consolas, monospace;
  font-size: 13px;
  line-height: 1.5;
}
</style>
