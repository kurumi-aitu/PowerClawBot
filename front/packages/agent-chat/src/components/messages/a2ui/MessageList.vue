<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { useChatStore } from '../../../stores/chat.js';
import { basicCatalog } from '@a2ui/lit/v0_9';
import { MessageProcessor } from '@a2ui/web_core/v0_9';
import type { Subscription } from '@a2ui/web_core/v0_9';

// ==================== 类型定义 ====================

/** A2UI 消息 */
export interface A2UIMessage {
  version: string;
  createSurface?: {
    surfaceId: string;
    catalogId: string;
  };
  updateComponents?: {
    surfaceId: string;
    components: any[];
  };
  updateDataModel?: {
    surfaceId: string;
    path: string;
    value: any;
  };
  deleteSurface?: {
    surfaceId: string;
  };
}

// ==================== Props ====================

export interface Props {
  /** 主题：dark（默认）/ light */
  theme?: 'dark' | 'light';
}

const props = withDefaults(defineProps<Props>(), {
  theme: 'dark',
});

// ==================== 状态 ====================

const chatStore = useChatStore();

// Surface 元素引用
const surfaceEl = ref<HTMLElement | null>(null);
const processor = new MessageProcessor([basicCatalog]);
const surfaceId = 'main';

// 单一面板状态（直接维护单例）
let surface: any = null;
const componentTree: any[] = [];

// ==================== 初始化 ====================

/**
 * 初始化处理器，创建单一面板并订阅事件
 */
const initProcessor = () => {
  processor.onSurfaceCreated((surface) => {
    if (surfaceEl.value) {
      (surfaceEl.value as any).surface = surface;
    }
  });

  // 创建单一 Surface
  processor.processMessages([
    {
      version: 'v0.9',
      createSurface: {
        surfaceId,
        catalogId: basicCatalog.id,
      },
    },
  ]);
};

/**
 * 处理用户交互动作
 */
const handleAction = (action: any) => {
  // TODO: 根据业务需求处理动作
  console.log('[A2UI] 处理用户动作:', action);
};

// ==================== 消息处理 ====================

/**
 * 处理 A2UI 事件（从 chatStore 接收）
 */
const handleA2UIEvent = (data: A2UIMessage) => {
  // 处理事件数据，确保使用当前静态 surfaceId
  const processed = { ...data };

  if (processed.updateComponents) {
    processed.updateComponents = { ...processed.updateComponents, surfaceId };
  }

  if (processed.updateDataModel) {
    processed.updateDataModel = { ...processed.updateDataModel, surfaceId };
  }

  // 处理事件
  processor.processMessages([processed] as any);

  // 更新组件树快照
  if (processed.updateComponents) {
    if (!surface) {
      throw new Error(`[A2UI] 错误：收到 updateComponents 事件，但 Surface "${surfaceId}" 尚未创建`);
    }
    componentTree.length = 0;
    componentTree.push(...processed.updateComponents.components);
  }

  if (processed.updateDataModel) {
    if (!surface) {
      throw new Error(`[A2UI] 错误：收到 updateDataModel 事件，但 Surface "${surfaceId}" 尚未创建`);
    }
  }
};

// ==================== 生命周期 ====================

let unsubscribeA2UI: (() => void) | null = null;

onMounted(() => {
  initProcessor();
  unsubscribeA2UI = chatStore.onA2UIEvent(handleA2UIEvent);
});

onUnmounted(() => {
  // 清理 A2UI 事件回调
  if (unsubscribeA2UI) {
    unsubscribeA2UI();
  }

  processor.processMessages([
    {
      version: 'v0.9',
      deleteSurface: {
        surfaceId,
      },
    },
  ]);

  // 清空组件树
  componentTree.length = 0;
});

// ==================== 暴露方法 ====================

defineExpose({
  handleA2UIEvent,
});
</script>

<template>
  <!-- A2UI Surface 渲染元素 -->
  <div class="a2ui-surface-container">
    <a2ui-surface ref="surfaceEl" />
  </div>
</template>

<style scoped>
.a2ui-message-list {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  position: relative;
}

/* 暗色主题（默认） */
.a2ui-message-list {
  --a2ui-bg: #0E1117;
  --a2ui-text: #c9d1d9;
  --a2ui-text-secondary: #8b949e;
  --a2ui-border: #30363d;
  --a2ui-placeholder-icon: #4a5568;
  --a2ui-placeholder-text: #a0aec0;
  --a2ui-placeholder-hint: #718096;
}

/* 亮色主题 */
.a2ui-message-list.a2ui-theme-light {
  --a2ui-bg: #ffffff;
  --a2ui-text: #1f2937;
  --a2ui-text-secondary: #6b7280;
  --a2ui-border: #e5e7eb;
  --a2ui-placeholder-icon: #9ca3af;
  --a2ui-placeholder-text: #606266;
  --a2ui-placeholder-hint: #909399;
}

.a2ui-surface-container {
  flex: 1;
  overflow: auto;
  background-color: var(--a2ui-bg);
}

/* 占位符样式 */
.a2ui-placeholder {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--a2ui-bg);
  z-index: 1;
}

.a2ui-placeholder-content {
  text-align: center;
  padding: 40px;
}

.a2ui-placeholder-icon {
  width: 64px;
  height: 64px;
  color: var(--a2ui-placeholder-icon);
  margin-bottom: 16px;
}

.a2ui-placeholder-text {
  font-size: 16px;
  font-weight: 500;
  margin: 0 0 8px 0;
  color: var(--a2ui-placeholder-text);
}

.a2ui-placeholder-hint {
  font-size: 14px;
  margin: 0;
  color: var(--a2ui-placeholder-hint);
}
</style>
