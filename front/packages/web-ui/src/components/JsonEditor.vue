<template>
  <div class="json-editor">
    <!-- 工具栏 -->
    <div class="json-editor-toolbar">
      <el-button-group>
        <el-button
          size="small"
          :type="mode === 'text' ? 'primary' : 'default'"
          @click="mode = 'text'"
        >
          文本
        </el-button>
        <el-button
          size="small"
          :type="mode === 'tree' ? 'primary' : 'default'"
          @click="switchToTree"
        >
          树形
        </el-button>
      </el-button-group>

      <template v-if="mode === 'text'">
        <el-button size="small" @click="formatJson" :disabled="!content">
          格式化
        </el-button>
        <el-button size="small" @click="compressJson" :disabled="!content">
          压缩
        </el-button>
      </template>

      <el-button v-if="!readonly" size="small" @click="clearContent" :disabled="!content">
        清空
      </el-button>

      <span v-if="errorMsg" class="json-error">{{ errorMsg }}</span>
      <span v-else-if="content && !errorMsg" class="json-valid">✓ JSON 格式正确</span>
    </div>

    <!-- 文本编辑模式 -->
    <div v-if="mode === 'text'" class="json-editor-text">
      <el-input
        v-model="content"
        type="textarea"
        :rows="rows"
        :placeholder="placeholder"
        :readonly="readonly"
        class="json-textarea"
        @input="onTextInput"
        @blur="onBlur"
      />
    </div>

    <!-- 树形视图模式 -->
    <div v-else class="json-editor-tree" :style="{ maxHeight: treeMaxHeight }">
      <vue-json-pretty
        v-if="parsedData !== null"
        v-model:data="parsedData"
        :editable="!readonly"
        editable-trigger="dblclick"
        :show-line="true"
        :show-line-number="true"
        :deep="expandDepth"
        :show-length="true"
        theme="light"
        @node-click="onNodeClick"
      />
      <div v-else class="json-tree-empty">
        <el-empty description="无有效 JSON 数据" :image-size="60" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import VueJsonPretty from 'vue-json-pretty';
import 'vue-json-pretty/lib/styles.css';

interface Props {
  modelValue: string | undefined;
  placeholder?: string;
  rows?: number;
  readonly?: boolean;
  expandDepth?: number;
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: '请输入 JSON 格式数据，例如: {"key": "value"}',
  rows: 4,
  readonly: false,
  expandDepth: 3,
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'change': [value: string, isValid: boolean];
}>();

const content = ref(props.modelValue || '');
const errorMsg = ref('');
const mode = ref<'text' | 'tree'>('text');
const parsedData = ref<any>(null);

// 树形视图最大高度，根据 rows 估算
const treeMaxHeight = computed(() => {
  return `${props.rows * 22 + 20}px`;
});

// 监听外部值变化
watch(() => props.modelValue, (val) => {
  if (val !== content.value) {
    content.value = val || '';
    validateJson(content.value);
    // 如果在树形模式下，同步更新 parsedData
    if (mode.value === 'tree') {
      syncParsedData();
    }
  }
});

// 监听 parsedData 变化（用户在树形视图中编辑后）
watch(parsedData, (newVal) => {
  if (mode.value === 'tree' && newVal !== null && !props.readonly) {
    try {
      const formatted = JSON.stringify(newVal, null, 2);
      if (formatted !== content.value) {
        content.value = formatted;
        errorMsg.value = '';
        emit('update:modelValue', formatted);
        emit('change', formatted, true);
      }
    } catch {
      // 忽略转换错误
    }
  }
}, { deep: true });

// 切换到树形视图
const switchToTree = () => {
  syncParsedData();
  mode.value = 'tree';
};

// 同步 parsedData
const syncParsedData = () => {
  if (!content.value || !content.value.trim()) {
    parsedData.value = null;
    return;
  }
  try {
    parsedData.value = JSON.parse(content.value);
    errorMsg.value = '';
  } catch (e: any) {
    parsedData.value = null;
    errorMsg.value = e.message || 'JSON 格式错误';
  }
};

// 文本输入处理
const onTextInput = (val: string) => {
  content.value = val;
  emit('update:modelValue', val);
  validateJson(val);
};

// 失去焦点时尝试格式化
const onBlur = () => {
  if (content.value && !errorMsg.value && !props.readonly) {
    try {
      const parsed = JSON.parse(content.value);
      const formatted = JSON.stringify(parsed, null, 2);
      if (formatted !== content.value) {
        content.value = formatted;
        emit('update:modelValue', formatted);
      }
    } catch {
      // 忽略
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
  parsedData.value = null;
  errorMsg.value = '';
  emit('update:modelValue', '');
};

// 节点点击事件
const onNodeClick = (_path: string, _data: any) => {
  // 可选：点击节点时的回调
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
  flex-wrap: wrap;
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

.json-editor-tree {
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  padding: 12px;
  overflow: auto;
  background: #fafafa;
}

.json-editor-tree :deep(.vjs-tree) {
  font-family: 'Courier New', Consolas, monospace;
  font-size: 13px;
}

.json-editor-tree :deep(.vjs-node) {
  line-height: 1.6;
}

.json-editor-tree :deep(.vjs-key) {
  color: #881391;
}

.json-editor-tree :deep(.vjs-value-string) {
  color: #c41a16;
}

.json-editor-tree :deep(.vjs-value-number) {
  color: #1c00cf;
}

.json-editor-tree :deep(.vjs-value-boolean) {
  color: #0d22aa;
}

.json-editor-tree :deep(.vjs-value-null) {
  color: #808080;
}

.json-editor-tree :deep(.vjs-edit-input) {
  font-family: 'Courier New', Consolas, monospace;
  font-size: 13px;
  border: 1px solid var(--el-color-primary);
  border-radius: 2px;
  padding: 0 4px;
  outline: none;
}

.json-tree-empty {
  padding: 20px;
  text-align: center;
}
</style>
