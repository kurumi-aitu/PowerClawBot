<template>
  <div v-if="visible" class="workspace-sidebar" :class="{ open: visible, resizing: isResizing }" :style="{ width: sidebarWidth + 'px' }">
    <!-- 拖拽调整宽度手柄 -->
    <div class="resize-handle" @mousedown="startResize" title="拖拽调整宽度" />
    <!-- 头部栏 -->
    <div class="sidebar-header">
      <!-- 文件树模式 -->
      <template v-if="viewMode === 'tree'">
        <div class="header-left">
          <el-icon class="header-icon"><Folder /></el-icon>
          <span class="header-title">{{ t('workspace.fileTree') }}</span>
        </div>
        <div class="header-actions">
          <el-button
            v-if="workspaceDir"
            type="primary"
            size="small"
            text
            :icon="Refresh"
            @click="refreshFiles"
          >
            {{ t('common.refresh') }}
          </el-button>
          <el-button
            type="info"
            size="small"
            text
            :icon="Close"
            @click="handleClose"
          >
            {{ t('common.close') }}
          </el-button>
        </div>
      </template>

      <!-- 预览模式 -->
      <template v-else>
        <div class="header-left">
          <el-button
            type="primary"
            size="small"
            text
            :icon="ArrowLeft"
            @click="handleBackToTree"
          >
            {{ t('common.back') }}
          </el-button>
          <span class="header-title file-name">{{ selectedFile?.name }}</span>
        </div>
        <div class="header-actions">
          <el-button
            type="info"
            size="small"
            text
            :icon="Close"
            @click="handleClose"
          >
            {{ t('common.close') }}
          </el-button>
        </div>
      </template>
    </div>


    <!-- 内容区 -->
    <div class="sidebar-content">
      <!-- 文件树模式 -->
      <template v-if="viewMode === 'tree'">
        <div v-if="loading" class="loading-state">
          <el-icon class="spinning"><Loading /></el-icon>
          <span>{{ t('common.loading') }}</span>
        </div>
        <div v-else-if="!workspaceDir" class="empty-state">
          <el-icon class="empty-icon"><InfoFilled /></el-icon>
          <p>{{ t('workspace.noSession') }}</p>
        </div>
        <div v-else-if="treeData.length === 0" class="empty-state">
          <el-icon class="empty-icon"><Folder /></el-icon>
          <p>{{ t('workspace.emptyDir') }}</p>
        </div>
        <div v-else class="tree-list">
          <FileTreeNode
            v-for="node in treeData"
            :key="node.path"
            :node="node"
            :level="0"
            :selected-path="selectedFile?.path"
            @select="handleSelect"
            @toggle="handleToggle"
          />
        </div>
      </template>

      <!-- 预览模式 -->
      <template v-else-if="selectedFile">
        <div class="preview-container">
          <!-- 文件大小超限提示 -->
          <div v-if="isFileTooLarge" class="file-download">
            <el-icon class="download-icon warning"><Warning /></el-icon>
            <h3>{{ selectedFile.name }}</h3>
            <p class="file-meta warning">
              文件过大（{{ formatFileSize(selectedFile.size) }}）<br>
              超过预览限制（10MB）
            </p>
            <el-button type="primary" :icon="Download" @click="downloadFile">
              {{ t('workspace.download') }}
            </el-button>
          </div>

          <!-- Markdown 预览 -->
          <div v-else-if="isMarkdownFile && fileContent" class="markdown-preview">
            <div class="file-info-bar">
              <span class="file-size">{{ formatFileSize(selectedFile.size) }}</span>
            </div>
            <div class="markdown-body" v-html="renderMarkdown(fileContent)" />
          </div>

          <!-- 图片预览 -->
          <div v-else-if="isImageFile && imageUrl" class="image-preview">
            <div class="file-info-bar">
              <span class="file-size">{{ formatFileSize(selectedFile.size) }}</span>
            </div>
            <img :src="imageUrl" :alt="selectedFile.name" class="preview-image" />
          </div>

          <!-- 文本文件预览（非 Markdown） -->
          <div v-else-if="isPreviewableTextFile && fileContent" class="text-preview">
            <div class="file-info-bar">
              <span class="file-ext">{{ getFileExtension(selectedFile.name).toUpperCase() }} File</span>
              <span class="file-size">{{ fileContent.split('\n').length }} lines · {{ formatFileSize(selectedFile.size) }}</span>
            </div>
            <pre class="text-content">{{ fileContent }}</pre>
          </div>

          <!-- 其他不可预览文件 -->
          <div v-else class="file-download">
            <el-icon class="download-icon"><Document /></el-icon>
            <h3>{{ selectedFile.name }}</h3>
            <p class="file-meta">
              {{ t('workspace.fileSize') }}: {{ formatFileSize(selectedFile.size) }}<br>
              {{ t('workspace.modifiedAt') }}: {{ formatTime(selectedFile.mtime) }}
            </p>
            <el-button type="primary" :icon="Download" @click="downloadFile">
              {{ t('workspace.download') }}
            </el-button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import MarkdownIt from 'markdown-it';
import {
  Folder,
  Refresh,
  Loading,
  InfoFilled,
  Document,
  Download,
  Close,
  ArrowLeft,
  Warning
} from '@element-plus/icons-vue';
import { workspaceApi, messagesApi } from '../../../api/index.js';
import FileTreeNode from '../../Workspace/FileTreeNode.vue';

interface TreeNode {
  name: string;
  path: string;
  relativePath: string;
  isDirectory: boolean;
  size: number;
  mtime: number;
  expanded: boolean;
  children: TreeNode[];
  loaded: boolean;
}

const props = defineProps<{
  visible: boolean;
  sessionId: string;
}>();

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void;
}>();

const { t } = useI18n();

// Markdown 渲染器
const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true
});

const renderMarkdown = (content: string) => {
  if (!content) return '';
  return md.render(content);
};

// 视图模式
type ViewMode = 'tree' | 'preview';
const viewMode = ref<ViewMode>('tree');

// 状态
const workspaceDir = ref<string>('');
const treeData = ref<TreeNode[]>([]);
const loading = ref(false);
const selectedFile = ref<TreeNode | null>(null);
const fileContent = ref('');
const imageUrl = ref('');

// 侧边栏宽度（支持拖拽调整）
const MIN_WIDTH = 360;
const MAX_WIDTH = 900;
const DEFAULT_WIDTH = 520;
const sidebarWidth = ref(DEFAULT_WIDTH);
const isResizing = ref(false);

// 开始拖拽调整宽度
const startResize = (e: MouseEvent) => {
  isResizing.value = true;
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
  e.preventDefault();
};

// 拖拽中
const onResize = (e: MouseEvent) => {
  if (!isResizing.value) return;
  // sidebar 在右侧，宽度 = 视口右边界 - 鼠标位置
  const newWidth = window.innerWidth - e.clientX;
  sidebarWidth.value = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, newWidth));
};

// 结束拖拽
const stopResize = () => {
  if (!isResizing.value) return;
  isResizing.value = false;
  document.body.style.cursor = '';
  document.body.style.userSelect = '';
};

// 全局鼠标事件监听
window.addEventListener('mousemove', onResize);
window.addEventListener('mouseup', stopResize);

// 文件大小限制：10MB
const MAX_PREVIEW_SIZE = 10 * 1024 * 1024;

// 文本文件扩展名（可预览）
const TEXT_EXTENSIONS = [
  'md', 'markdown', 'txt', 'text',
  'json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'config',
  'js', 'jsx', 'ts', 'tsx', 'vue', 'svelte',
  'html', 'htm', 'css', 'scss', 'sass', 'less',
  'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'php', 'py', 'rb', 'go', 'rs', 'swift', 'kt',
  'sh', 'bash', 'zsh', 'fish', 'bat', 'cmd', 'ps1',
  'sql', 'graphql', 'proto',
  'log', 'env', 'gitignore', 'dockerignore', 'editorconfig',
  'csv', 'tsv'
];

// Office 文件扩展名（不可预览）
const OFFICE_EXTENSIONS = [
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
  'odt', 'ods', 'odp'
];

// 二进制文件扩展名（不可预览）
const BINARY_EXTENSIONS = [
  'exe', 'dll', 'so', 'dylib', 'bin',
  'zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz',
  'pdf', 'epub', 'mobi',
  'mp3', 'mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm',
  'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'
];

// 文件类型判断
const getFileExtension = (fileName: string): string => {
  const lastDotIndex = fileName.lastIndexOf('.');
  if (lastDotIndex === -1 || lastDotIndex === fileName.length - 1) {
    return '';
  }
  return fileName.substring(lastDotIndex + 1).toLowerCase();
};

const isMarkdownFile = computed(() => {
  if (!selectedFile.value) return false;
  const ext = getFileExtension(selectedFile.value.name);
  return ['md', 'markdown'].includes(ext);
});

const isImageFile = computed(() => {
  if (!selectedFile.value) return false;
  const ext = getFileExtension(selectedFile.value.name);
  return ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext);
});

// 判断是否为可预览的文本文件
const isTextFile = (file: TreeNode | null): boolean => {
  if (!file) return false;
  const ext = getFileExtension(file.name);

  // 检查文件大小
  if (file.size > MAX_PREVIEW_SIZE) return false;

  // 排除 Office 文件
  if (OFFICE_EXTENSIONS.includes(ext)) return false;

  // 排除已知的二进制文件
  if (BINARY_EXTENSIONS.includes(ext)) return false;

  // 检查是否在文本扩展名列表中
  return TEXT_EXTENSIONS.includes(ext);
};

const isPreviewableTextFile = computed(() => {
  return isTextFile(selectedFile.value);
});

const isFileTooLarge = computed(() => {
  return selectedFile.value ? selectedFile.value.size > MAX_PREVIEW_SIZE : false;
});

// 监听侧边栏打开状态，打开时加载数据
watch(() => props.visible, (newVal) => {
  if (newVal) {
    loadWorkspaceDir();
  }
});

// 监听 sessionId 变化
watch(() => props.sessionId, () => {
  if (props.visible) {
    loadWorkspaceDir();
  }
});

// 获取工作目录
const loadWorkspaceDir = async () => {
  loading.value = true;
  try {
    const sid = props.sessionId;
    if (!sid) {
      console.warn('[WorkspaceSidebar] No active sessionId');
      return;
    }

    const sessionRes = await messagesApi.getSessionOverview(sid);
    if (sessionRes.success && sessionRes.data?.workspaceDir) {
      workspaceDir.value = sessionRes.data.workspaceDir;
    }

    if (workspaceDir.value) {
      await loadFiles('');
    }
  } catch (error) {
    console.error('Failed to load workspace dir:', error);
    ElMessage.error(t('workspace.loadFailed'));
  } finally {
    loading.value = false;
  }
};

// 加载文件列表
const loadFiles = async (relativePath: string) => {
  try {
    const sid = props.sessionId;
    if (!sid) return;
    const res = await workspaceApi.listFiles(relativePath, sid);
    if (res.success && res.data) {
      const parent = findParentNode(treeData.value, relativePath);
      const nodes = res.data.map(item => ({
        name: item.name,
        path: relativePath ? `${relativePath}/${item.name}` : item.name,
        relativePath: relativePath ? `${relativePath}/${item.name}` : item.name,
        isDirectory: item.isDirectory,
        size: item.size,
        mtime: item.mtime,
        expanded: false,
        children: [] as TreeNode[],
        loaded: false
      }));

      if (parent) {
        parent.children = nodes;
        parent.loaded = true;
      } else if (relativePath === '') {
        treeData.value = nodes;
      }
    }
  } catch (error) {
    console.error('Failed to load files:', error);
    ElMessage.error(t('workspace.loadFilesFailed'));
  }
};

// 查找父节点
const findParentNode = (nodes: TreeNode[], relativePath: string): TreeNode | null => {
  if (!relativePath) return null;
  for (const node of nodes) {
    if (node.relativePath === relativePath) return node;
    if (node.children.length > 0) {
      const found = findParentNode(node.children, relativePath);
      if (found) return found;
    }
  }
  return null;
};

// 刷新
const refreshFiles = () => {
  treeData.value = [];
  selectedFile.value = null;
  fileContent.value = '';
  imageUrl.value = '';
  viewMode.value = 'tree';
  loadFiles('');
};

// 处理节点选择
const handleSelect = async (node: TreeNode) => {
  if (node.isDirectory) {
    return;
  }

  selectedFile.value = node;
  fileContent.value = '';
  imageUrl.value = '';
  viewMode.value = 'preview';

  // 检查文件大小
  if (node.size > MAX_PREVIEW_SIZE) {
    console.log('File too large for preview:', node.size);
    return;
  }

  // 图片文件
  if (isImageFile.value) {
    try {
      const sid = props.sessionId;
      if (!sid) return;
      const blob = await workspaceApi.downloadFile(node.relativePath, sid) as unknown as Blob;
      imageUrl.value = URL.createObjectURL(blob);
    } catch (error) {
      console.error('Failed to load image:', error);
      ElMessage.error(t('workspace.loadImageFailed'));
    }
    return;
  }

  // 文本文件（包括 Markdown）
  if (isTextFile(node)) {
    try {
      const sid = props.sessionId;
      if (!sid) return;
      const res = await workspaceApi.readFile(node.relativePath, sid);
      if (res.success && res.data) {
        fileContent.value = res.data;
      }
    } catch (error) {
      console.error('Failed to read file:', error);
      ElMessage.error(t('workspace.readFailed'));
    }
    return;
  }
};

// 处理目录展开/收起
const handleToggle = async (node: TreeNode) => {
  if (!node.isDirectory) return;

  node.expanded = !node.expanded;

  if (node.expanded && !node.loaded) {
    await loadFiles(node.relativePath);
  }
};

// 下载文件
const downloadFile = async () => {
  if (!selectedFile.value) return;
  try {
    const sid = props.sessionId;
    if (!sid) return;
    const blob = await workspaceApi.downloadFile(selectedFile.value.relativePath, sid) as unknown as Blob;
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = selectedFile.value.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    ElMessage.success(t('workspace.downloadSuccess'));
  } catch (error) {
    console.error('Failed to download file:', error);
    ElMessage.error(t('workspace.downloadFailed'));
  }
};

// 格式化文件大小
const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

// 格式化时间
const formatTime = (timestamp: number): string => {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleString();
};

// 返回文件树
const handleBackToTree = () => {
  viewMode.value = 'tree';
  fileContent.value = '';
  imageUrl.value = '';
};

// 关闭侧边栏
const handleClose = () => {
  emit('update:visible', false);
  // 延迟重置状态，等待关闭动画完成
  setTimeout(() => {
    viewMode.value = 'tree';
    selectedFile.value = null;
    fileContent.value = '';
    imageUrl.value = '';
  }, 300);
};
</script>

<style scoped>
.workspace-sidebar {
  position: absolute;
  top: 0;
  right: 0;
  height: 100%;
  background: var(--el-bg-color);
  border-left: 1px solid var(--el-border-color);
  box-shadow: -2px 0 8px rgba(0, 0, 0, 0.1);
  transform: translateX(100%);
  transition: transform 0.3s ease;
  z-index: 100;
  display: flex;
  flex-direction: column;
}

.workspace-sidebar.open {
  transform: translateX(0);
}

/* 拖拽时禁用 transform transition，避免闪烁 */
.workspace-sidebar.resizing {
  transition: none;
}

/* 拖拽调整宽度手柄 */
.resize-handle {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 5px;
  cursor: col-resize;
  background: transparent;
  z-index: 101;
  transition: background-color 0.2s;
}

.resize-handle:hover {
  background: var(--el-color-primary);
}

.workspace-sidebar.resizing .resize-handle {
  background: var(--el-color-primary);
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--el-border-color);
  background-color: var(--el-bg-color);
  flex-shrink: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.header-icon {
  font-size: 18px;
  color: var(--el-color-primary);
  flex-shrink: 0;
}

.header-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.header-title.file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.dir-path {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--el-border-color-light);
  background-color: var(--el-fill-color-light);
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.path-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.sidebar-content {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}

.tree-list {
  padding: 8px 0;
}

.loading-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: var(--el-text-color-secondary);
  gap: 12px;
}

.empty-icon {
  font-size: 48px;
  opacity: 0.5;
}

.spinning {
  animation: spin 1s linear infinite;
  font-size: 24px;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* 预览容器 */
.preview-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 16px;
}

/* Markdown 预览 */
.markdown-preview {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.file-info-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding: 8px 12px;
  background-color: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color);
  border-radius: 6px 6px 0 0;
  border-bottom: none;
}

.file-size {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.markdown-body {
  flex: 1;
  padding: 16px;
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 0 0 6px 6px;
  overflow-y: auto;
  line-height: 1.6;
}

.markdown-body :deep(h1),
.markdown-body :deep(h2),
.markdown-body :deep(h3),
.markdown-body :deep(h4),
.markdown-body :deep(h5),
.markdown-body :deep(h6) {
  margin-top: 16px;
  margin-bottom: 12px;
  color: var(--el-text-color-primary);
}

.markdown-body :deep(p) {
  margin: 8px 0;
  color: var(--el-text-color-regular);
}

.markdown-body :deep(pre) {
  background-color: var(--el-fill-color);
  padding: 12px;
  border-radius: 6px;
  overflow-x: auto;
}

.markdown-body :deep(code) {
  background-color: var(--el-fill-color);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'Courier New', Consolas, monospace;
  font-size: 0.9em;
}

.markdown-body :deep(pre code) {
  background: none;
  padding: 0;
}

.markdown-body :deep(ul),
.markdown-body :deep(ol) {
  margin: 8px 0;
  padding-left: 24px;
}

.markdown-body :deep(li) {
  margin: 4px 0;
}

.markdown-body :deep(table) {
  border-collapse: collapse;
  width: 100%;
  margin: 12px 0;
}

.markdown-body :deep(th),
.markdown-body :deep(td) {
  border: 1px solid var(--el-border-color);
  padding: 8px 12px;
  text-align: left;
}

.markdown-body :deep(th) {
  background-color: var(--el-fill-color-light);
  font-weight: 600;
}

.markdown-body :deep(blockquote) {
  border-left: 4px solid var(--el-color-primary);
  padding-left: 12px;
  margin: 12px 0;
  color: var(--el-text-color-secondary);
}

.markdown-body :deep(img) {
  max-width: 100%;
  border-radius: 4px;
}

.markdown-body :deep(a) {
  color: var(--el-color-primary);
  text-decoration: none;
}

.markdown-body :deep(a:hover) {
  text-decoration: underline;
}

/* 图片预览 */
.image-preview {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.preview-image {
  flex: 1;
  object-fit: contain;
  background-color: var(--el-fill-color-dark);
  border: 1px solid var(--el-border-color);
  border-radius: 0 0 6px 6px;
  max-height: calc(100% - 40px);
}

/* 文件下载 */
.file-download {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 16px;
  text-align: center;
}

.download-icon {
  font-size: 64px;
  color: var(--el-color-primary);
  opacity: 0.8;
}

.file-meta {
  color: var(--el-text-color-secondary);
  font-size: 14px;
  line-height: 1.8;
}
</style>
