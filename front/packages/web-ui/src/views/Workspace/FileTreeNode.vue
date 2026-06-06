<template>
  <div class="tree-node">
    <div
      class="node-content"
      :class="{ 'is-directory': node.isDirectory, 'is-selected': isSelected, 'is-expanded': node.expanded }"
      :style="{ paddingLeft: `${level * 16 + 12}px` }"
      @click="handleClick"
    >
      <!-- 展开/收起箭头 -->
      <span v-if="node.isDirectory" class="expand-icon">
        <el-icon v-if="node.expanded"><ArrowDown /></el-icon>
        <el-icon v-else><ArrowRight /></el-icon>
      </span>
      <span v-else class="expand-placeholder"></span>

      <!-- 文件/目录图标 -->
      <el-icon class="node-icon" :class="iconClass">
        <component :is="nodeIcon" />
      </el-icon>

      <!-- 文件名 -->
      <span class="node-name" :title="node.name">{{ node.name }}</span>
    </div>

    <!-- 子节点 -->
    <div v-if="node.isDirectory && node.expanded" class="node-children">
      <FileTreeNode
        v-for="child in node.children"
        :key="child.path"
        :node="child"
        :level="level + 1"
        :selected-path="selectedPath"
        @select="$emit('select', $event)"
        @toggle="$emit('toggle', $event)"
      />
      <div v-if="node.expanded && node.children.length === 0 && node.loaded" class="empty-children">
        <span :style="{ paddingLeft: `${(level + 1) * 16 + 12}px` }">空文件夹</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  ArrowRight,
  ArrowDown,
  Folder,
  FolderOpened,
  Document,
  Picture,
  VideoCamera,
  Headset,
  Ticket
} from '@element-plus/icons-vue';
import type { TreeNode } from './index.vue';

interface Props {
  node: TreeNode;
  level: number;
  selectedPath?: string;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  select: [node: TreeNode];
  toggle: [node: TreeNode];
}>();

const isSelected = computed(() => props.selectedPath === props.node.path);

// 获取文件扩展名
const getFileExtension = (fileName: string): string => {
  const lastDotIndex = fileName.lastIndexOf('.');
  if (lastDotIndex === -1 || lastDotIndex === fileName.length - 1) {
    return '';
  }
  return fileName.substring(lastDotIndex + 1).toLowerCase();
};

// 节点图标
const nodeIcon = computed(() => {
  if (props.node.isDirectory) {
    return props.node.expanded ? FolderOpened : Folder;
  }

  const ext = getFileExtension(props.node.name);

  // 图片文件
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) {
    return Picture;
  }
  // 视频文件
  if (['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm'].includes(ext)) {
    return VideoCamera;
  }
  // 音频文件
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'].includes(ext)) {
    return Headset;
  }
  // Markdown 文件
  if (['md', 'markdown'].includes(ext)) {
    return Ticket;
  }
  // 默认文档图标
  return Document;
});

// 图标样式类
const iconClass = computed(() => {
  if (props.node.isDirectory) {
    return 'icon-folder';
  }

  const ext = getFileExtension(props.node.name);

  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) {
    return 'icon-image';
  }
  if (['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm'].includes(ext)) {
    return 'icon-video';
  }
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'].includes(ext)) {
    return 'icon-audio';
  }
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) {
    return 'icon-archive';
  }
  if (['pdf'].includes(ext)) {
    return 'icon-pdf';
  }
  if (['doc', 'docx'].includes(ext)) {
    return 'icon-word';
  }
  if (['xls', 'xlsx'].includes(ext)) {
    return 'icon-excel';
  }
  if (['ppt', 'pptx'].includes(ext)) {
    return 'icon-ppt';
  }
  if (['md', 'markdown'].includes(ext)) {
    return 'icon-markdown';
  }
  if (['txt'].includes(ext)) {
    return 'icon-text';
  }
  return 'icon-document';
});

const handleClick = () => {
  if (props.node.isDirectory) {
    emit('toggle', props.node);
  } else {
    emit('select', props.node);
  }
};
</script>

<style scoped>
.tree-node {
  user-select: none;
}

.node-content {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  cursor: pointer;
  transition: background-color 0.2s ease;
  border-radius: 4px;
  margin: 0 8px;
}

.node-content:hover {
  background-color: var(--el-fill-color-light);
}

.node-content.is-selected {
  background-color: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.node-content.is-directory {
  font-weight: 500;
}

.expand-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}

.expand-placeholder {
  width: 16px;
  flex-shrink: 0;
}

.node-icon {
  font-size: 16px;
  flex-shrink: 0;
}

.node-name {
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  color: var(--el-text-color-primary);
}

.is-selected .node-name {
  color: var(--el-color-primary);
}

/* 图标颜色 */
.icon-folder {
  color: #e6a23c;
}

.icon-image {
  color: #67c23a;
}

.icon-video {
  color: #e6a23c;
}

.icon-audio {
  color: #409eff;
}

.icon-archive {
  color: #909399;
}

.icon-pdf {
  color: #f56c6c;
}

.icon-word {
  color: #2b579a;
}

.icon-excel {
  color: #217346;
}

.icon-ppt {
  color: #d24726;
}

.icon-markdown {
  color: #409eff;
}

.icon-text {
  color: #606266;
}

.icon-document {
  color: #909399;
}

.empty-children {
  padding: 4px 8px;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
</style>
