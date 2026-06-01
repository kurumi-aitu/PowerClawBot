<template>
  <div class="workspace-container">
    <el-row :gutter="0" class="workspace-layout">
      <!-- 左侧文件树 -->
      <el-col :span="8" class="file-tree-panel">
        <div class="panel-header">
          <el-icon class="header-icon"><Folder /></el-icon>
          <span class="header-title">{{ t('workspace.fileTree') }}</span>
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
        </div>
        <div class="dir-path" v-if="workspaceDir">
          <el-icon><FolderOpened /></el-icon>
          <span class="path-text" :title="workspaceDir">{{ workspaceDir }}</span>
        </div>
        <div class="tree-content">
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
          <FileTreeNode
            v-else
            v-for="node in treeData"
            :key="node.path"
            :node="node"
            :level="0"
            :selected-path="selectedFile?.path"
            @select="handleSelect"
            @toggle="handleToggle"
          />
        </div>
      </el-col>

      <!-- 右侧预览区 -->
      <el-col :span="16" class="preview-panel">
        <div class="panel-header">
          <el-icon class="header-icon"><View /></el-icon>
          <span class="header-title">{{ t('workspace.preview') }}</span>
        </div>
        <div class="preview-content">
          <div v-if="!selectedFile" class="empty-preview">
            <el-icon class="empty-icon"><Document /></el-icon>
            <p>{{ t('workspace.selectFileHint') }}</p>
          </div>
          <template v-else>
            <!-- Markdown 预览 -->
            <div v-if="isMarkdownFile" class="markdown-preview">
              <div class="file-info-bar">
                <span class="file-name">{{ selectedFile.name }}</span>
                <span class="file-size">{{ formatFileSize(selectedFile.size) }}</span>
              </div>
              <div class="markdown-body" v-html="renderMarkdown(fileContent)" />
            </div>
            <!-- 图片预览 -->
            <div v-else-if="isImageFile" class="image-preview">
              <div class="file-info-bar">
                <span class="file-name">{{ selectedFile.name }}</span>
                <span class="file-size">{{ formatFileSize(selectedFile.size) }}</span>
              </div>
              <img :src="imageUrl" :alt="selectedFile.name" class="preview-image" />
            </div>
            <!-- 其他文件 -->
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
          </template>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import MarkdownIt from 'markdown-it';
import {
  Folder,
  FolderOpened,
  Refresh,
  Loading,
  InfoFilled,
  View,
  Document,
  Download
} from '@element-plus/icons-vue';
import { workspaceApi, messagesApi } from '../../api/index.js';
import { useChatStore } from '../../stores/index.js';
import FileTreeNode from './FileTreeNode.vue';

const { t } = useI18n();
const chatStore = useChatStore();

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

// 状态
const workspaceDir = ref<string>('');
const treeData = ref<TreeNode[]>([]);
const loading = ref(false);
const selectedFile = ref<TreeNode | null>(null);
const fileContent = ref('');
const imageUrl = ref('');

// 当前 sessionId
const currentSessionId = computed(() => chatStore.sessionId);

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
  return ext === 'md' || ext === 'markdown';
});

const isImageFile = computed(() => {
  if (!selectedFile.value) return false;
  const ext = getFileExtension(selectedFile.value.name);
  return ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext);
});

// 初始化
onMounted(() => {
  loadWorkspaceDir();
});

// sessionId 可能异步加载，监听变化后自动刷新
watch(currentSessionId, (newVal, oldVal) => {
  if (newVal && newVal !== oldVal) {
    loadWorkspaceDir();
  }
});

// 获取工作目录
const loadWorkspaceDir = async () => {
  loading.value = true;
  try {
    const sid = currentSessionId.value;
    if (!sid) {
      console.warn('[Workspace] No active sessionId');
      return;
    }

    // 使用 messagesApi 获取 session overview（需要 sessionId）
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
    const sid = currentSessionId.value;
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
  loadFiles('');
};

// 处理节点选择
const handleSelect = async (node: TreeNode) => {
  selectedFile.value = node;
  fileContent.value = '';
  imageUrl.value = '';

  if (node.isDirectory) {
    return;
  }

  // Markdown 文件
  if (isMarkdownFile.value) {
    try {
      const sid = currentSessionId.value;
      if (!sid) return;
      const res = await workspaceApi.readFile(node.relativePath, sid);
      if (res.success && res.data) {
        fileContent.value = res.data;
      }
    } catch (error) {
      console.error('Failed to read markdown:', error);
      ElMessage.error(t('workspace.readFailed'));
    }
    return;
  }

  // 图片文件
  if (isImageFile.value) {
    try {
      const sid = currentSessionId.value;
      if (!sid) return;
      const blob = await workspaceApi.downloadFile(node.relativePath, sid) as unknown as Blob;
      imageUrl.value = URL.createObjectURL(blob);
    } catch (error) {
      console.error('Failed to load image:', error);
      ElMessage.error(t('workspace.loadImageFailed'));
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
    const sid = currentSessionId.value;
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

// 树节点类型
export interface TreeNode {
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
</script>

<style scoped>
.workspace-container {
  height: 100%;
  padding: 16px;
}

.workspace-layout {
  height: 100%;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  overflow: hidden;
}

.file-tree-panel {
  height: 100%;
  border-right: 1px solid var(--el-border-color);
  display: flex;
  flex-direction: column;
  background-color: var(--el-bg-color);
}

.preview-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--el-bg-color-page);
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--el-border-color);
  background-color: var(--el-bg-color);
}

.header-icon {
  font-size: 18px;
  color: var(--el-color-primary);
}

.header-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  flex: 1;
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
}

.path-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.tree-content {
  flex: 1;
  overflow-y: auto;
  padding: 8px 0;
}

.preview-content {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

.loading-state,
.empty-state,
.empty-preview {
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

/* Markdown 预览样式 */
.markdown-preview {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.file-info-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background-color: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color);
  border-radius: 6px 6px 0 0;
  border-bottom: none;
}

.file-name {
  font-weight: 600;
  font-size: 14px;
  color: var(--el-text-color-primary);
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
