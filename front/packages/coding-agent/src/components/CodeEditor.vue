<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import * as monaco from 'monaco-editor'

const props = withDefaults(defineProps<{
  code: string
  fileName?: string
}>(), {
  fileName: 'TodoApp.jsx'
})

const editorContainerRef = ref<HTMLDivElement | null>(null)
const copied = ref(false)
let editor: monaco.editor.IStandaloneCodeEditor | null = null

// 初始化编辑器
onMounted(() => {
  if (!editorContainerRef.value) return

  editor = monaco.editor.create(editorContainerRef.value, {
    value: props.code,
    language: 'javascript',
    theme: 'vs-dark',
    readOnly: false,
    minimap: { enabled: true },
    fontSize: 13,
    lineHeight: 22,
    fontFamily: "'Cascadia Code', 'Fira Code', 'Consolas', monospace",
    scrollBeyondLastLine: false,
    wordWrap: 'on',
    tabSize: 2,
    automaticLayout: true
  })
})

// 监听代码变化
watch(() => props.code, (newCode) => {
  if (editor && editor.getValue() !== newCode) {
    editor.setValue(newCode)
  }
})

// 销毁编辑器
onBeforeUnmount(() => {
  editor?.dispose()
  editor = null
})

// 复制代码
const handleCopy = () => {
  navigator.clipboard.writeText(props.code)
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}
</script>

<template>
  <div class="code-editor">
    <div class="code-editor__body">
      <!-- 活动栏 (Activity Bar) -->
      <div class="code-editor__activity-bar">
        <el-icon :size="24" color="#fff"><Document /></el-icon>
        <el-icon :size="24" class="code-editor__icon-btn"><Search /></el-icon>
        <el-icon :size="24" class="code-editor__icon-btn"><Share /></el-icon>
        <el-icon :size="24" class="code-editor__icon-btn"><Grid /></el-icon>
        <div class="code-editor__activity-spacer" />
        <el-icon :size="24" class="code-editor__icon-btn"><Setting /></el-icon>
      </div>

      <!-- 资源管理器侧边栏 -->
      <div class="code-editor__sidebar">
        <div class="code-editor__sidebar-title">Explorer</div>
        <div class="code-editor__tree-item">
          <el-icon><ArrowRight /></el-icon>
          <el-icon color="#60a5fa"><Folder /></el-icon>
          <span>src</span>
        </div>
        <div class="code-editor__tree-item code-editor__tree-item--active">
          <span class="code-editor__tree-indent" />
          <el-icon color="#519aba"><Document /></el-icon>
          <span>{{ fileName }}</span>
        </div>
      </div>

      <!-- 编辑器主区域 -->
      <div class="code-editor__main">
        <!-- Tab 栏 -->
        <div class="code-editor__tabs">
          <div class="code-editor__tab code-editor__tab--active">
            <el-icon color="#519aba"><Document /></el-icon>
            <span>{{ fileName }}</span>
          </div>
          <div class="code-editor__tab-actions">
            <el-button
              text
              size="small"
              @click="handleCopy"
              class="code-editor__copy-btn"
            >
              <el-icon v-if="!copied"><CopyDocument /></el-icon>
              <el-icon v-else color="#89d185"><Select /></el-icon>
              <span>{{ copied ? '已复制' : '复制' }}</span>
            </el-button>
          </div>
        </div>

        <!-- 面包屑导航 -->
        <div class="code-editor__breadcrumb">
          <span class="code-editor__breadcrumb-item">src</span>
          <el-icon :size="14"><ArrowRight /></el-icon>
          <el-icon :size="12" color="#519aba"><Document /></el-icon>
          <span class="code-editor__breadcrumb-item">{{ fileName }}</span>
        </div>

        <!-- Monaco 编辑器容器 -->
        <div ref="editorContainerRef" class="code-editor__monaco" />
      </div>
    </div>

    <!-- 状态栏 -->
    <div class="code-editor__statusbar">
      <div class="code-editor__statusbar-left">
        <span class="code-editor__statusbar-item">
          <el-icon :size="12"><Share /></el-icon> main*
        </span>
        <span class="code-editor__statusbar-item">
          <el-icon :size="12"><Refresh /></el-icon> 0 <span class="code-editor__statusbar-warn">⚠ 0</span>
        </span>
      </div>
      <div class="code-editor__statusbar-right">
        <span class="code-editor__statusbar-item code-editor__statusbar-item--hidden-sm">UTF-8</span>
        <span class="code-editor__statusbar-item">
          <el-icon :size="12"><Document /></el-icon> JavaScript React
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.code-editor {
  width: 100%;
  height: 100%;
  background-color: #1e1e1e;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-family: system-ui, -apple-system, sans-serif;
}

.code-editor__body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

/* 活动栏 */
.code-editor__activity-bar {
  width: 48px;
  background-color: #333333;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 0;
  gap: 20px;
  color: #858585;
  flex-shrink: 0;
}

.code-editor__icon-btn {
  cursor: pointer;
  transition: color 0.2s;
}

.code-editor__icon-btn:hover {
  color: #fff;
}

.code-editor__activity-spacer {
  flex: 1;
}

/* 侧边栏 */
.code-editor__sidebar {
  width: 208px;
  background-color: #252526;
  border-right: 1px solid #1e1e1e;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

@media (max-width: 768px) {
  .code-editor__sidebar {
    display: none;
  }
}

.code-editor__sidebar-title {
  padding: 12px 16px;
  font-size: 11px;
  font-weight: 600;
  color: #cccccc;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.code-editor__tree-item {
  display: flex;
  align-items: center;
  padding: 4px;
  cursor: pointer;
  color: #cccccc;
  gap: 4px;
  font-size: 14px;
}

.code-editor__tree-item:hover {
  background-color: #2a2d2e;
}

.code-editor__tree-item--active {
  background-color: #37373d;
  color: #fff;
}

.code-editor__tree-item--active span:last-child {
  color: #93c5fd;
}

.code-editor__tree-indent {
  width: 20px;
}

/* 编辑器主区域 */
.code-editor__main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background-color: #1e1e1e;
}

/* Tab 栏 */
.code-editor__tabs {
  display: flex;
  height: 36px;
  background-color: #2d2d2d;
  overflow-x: auto;
  flex-shrink: 0;
  align-items: center;
}

.code-editor__tab {
  display: flex;
  align-items: center;
  padding: 0 12px;
  background-color: #1e1e1e;
  border-top: 1px solid #007acc;
  color: #cccccc;
  min-width: 140px;
  cursor: pointer;
  height: 100%;
  gap: 8px;
  font-size: 13px;
}

.code-editor__tab--active {
  color: #fff;
}

.code-editor__tab-actions {
  margin-left: auto;
  padding-right: 12px;
}

.code-editor__copy-btn {
  color: #cccccc !important;
  font-size: 12px;
}

/* 面包屑 */
.code-editor__breadcrumb {
  display: flex;
  align-items: center;
  padding: 0 16px;
  height: 22px;
  font-size: 12px;
  color: #969696;
  background-color: #1e1e1e;
  flex-shrink: 0;
  gap: 2px;
}

.code-editor__breadcrumb-item {
  cursor: pointer;
}

.code-editor__breadcrumb-item:hover {
  color: #cccccc;
}

/* Monaco 编辑器容器 */
.code-editor__monaco {
  flex: 1;
  overflow: hidden;
}

/* 状态栏 */
.code-editor__statusbar {
  height: 24px;
  background-color: #007acc;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  color: #fff;
  font-size: 11px;
  user-select: none;
  flex-shrink: 0;
}

.code-editor__statusbar-left,
.code-editor__statusbar-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.code-editor__statusbar-item {
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 3px;
  transition: background-color 0.2s;
}

.code-editor__statusbar-item:hover {
  background-color: rgba(255, 255, 255, 0.2);
}

.code-editor__statusbar-warn {
  opacity: 0.8;
  margin-left: 4px;
}

@media (max-width: 640px) {
  .code-editor__statusbar-item--hidden-sm {
    display: none;
  }
}
</style>
