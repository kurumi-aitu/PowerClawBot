<template>
  <div class="markdown-editor">
    <div class="editor-pane">
      <div class="editor-header">
        <span class="header-title">编辑</span>
        <div class="toolbar">
          <el-button-group size="small">
            <el-button @click="insertMarkdown('**', '**')" title="粗体">
              <strong>B</strong>
            </el-button>
            <el-button @click="insertMarkdown('*', '*')" title="斜体">
              <em>I</em>
            </el-button>
            <el-button @click="insertMarkdown('`', '`')" title="代码">
              <code>&lt;/&gt;</code>
            </el-button>
            <el-button @click="insertMarkdown('\n```\n', '\n```\n')" title="代码块">
              { }
            </el-button>
          </el-button-group>
        </div>
      </div>
      <el-input
        ref="textareaRef"
        v-model="localContent"
        type="textarea"
        :rows="20"
        class="editor-textarea"
        :placeholder="placeholder"
        @input="handleInput"
      />
    </div>
    <div class="preview-pane">
      <div class="preview-header">
        <span class="header-title">预览</span>
      </div>
      <div class="preview-content" v-html="renderedHtml"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import MarkdownIt from 'markdown-it';

interface Props {
  modelValue: string;
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  placeholder: '输入 Markdown 内容...'
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const textareaRef = ref();
const localContent = ref(props.modelValue);
const md = new MarkdownIt();

// 防抖更新
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

const handleInput = () => {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    emit('update:modelValue', localContent.value);
  }, 300);
};

// 渲染 Markdown
const renderedHtml = computed(() => {
  return md.render(localContent.value || '');
});

// 监听外部变化
watch(() => props.modelValue, (newVal) => {
  if (newVal !== localContent.value) {
    localContent.value = newVal;
  }
});

// 插入 Markdown 格式
const insertMarkdown = (before: string, after: string) => {
  const textarea = textareaRef.value?.textarea;
  if (!textarea) return;

  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const selectedText = localContent.value.substring(start, end);
  const newText =
    localContent.value.substring(0, start) +
    before +
    selectedText +
    after +
    localContent.value.substring(end);

  localContent.value = newText;
  emit('update:modelValue', newText);

  // 恢复光标位置
  setTimeout(() => {
    textarea.focus();
    textarea.setSelectionRange(
      start + before.length,
      end + before.length
    );
  }, 0);
};
</script>

<style scoped>
.markdown-editor {
  display: flex;
  gap: 16px;
  height: 100%;
  min-height: 500px;
}

.editor-pane,
.preview-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  overflow: hidden;
  background-color: var(--el-bg-color);
}

.editor-header,
.preview-header {
  padding: 12px 16px;
  background-color: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-title {
  font-weight: 600;
  font-size: 14px;
  color: var(--el-text-color-primary);
}

.toolbar {
  display: flex;
  gap: 8px;
}

.editor-textarea {
  flex: 1;
}

.editor-textarea :deep(.el-textarea__inner) {
  border: none;
  border-radius: 0;
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 14px;
  line-height: 1.6;
  resize: none;
  height: 100%;
}

.preview-content {
  flex: 1;
  padding: 16px;
  overflow-y: auto;
  line-height: 1.6;
  font-size: 14px;
}

.preview-content :deep(h1),
.preview-content :deep(h2),
.preview-content :deep(h3),
.preview-content :deep(h4),
.preview-content :deep(h5),
.preview-content :deep(h6) {
  margin: 16px 0 8px 0;
  font-weight: 600;
}

.preview-content :deep(p) {
  margin: 8px 0;
}

.preview-content :deep(code) {
  background-color: var(--el-fill-color-light);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: 0.9em;
}

.preview-content :deep(pre) {
  background-color: var(--el-fill-color-light);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 12px 0;
}

.preview-content :deep(pre code) {
  background: none;
  padding: 0;
}

.preview-content :deep(ul),
.preview-content :deep(ol) {
  padding-left: 24px;
  margin: 8px 0;
}

.preview-content :deep(blockquote) {
  border-left: 4px solid var(--el-color-primary);
  padding-left: 16px;
  margin: 12px 0;
  color: var(--el-text-color-secondary);
}

.preview-content :deep(a) {
  color: var(--el-color-primary);
  text-decoration: none;
}

.preview-content :deep(a:hover) {
  text-decoration: underline;
}
</style>
