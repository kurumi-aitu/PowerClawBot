<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  DArrowLeft, DArrowRight, VideoPlay, Document,
  Monitor as MonitorIcon, Iphone, FolderChecked, Clock, Link, FullScreen
} from '@element-plus/icons-vue'
import CodeEditor from './CodeEditor.vue'
import HistoryDrawer from './HistoryDrawer.vue'
import SaveSnapshotModal from './SaveSnapshotModal.vue'

// 版本快照类型
interface Version {
  id: string
  name: string
  desc: string
  time: string
  active: boolean
  code: string
}

const props = defineProps<{
  isSidebarOpen: boolean
}>()

const emit = defineEmits<{
  toggleSidebar: []
}>()

// 状态
const activeTab = ref<'preview' | 'code'>('preview')
const deviceView = ref<'desktop' | 'mobile'>('desktop')
const isHistoryOpen = ref(false)
const isSaveModalOpen = ref(false)
const versions = ref<Version[]>([])

// 预览 URL
const previewUrl = import.meta.env.VITE_PREVIEW_URL || ''

// 当前激活版本的代码
const currentCode = computed(() => {
  return versions.value.find(v => v.active)?.code || ''
})

// 保存版本快照
const handleSaveVersion = (name: string, desc: string) => {
  const newVersion: Version = {
    id: `v${versions.value.length + 1}`,
    name,
    desc,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    active: true,
    code: versions.value.find(v => v.active)?.code || ''
  }
  versions.value = [newVersion, ...versions.value.map(v => ({ ...v, active: false }))]
  isSaveModalOpen.value = false
  isHistoryOpen.value = true
}

// 恢复版本
const handleRestoreVersion = (id: string) => {
  versions.value = versions.value.map(v => ({ ...v, active: v.id === id }))
  isHistoryOpen.value = false
}

// 在新窗口打开预览
const handleOpenInNewWindow = () => {
  const url = import.meta.env.VITE_PREVIEW_URL || '#'
  window.open(url, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div class="workspace">
    <!-- 右侧顶部工具栏 -->
    <header class="workspace__toolbar">
      <!-- 左区：折叠按钮 + Tab 切换 -->
      <div class="workspace__toolbar-left">
        <el-button
          text
          size="small"
          @click="emit('toggleSidebar')"
          :title="isSidebarOpen ? '收起聊天栏（全屏）' : '展开聊天栏'"
        >
          <el-icon><DArrowLeft v-if="isSidebarOpen" /><DArrowRight v-else /></el-icon>
        </el-button>

        <el-radio-group v-model="activeTab" size="small" class="workspace__tabs">
          <el-radio-button value="preview">
            <el-icon><VideoPlay /></el-icon>
            <span>预览</span>
          </el-radio-button>
          <el-radio-button value="code">
            <el-icon><Document /></el-icon>
            <span>代码</span>
          </el-radio-button>
        </el-radio-group>
      </div>

      <!-- 右区：功能按钮 -->
      <div class="workspace__toolbar-right">
        <!-- Preview 模式下的设备视图切换 -->
        <template v-if="activeTab === 'preview'">
          <el-button-group class="workspace__device-switch">
            <el-button
              :type="deviceView === 'desktop' ? 'primary' : 'default'"
              size="small"
              text
              @click="deviceView = 'desktop'"
              title="桌面视图"
            >
              <el-icon><MonitorIcon /></el-icon>
            </el-button>
            <el-button
              :type="deviceView === 'mobile' ? 'primary' : 'default'"
              size="small"
              text
              @click="deviceView = 'mobile'"
              title="移动端视图"
            >
              <el-icon><Iphone /></el-icon>
            </el-button>
          </el-button-group>
          <el-divider direction="vertical" />
        </template>

        <!-- 版本控制按钮组 -->
        <el-button
          type="primary"
          size="small"
          text
          @click="isSaveModalOpen = true"
          title="保存当前快照"
        >
          <el-icon><FolderChecked /></el-icon>
          <span class="workspace__btn-text">保存快照</span>
        </el-button>
        <el-button
          size="small"
          text
          :type="isHistoryOpen ? 'primary' : 'default'"
          @click="isHistoryOpen = !isHistoryOpen"
          title="查看历史版本"
        >
          <el-icon><Clock /></el-icon>
          <span class="workspace__btn-text">历史</span>
        </el-button>

        <el-divider direction="vertical" />

        <!-- 在新标签页打开 -->
        <el-button
          size="small"
          text
          @click="handleOpenInNewWindow"
          title="在新浏览器标签页中打开"
        >
          <el-icon><Link /></el-icon>
        </el-button>
        <el-button
          size="small"
          text
          title="全屏"
        >
          <el-icon><FullScreen /></el-icon>
        </el-button>
      </div>
    </header>

    <!-- 内容区 -->
    <div class="workspace__content">
      <!-- 主工作区 -->
      <div class="workspace__main">
        <!-- 预览模式 -->
        <div v-if="activeTab === 'preview'" class="workspace__preview">
          <div
            class="workspace__preview-frame"
            :class="{ 'workspace__preview-frame--mobile': deviceView === 'mobile' }"
          >
            <!-- 桌面视图：模拟浏览器地址栏 -->
            <div v-if="deviceView === 'desktop'" class="workspace__address-bar">
              <div class="workspace__traffic-lights">
                <span class="workspace__traffic-light workspace__traffic-light--red" />
                <span class="workspace__traffic-light workspace__traffic-light--yellow" />
                <span class="workspace__traffic-light workspace__traffic-light--green" />
              </div>
              <div class="workspace__url-bar">localhost:5174</div>
            </div>
            <div class="workspace__preview-content">
              <iframe
                v-if="previewUrl"
                :src="previewUrl"
                class="workspace__iframe"
                title="预览"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              />
              <div v-else class="workspace__preview-empty">
                请配置 VITE_PREVIEW_URL 环境变量
              </div>
            </div>
          </div>
        </div>

        <!-- 代码模式 -->
        <div v-if="activeTab === 'code'" class="workspace__code">
          <CodeEditor :code="currentCode" />
        </div>
      </div>

      <!-- 版本历史抽屉 -->
      <HistoryDrawer
        :is-open="isHistoryOpen"
        :versions="versions"
        @close="isHistoryOpen = false"
        @restore="handleRestoreVersion"
      />
    </div>

    <!-- 保存快照 Modal -->
    <SaveSnapshotModal
      :is-open="isSaveModalOpen"
      @close="isSaveModalOpen = false"
      @save="handleSaveVersion"
    />
  </div>
</template>

<style scoped>
.workspace {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background-color: #0d1117;
  position: relative;
}

/* 工具栏 */
.workspace__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  height: 56px;
  border-bottom: 1px solid #30363d;
  background-color: #161B22;
  z-index: 10;
  flex-shrink: 0;
}

.workspace__toolbar-left,
.workspace__toolbar-right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.workspace__tabs {
  margin-left: 8px;
}

.workspace__tabs :deep(.el-radio-button__inner) {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  background: transparent;
  border-color: #30363d;
  color: #8b949e;
}

.workspace__tabs :deep(.el-radio-button__original-radio:checked + .el-radio-button__inner) {
  background-color: #30363d;
  border-color: #30363d;
  color: #e6edf3;
  box-shadow: -1px 0 0 0 #30363d;
}

.workspace__device-switch {
  margin-right: 4px;
}

.workspace__btn-text {
  margin-left: 4px;
}

/* 内容区 */
.workspace__content {
  flex: 1;
  overflow: hidden;
  position: relative;
  display: flex;
}

.workspace__main {
  flex: 1;
  height: 100%;
  overflow: hidden;
}

/* 预览模式 */
.workspace__preview {
  width: 100%;
  height: 100%;
  background-color: #0E1117;
  display: flex;
  align-items: stretch;
  padding: 8px;
  overflow-y: auto;
}

.workspace__preview-frame {
  background: #fff;
  color: #1f2937;
  border-radius: 12px;
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
  overflow: hidden;
  transition: all 0.3s;
  width: 100%;
  height: 100%;
}

.workspace__preview-frame--mobile {
  width: 375px;
  height: 812px;
  margin: auto;
}

.workspace__address-bar {
  height: 40px;
  background-color: #f3f4f6;
  border-bottom: 1px solid #e5e7eb;
  display: flex;
  align-items: center;
  padding: 0 16px;
  gap: 8px;
  flex-shrink: 0;
}

.workspace__traffic-lights {
  display: flex;
  gap: 6px;
}

.workspace__traffic-light {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.workspace__traffic-light--red { background-color: #f87171; }
.workspace__traffic-light--yellow { background-color: #fbbf24; }
.workspace__traffic-light--green { background-color: #34d399; }

.workspace__url-bar {
  flex: 1;
  text-align: center;
  background: #fff;
  color: #6b7280;
  font-size: 12px;
  padding: 4px 96px;
  border-radius: 6px;
  border: 1px solid #d1d5db;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}

.workspace__preview-content {
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.workspace__iframe {
  width: 100%;
  height: 100%;
  border: 0;
}

.workspace__preview-empty {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #6b7280;
  font-size: 14px;
}

/* 代码模式 */
.workspace__code {
  width: 100%;
  height: 100%;
}
</style>
