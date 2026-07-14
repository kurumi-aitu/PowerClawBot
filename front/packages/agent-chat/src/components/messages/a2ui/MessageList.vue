<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick } from 'vue';
import { useChatStore } from '../../../stores/chat.js';
import { useUserStore } from '../../../stores/user.js';
import { basicCatalog, LitComponentApi } from '@a2ui/lit/v0_9';
// @ts-ignore - MessageProcessor 类型定义问题
import { MessageProcessor } from '@a2ui/web_core/v0_9';
import { SpecialEventNames, type SpecialEventData, type A2UIMessage } from '../../../constants/events.js';
import { messagesApi } from '@xyxandwxx/api-gateway/api';
import type { ToolCallGroup, ToolCallInfo, HistoryMessage } from '@xyxandwxx/api-gateway';
import { User } from '@lucide/vue';
import { formatTime } from '../../../utils/index.js';

// ==================== 常量 ====================

// A2UI 事件名称集合
const A2UI_EVENT_NAMES = new Set<string>([
  SpecialEventNames.A2UI_CREATE_SURFACE,
  SpecialEventNames.A2UI_UPDATE_COMPONENTS,
  SpecialEventNames.A2UI_UPDATE_DATA,
  SpecialEventNames.A2UI_DELETE_SURFACE
]);

// 默认每页加载数量
const DEFAULT_PAGE_SIZE = 5;
// 最大渲染器数量
const MAX_PROCESSORS = 10;

// ==================== 类型定义 ====================

/** 时间线条目类型 */
interface TimelineItem {
  /** 唯一标识符（使用用户消息ID） */
  id: string;
  type: 'user' | 'a2ui';
  timestamp: number;
  /** 用户消息（仅 type=user 时有值） */
  userMessage?: HistoryMessage;
  /** A2UI 事件数据列表（仅 type=a2ui 时有值） */
  a2uiEvents?: A2UIMessage[];
}

/** 渲染器实例 */
interface ProcessorInstance {
  /** 渲染器 ID（对应用户消息 ID） */
  id: string;
  /** MessageProcessor 实例 */
  processor: MessageProcessor<LitComponentApi>;
  /** 组件更新缓存 */
  componentsData?: any;
  /** 数据模型缓存 */
  dataModelData?: any;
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
const userStore = useUserStore();
const listEl = ref<HTMLElement | null>(null);

// 时间线条目列表
const timelineItems = ref<TimelineItem[]>([]);

// 加载状态
const isLoading = ref(false);
const isLoadingMore = ref(false);
const hasMore = ref(true);

// 分页状态（从最新往旧）
const pageIndex = ref(0);

// 渲染器管理 Map<用户消息ID, ProcessorInstance>
const processors = new Map<string, ProcessorInstance>();

// 当前活跃的渲染器 ID（最新的用户消息对应的渲染器）
let activeProcessorId: string | null = null;

// ==================== 渲染器管理 ====================

/**
 * 创建新的 A2UI 渲染器
 * @param userMessageId 用户消息ID，作为渲染器的唯一标识
 */
const createProcessor = (userMessageId: string): ProcessorInstance => {
  const processor = new MessageProcessor<LitComponentApi>([basicCatalog]);
  
  const instance: ProcessorInstance = {
    id: userMessageId,
    processor
  };

  // 注册 Surface 创建回调
  processor.onSurfaceCreated((surface) => {
    console.log('[A2UI] Surface created for:', userMessageId);
    // 将 surface 绑定到对应的 DOM 元素
    const surfaceEl = document.getElementById(`a2ui-surface-${userMessageId}`);
    if (surfaceEl) {
      (surfaceEl as any).surface = surface;
    }
  });

  // 主动创建 Surface
  processor.processMessages([{
    version: 'v0.9',
    createSurface: {
      surfaceId: userMessageId,
      catalogId: basicCatalog.id,
    }
  }]);

  // 添加到渲染器列表
  processors.set(userMessageId, instance);
  activeProcessorId = userMessageId;

  // 清理超出限制的旧渲染器
  cleanupOldProcessors();

  return instance;
};

/**
 * 获取指定 ID 的渲染器
 */
const getProcessor = (id: string): ProcessorInstance | undefined => {
  return processors.get(id);
};

/**
 * 获取当前活跃的渲染器
 */
const getActiveProcessor = (): ProcessorInstance | undefined => {
  if (!activeProcessorId) return undefined;
  return processors.get(activeProcessorId);
};

/**
 * 清理超出限制的旧渲染器
 * 保留最新的 MAX_PROCESSORS 个
 */
const cleanupOldProcessors = () => {
  if (processors.size <= MAX_PROCESSORS) return;

  // 按时间顺序排列，删除最旧的
  const ids = Array.from(processors.keys());
  const toRemove = ids.slice(0, ids.length - MAX_PROCESSORS);

  for (const id of toRemove) {
    const instance = processors.get(id);
    if (instance) {
      // 删除对应的 timeline item
      const index = timelineItems.value.findIndex(item => item.id === id);
      if (index !== -1) {
        timelineItems.value.splice(index, 1);
      }
      // 从 Map 中删除
      processors.delete(id);
      console.log('[A2UI] Cleaned up processor:', id);
    }
  }
};

/**
 * 销毁所有渲染器
 */
const destroyAllProcessors = () => {
  processors.clear();
  activeProcessorId = null;
  timelineItems.value = [];
};

// ==================== A2UI 事件处理 ====================

/**
 * 处理 A2UI 组件更新事件
 */
const handleUpdateComponents = (data: any, processorId?: string) => {
  const id = processorId || activeProcessorId;
  if (!id) {
    console.warn('[A2UI] No active processor for updateComponents');
    return;
  }

  const instance = processors.get(id);
  if (!instance) {
    console.warn('[A2UI] Processor not found:', id);
    return;
  }

  // 缓存组件数据
  instance.componentsData = data;

  // 处理事件
  instance.processor.processMessages([{
    version: 'v0.9',
    updateComponents: {
      ...data,
      surfaceId: id
    }
  }]);

  // 如果已有数据缓存，一起更新
  if (instance.dataModelData) {
    instance.processor.processMessages([{
      version: 'v0.9',
      updateDataModel: {
        ...instance.dataModelData,
        surfaceId: id
      }
    }]);
  }
};

/**
 * 处理 A2UI 数据更新事件
 */
const handleUpdateDataModel = (data: any, processorId?: string) => {
  const id = processorId || activeProcessorId;
  if (!id) {
    console.warn('[A2UI] No active processor for updateDataModel');
    return;
  }

  const instance = processors.get(id);
  if (!instance) {
    console.warn('[A2UI] Processor not found:', id);
    return;
  }

  // 缓存数据
  instance.dataModelData = data;

  // 如果已有组件，直接更新数据
  if (instance.componentsData) {
    instance.processor.processMessages([{
      version: 'v0.9',
      updateDataModel: {
        ...data,
        surfaceId: id
      }
    }]);
  }
};

/**
 * 处理 A2UI 事件（带顺序保证）
 */
const handleA2UIEventWithOrder = (eventData: A2UIMessage) => {
  const isComponents = !!eventData.updateComponents;
  const isData = !!eventData.updateDataModel;

  if (isComponents) {
    handleUpdateComponents(eventData.updateComponents);
  } else if (isData) {
    handleUpdateDataModel(eventData.updateDataModel);
  }
};

// ==================== 消息处理 ====================

/**
 * 添加用户消息到时间线
 * 创建新的渲染器并返回其 ID
 */
const addUserMessage = (message: HistoryMessage): string => {
  const id = message.id;

  // 添加到时间线
  timelineItems.value.push({
    id,
    type: 'user',
    timestamp: message.timestamp,
    userMessage: message
  });

  // 创建新的渲染器
  createProcessor(id);

  // 滚动到底部
  nextTick(() => {
    scrollToBottom();
  });

  return id;
};

/**
 * 添加 A2UI 界面到时间线
 */
const addA2UITimelineItem = (userMessageId: string, events: A2UIMessage[]) => {
  timelineItems.value.push({
    id: `${userMessageId}-a2ui`,
    type: 'a2ui',
    timestamp: Date.now(),
    a2uiEvents: events
  });
};

/**
 * 处理实时 A2UI 事件
 */
const handleRealtimeA2UIEvent = (eventData: A2UIMessage) => {
  const processor = getActiveProcessor();
  if (!processor) {
    console.warn('[A2UI] No active processor for realtime event');
    return;
  }

  // 处理事件
  handleA2UIEventWithOrder(eventData);

  // 检查是否已有对应的 A2UI 时间线条目
  const a2uiItemId = `${processor.id}-a2ui`;
  const existingItem = timelineItems.value.find(item => item.id === a2uiItemId);
  
  if (!existingItem) {
    // 添加 A2UI 时间线条目
    addA2UITimelineItem(processor.id, [eventData]);
  }

  // 滚动到底部
  nextTick(() => {
    scrollToBottom();
  });
};

/**
 * 滚动到底部
 */
const scrollToBottom = () => {
  if (listEl.value) {
    listEl.value.scrollTop = listEl.value.scrollHeight;
  }
};

// ==================== 数据加载 ====================

/**
 * 加载最新的 A2UI 工具调用数据
 */
const loadLatest = async () => {
  const sessionId = chatStore.sessionId;
  if (!sessionId) {
    console.warn('[A2UI-Messages] Cannot load: sessionId is empty');
    return;
  }

  isLoading.value = true;
  pageIndex.value = 0;

  try {
    const result = await messagesApi.getToolCalls(sessionId, {
      toolNames: Array.from(A2UI_EVENT_NAMES),
      isLike: true,
      pageSize: DEFAULT_PAGE_SIZE,
      pageIndex: 0
    });

    if (result.success && result.data) {
      const { groups, pagination } = result.data;
      
      // 处理历史数据
      await restoreFromHistory(groups);
      
      hasMore.value = pagination.hasMore;
      pageIndex.value = 1;
    }
  } catch (error) {
    console.error('[A2UI-Messages] Failed to load latest:', error);
  } finally {
    isLoading.value = false;
  }
};

/**
 * 加载更多历史数据
 */
const loadMore = async () => {
  const sessionId = chatStore.sessionId;
  if (!sessionId || isLoadingMore.value || !hasMore.value) {
    return;
  }

  isLoadingMore.value = true;

  try {
    const result = await messagesApi.getToolCalls(sessionId, {
      toolNames: Array.from(A2UI_EVENT_NAMES),
      isLike: true,
      pageSize: DEFAULT_PAGE_SIZE,
      pageIndex: pageIndex.value
    });

    if (result.success && result.data) {
      const { groups, pagination } = result.data;
      
      // 处理历史数据（添加到列表前面）
      await restoreFromHistory(groups, true);
      
      hasMore.value = pagination.hasMore;
      pageIndex.value++;
    }
  } catch (error) {
    console.error('[A2UI-Messages] Failed to load more:', error);
  } finally {
    isLoadingMore.value = false;
  }
};

/**
 * 从历史数据恢复
 * @param groups 工具调用分组
 * @param prepend 是否添加到列表前面
 */
const restoreFromHistory = async (groups: ToolCallGroup[], prepend = false) => {
  const newItems: TimelineItem[] = [];

  for (const group of groups) {
    // 添加用户消息
    if (group.userMessage) {
      const userItemId = group.userMessage.id;
      
      // 创建渲染器
      const processor = createProcessor(userItemId);

      // 提取 A2UI 事件并处理
      const a2uiEvents = extractA2UIEvents(group.toolCalls);
      
      // 按顺序处理事件
      for (const event of a2uiEvents) {
        if (event.updateComponents) {
          handleUpdateComponents(event.updateComponents, userItemId);
        } else if (event.updateDataModel) {
          handleUpdateDataModel(event.updateDataModel, userItemId);
        }
      }

      // 添加用户消息条目
      newItems.push({
        id: userItemId,
        type: 'user',
        timestamp: group.userMessage.timestamp,
        userMessage: group.userMessage
      });

      // 添加 A2UI 条目
      if (a2uiEvents.length > 0) {
        newItems.push({
          id: `${userItemId}-a2ui`,
          type: 'a2ui',
          timestamp: group.toolCalls[0]?.timestamp || group.userMessage.timestamp,
          a2uiEvents
        });
      }
    }
  }

  // 按时间戳排序
  newItems.sort((a, b) => a.timestamp - b.timestamp);

  if (prepend) {
    timelineItems.value = [...newItems, ...timelineItems.value];
  } else {
    timelineItems.value = newItems;
  }
};

/**
 * 从工具调用信息中提取 A2UI 事件
 */
const extractA2UIEvents = (toolCalls: ToolCallInfo[]): A2UIMessage[] => {
  const events: A2UIMessage[] = [];

  for (const tc of toolCalls) {
    try {
      const args = JSON.parse(tc.args || '{}');

      if (tc.toolName === 'createSurface' && args.surfaceId) {
        events.push({
          version: 'v0.9',
          createSurface: {
            surfaceId: args.surfaceId,
            catalogId: args.catalogId || 'https://a2ui.org/specification/v0_9/basic_catalog.json',
            timestamp: tc.timestamp
          }
        });
      } else if (tc.toolName === 'updateComponents' && args.surfaceId && args.components) {
        events.push({
          version: 'v0.9',
          updateComponents: {
            surfaceId: args.surfaceId,
            components: args.components,
            timestamp: tc.timestamp
          }
        });
      } else if (tc.toolName === 'updateDataModel' && args.surfaceId) {
        events.push({
          version: 'v0.9',
          updateDataModel: {
            surfaceId: args.surfaceId,
            path: args.path || '/',
            value: args.value,
            timestamp: tc.timestamp
          }
        });
      } else if (tc.toolName === 'deleteSurface' && args.surfaceId) {
        events.push({
          version: 'v0.9',
          deleteSurface: {
            surfaceId: args.surfaceId,
            timestamp: tc.timestamp
          }
        });
      }
    } catch {
      // 解析失败，跳过
    }
  }

  // 排序：确保 createSurface 在最前面
  events.sort((a, b) => {
    const getOrder = (event: A2UIMessage): number => {
      if (event.createSurface) return 0;
      if (event.updateComponents) return 1;
      if (event.updateDataModel) return 2;
      if (event.deleteSurface) return 3;
      return 4;
    };
    return getOrder(a) - getOrder(b);
  });

  return events;
};

// ==================== 滚动处理 ====================

/**
 * 处理滚动事件
 */
const handleScroll = () => {
  const list = listEl.value;
  if (!list || isLoadingMore.value || !hasMore.value) {
    return;
  }

  // 检测是否滚动到顶部附近
  if (list.scrollTop < 50) {
    loadMore();
  }
};

// ==================== 生命周期 ====================

let unsubscribeSpecialEvent: (() => void) | null = null;
let unsubscribeSessionSwitch: (() => void) | null = null;

onMounted(async () => {
  // 监听特殊事件
  unsubscribeSpecialEvent = chatStore.onSpecialEvent((event: SpecialEventData) => {
    if (A2UI_EVENT_NAMES.has(event.name)) {
      handleRealtimeA2UIEvent(event.data);
    }
  });

  // 监听会话切换事件
  unsubscribeSessionSwitch = chatStore.onSessionSwitch(async (newSessionId) => {
    console.log('[A2UI-Messages] Session switched, reloading for:', newSessionId);
    destroyAllProcessors();
    await loadLatest();
  });

  // 加载最新数据
  await loadLatest();
});

onUnmounted(() => {
  // 清理事件回调
  if (unsubscribeSpecialEvent) {
    unsubscribeSpecialEvent();
  }
  if (unsubscribeSessionSwitch) {
    unsubscribeSessionSwitch();
  }

  // 销毁所有渲染器
  destroyAllProcessors();
});

// ==================== 暴露方法 ====================

defineExpose({
  addUserMessage,
  loadLatest,
  loadMore,
  scrollToBottom
});
</script>

<template>
  <div 
    ref="listEl" 
    :class="['a2ui-message-list', theme === 'light' ? 'a2ui-theme-light' : '']"
    @scroll="handleScroll"
  >
    <!-- 加载更多提示 -->
    <div v-if="isLoadingMore" class="a2ui-loading-more">
      <span>加载更多...</span>
    </div>
    <div v-else-if="hasMore && timelineItems.length > 0" class="a2ui-load-more-hint">
      <span>滚动加载更多</span>
    </div>

    <!-- 加载中 -->
    <div v-if="isLoading" class="a2ui-loading">
      <span>加载中...</span>
    </div>

    <!-- 时间线条目 -->
    <template v-else>
      <div 
        v-for="item in timelineItems" 
        :key="item.id"
        class="a2ui-timeline-item"
      >
        <!-- 用户消息 -->
        <div v-if="item.type === 'user'" class="a2ui-user-block">
          <div class="a2ui-body-row a2ui-body-row--user">
            <div class="a2ui-user-bubble">
              <div class="a2ui-user-text">{{ item.userMessage?.content }}</div>
              <div class="a2ui-user-time">{{ formatTime(item.timestamp) }}</div>
            </div>
            <div class="a2ui-user-avatar">
              <User :size="14" />
            </div>
          </div>
        </div>

        <!-- A2UI 界面 -->
        <div v-else-if="item.type === 'a2ui'" class="a2ui-surface-wrapper">
          <a2ui-surface :id="`a2ui-surface-${item.id.replace('-a2ui', '')}`" />
        </div>
      </div>

      <!-- 空状态 -->
      <div v-if="timelineItems.length === 0 && !isLoading" class="a2ui-empty">
        <span>暂无消息</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 暗色主题（默认） */
.a2ui-message-list {
  --a2ui-bg: #0E1117;
  --a2ui-text: #c9d1d9;
  --a2ui-text-secondary: #8b949e;
  --a2ui-border: #30363d;
  --a2ui-user-bg: #1c2333;
  --a2ui-user-border: #2d3548;
  --a2ui-user-avatar-bg: #2d3548;
  --a2ui-user-avatar-border: #3d4a5c;
  --a2ui-user-avatar-color: #8b949e;
  --a2ui-user-time: #6b7280;
  --a2ui-surface-bg: #0d1117;
  --a2ui-scroll-shadow: rgba(0, 0, 0, 0.2);
}

/* 亮色主题 */
.a2ui-message-list.a2ui-theme-light {
  --a2ui-bg: #ffffff;
  --a2ui-text: #1f2937;
  --a2ui-text-secondary: #6b7280;
  --a2ui-border: #e5e7eb;
  --a2ui-user-bg: #eff6ff;
  --a2ui-user-border: #bfdbfe;
  --a2ui-user-avatar-bg: #dbeafe;
  --a2ui-user-avatar-border: #93c5fd;
  --a2ui-user-avatar-color: #3b82f6;
  --a2ui-user-time: #9ca3af;
  --a2ui-surface-bg: #ffffff;
  --a2ui-scroll-shadow: rgba(0, 0, 0, 0.05);
}

.a2ui-message-list {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  background-color: var(--a2ui-bg);
  color: var(--a2ui-text);
  padding: 16px 0;
}

/* 加载状态 */
.a2ui-loading,
.a2ui-loading-more,
.a2ui-load-more-hint,
.a2ui-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  color: var(--a2ui-text-secondary);
  font-size: 14px;
}

.a2ui-loading-more {
  position: sticky;
  top: 0;
  z-index: 10;
  background-color: var(--a2ui-bg);
}

/* 时间线条目 */
.a2ui-timeline-item {
  padding: 0 16px;
  margin-bottom: 4px;
}

/* ==================== 用户消息块 ==================== */
.a2ui-user-block {
  margin-bottom: 4px;
}

.a2ui-body-row--user {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 12px;
  padding-left: 80px;
}

.a2ui-user-avatar {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  margin-top: 4px;
  border-radius: 4px;
  background-color: var(--a2ui-user-avatar-bg);
  border: 1px solid var(--a2ui-user-avatar-border);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--a2ui-user-avatar-color);
  box-shadow: 0 1px 2px var(--a2ui-scroll-shadow);
}

.a2ui-user-bubble {
  background-color: var(--a2ui-user-bg);
  border: 1px solid var(--a2ui-user-border);
  border-radius: 12px;
  border-top-right-radius: 4px;
  padding: 28px 14px 14px 14px;
  box-shadow: 0 1px 2px var(--a2ui-scroll-shadow);
  position: relative;
  min-width: 150px;
}

.a2ui-user-text {
  font-size: 13px;
  color: var(--a2ui-text);
  line-height: 1.6;
  white-space: pre-wrap;
}

.a2ui-user-time {
  position: absolute;
  right: 12px;
  top: 8px;
  font-size: 10px;
  color: var(--a2ui-user-time);
  font-family: 'SF Mono', 'Fira Code', monospace;
}

/* A2UI Surface 包装器 */
.a2ui-surface-wrapper {
  background-color: var(--a2ui-surface-bg);
  border: 1px solid var(--a2ui-border);
  border-radius: 12px;
  overflow: hidden;
  min-height: 100px;
}
</style>
