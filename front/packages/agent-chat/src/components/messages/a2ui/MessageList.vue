<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick } from 'vue';
import { useChatStore } from '../../../stores/chat.js';
import { basicCatalog, LitComponentApi } from '@a2ui/lit/v0_9';
// @ts-ignore - MessageProcessor 类型定义问题
import { MessageProcessor } from '@a2ui/web_core/v0_9';
// @ts-ignore - markdown 渲染器
import { renderMarkdown } from '@a2ui/markdown-it';
import { SpecialEventNames, type SpecialEventData, type A2UIMessage } from '../../../constants/events.js';
import { messagesApi } from '@xyxandwxx/api-gateway/api';
import type { ToolCallGroup, ToolCallInfo, HistoryMessage } from '@xyxandwxx/api-gateway';
import { User } from '@lucide/vue';
import { formatTime } from '../../../utils/index.js';
import { extractA2UIEvents, A2UI_EVENT_NAMES } from './utils/index.js';

// ==================== 常量 ====================

// 默认每页加载数量
const DEFAULT_PAGE_SIZE = 5;
// 最大 Surface 数量
const MAX_SURFACES = 10;

// ==================== 类型定义 ====================

/** 时间线条目类型 */
interface TimelineItem {
  /** 唯一标识符 */
  id: string;
  type: 'user' | 'a2ui';
  timestamp: number;
  /** 用户消息内容（仅 type=user 时有值） */
  content?: string;
  /** 关联的 Surface ID（仅 type=a2ui 时有值） */
  surfaceId?: string;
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
const listEl = ref<HTMLElement | null>(null);

// 时间线条目列表
const timelineItems = ref<TimelineItem[]>([]);

// 加载状态
const isLoading = ref(false);
const isLoadingMore = ref(false);
const hasMore = ref(true);

// 分页状态（从最新往旧）
const pageIndex = ref(0);

// 单个 MessageProcessor 实例
let processor: MessageProcessor<LitComponentApi> | null = null;

// Surface 元素引用 Map<surfaceId, HTMLElement>
const surfaceRefs = new Map<string, HTMLElement>();

// Surface 数据缓存 Map<surfaceId, { components, data, surfaceCreated, pendingComponents, pendingData }>
const surfaceCache = new Map<string, { 
  components?: any; 
  data?: any; 
  surfaceCreated?: boolean;
  pendingComponents?: any;
  pendingData?: any;
}>();

// 当前活跃的用户消息ID（用于关联新创建的 Surface）
let activeUserMessageId: string | null = null;

// ==================== 初始化 ====================

/**
 * 初始化单个 MessageProcessor
 */
const initProcessor = () => {
  if (processor) return;

  processor = new MessageProcessor<LitComponentApi>([basicCatalog]);
  console.log('[A2UI] MessageProcessor initialized');

  // 注册 Surface 创建回调
  processor.onSurfaceCreated((surface: any) => {
    const surfaceId = surface.surfaceId || surface.id;
    console.log('[A2UI] Surface created:', surfaceId);

    // 绑定到 DOM 元素
    const el = surfaceRefs.get(surfaceId);
    if (el) {
      (el as any).surface = surface;
      console.log('[A2UI] Surface bound:', surfaceId);
    }
  });
};

/**
 * 销毁处理器
 */
const destroyProcessor = () => {
  processor = null;
  surfaceRefs.clear();
  surfaceCache.clear();
  timelineItems.value = [];
  activeUserMessageId = null;
};

// ==================== Surface 管理 ====================

/**
 * 设置 Surface 元素引用
 * 通过 Vue 的 :ref 动态绑定调用
 */
const setSurfaceRef = (surfaceId: string, el: any) => {
  if (el) {
    const domEl = el.$el || el;
    surfaceRefs.set(surfaceId, domEl);
    console.log('[A2UI] Surface ref set for:', surfaceId);

    // 在元素准备好后创建 Surface
    createSurface(surfaceId);
  } else {
    surfaceRefs.delete(surfaceId);
  }
};

/**
 * 创建新的 Surface
 */
const createSurface = (surfaceId: string) => {
  if (!processor) {
    initProcessor();
  }

  // 检查是否已创建
  const cache = surfaceCache.get(surfaceId);
  if (cache?.surfaceCreated) {
    console.log('[A2UI] Surface already created:', surfaceId);
    return;
  }

  console.log('[A2UI] Creating surface:', surfaceId);
  processor!.processMessages([{
    version: 'v0.9',
    createSurface: {
      surfaceId,
      catalogId: basicCatalog.id,
    }
  } as any]);

  // 标记已创建
  const newCache = surfaceCache.get(surfaceId) || {};
  newCache.surfaceCreated = true;
  surfaceCache.set(surfaceId, newCache);

  // 处理缓存的事件
  if (newCache.pendingComponents) {
    console.log('[A2UI] Processing cached components for:', surfaceId);
    processUpdateComponents(surfaceId, newCache.pendingComponents);
    newCache.pendingComponents = null;
  }
  if (newCache.pendingData) {
    console.log('[A2UI] Processing cached data for:', surfaceId);
    processUpdateData(surfaceId, newCache.pendingData);
    newCache.pendingData = null;
  }

  // 清理超出限制的旧 Surface
  cleanupOldSurfaces();
};

/**
 * 更新 Surface 组件（内部实现）
 */
const processUpdateComponents = (surfaceId: string, data: any) => {
  if (!processor) return;

  // 处理数据格式
  let components: any[];
  let actualSurfaceId = surfaceId;

  if (Array.isArray(data)) {
    components = data;
  } else if (data && Array.isArray(data.components)) {
    components = data.components;
    actualSurfaceId = data.surfaceId || surfaceId;
  } else {
    console.warn('[A2UI] Invalid components data:', data);
    return;
  }

  console.log('[A2UI] Updating components for:', actualSurfaceId, 'count:', components.length);
  processor.processMessages([{
    version: 'v0.9' as const,
    updateComponents: {
      surfaceId: actualSurfaceId,
      components
    }
  } as any]);

  // 如果有缓存的数据，一起更新
  const cache = surfaceCache.get(actualSurfaceId);
  if (cache?.data) {
    processor.processMessages([{
      version: 'v0.9' as const,
      updateDataModel: {
        surfaceId: actualSurfaceId,
        ...cache.data
      }
    } as any]);
  }
};

/**
 * 更新 Surface 组件（外部调用）
 */
const updateSurfaceComponents = (surfaceId: string, data: any) => {
  const cache = surfaceCache.get(surfaceId);

  // 如果 Surface 还未创建，缓存事件
  if (!cache?.surfaceCreated) {
    console.log('[A2UI] Surface not ready, caching components for:', surfaceId);
    const newCache = cache || {};
    newCache.pendingComponents = data;
    surfaceCache.set(surfaceId, newCache);
    return;
  }

  // 缓存组件数据
  cache.components = Array.isArray(data) ? data : data?.components;

  processUpdateComponents(surfaceId, data);
};

/**
 * 更新 Surface 数据（内部实现）
 */
const processUpdateData = (surfaceId: string, data: any) => {
  if (!processor) return;

  // 处理数据格式
  let actualSurfaceId = surfaceId;
  let dataPayload: any;

  if (data && data.surfaceId) {
    actualSurfaceId = data.surfaceId;
    const { surfaceId: _, timestamp: __, ...rest } = data;
    dataPayload = rest;
  } else {
    dataPayload = data;
  }

  console.log('[A2UI] Updating data for:', actualSurfaceId);
  processor.processMessages([{
    version: 'v0.9' as const,
    updateDataModel: {
      surfaceId: actualSurfaceId,
      ...dataPayload
    }
  } as any]);
};

/**
 * 更新 Surface 数据（外部调用）
 */
const updateSurfaceData = (surfaceId: string, data: any) => {
  const cache = surfaceCache.get(surfaceId);

  // 如果 Surface 还未创建，缓存事件
  if (!cache?.surfaceCreated) {
    console.log('[A2UI] Surface not ready, caching data for:', surfaceId);
    const newCache = cache || {};
    newCache.pendingData = data;
    surfaceCache.set(surfaceId, newCache);
    return;
  }

  // 缓存数据
  let dataPayload: any;
  if (data && data.surfaceId) {
    const { surfaceId: _, timestamp: __, ...rest } = data;
    dataPayload = rest;
  } else {
    dataPayload = data;
  }
  cache.data = dataPayload;

  // 如果有组件，直接更新数据
  if (cache.components) {
    processUpdateData(surfaceId, data);
  }
};

/**
 * 清理超出限制的旧 Surface
 */
const cleanupOldSurfaces = () => {
  if (!processor) return;

  // 获取所有 Surface ID
  const surfaceIds: string[] = [];
  timelineItems.value.forEach(item => {
    if (item.surfaceId) {
      surfaceIds.push(item.surfaceId);
    }
  });

  if (surfaceIds.length <= MAX_SURFACES) return;

  // 删除最旧的 Surface
  const toRemove = surfaceIds.slice(0, surfaceIds.length - MAX_SURFACES);
  for (const id of toRemove) {
    processor.processMessages([{
      version: 'v0.9' as const,
      deleteSurface: { surfaceId: id }
    } as any]);
    surfaceCache.delete(id);
    surfaceRefs.delete(id);

    // 删除对应的 timeline item
    timelineItems.value = timelineItems.value.filter(
      item => item.surfaceId !== id
    );
    console.log('[A2UI] Cleaned up surface:', id);
  }
};

// ==================== 消息处理 ====================

/**
 * 添加用户消息到时间线
 * Surface 会在 Vue 渲染后通过 setSurfaceRef 自动创建
 */
const addUserMessage = (message: HistoryMessage): string => {
  const userMsgId = message.id;
  const surfaceId = `surface-${userMsgId}`;

  // 添加用户消息条目
  timelineItems.value.push({
    id: userMsgId,
    type: 'user',
    timestamp: message.timestamp,
    content: message.content
  });

  // 添加 A2UI 条目（关联到 Surface）
  timelineItems.value.push({
    id: `${userMsgId}-a2ui`,
    type: 'a2ui',
    timestamp: message.timestamp + 1,
    surfaceId
  });

  // 设置活跃用户消息
  activeUserMessageId = userMsgId;

  // 滚动到底部
  nextTick(() => {
    scrollToBottom();
  });

  return surfaceId;
};

/**
 * 处理实时 A2UI 事件
 */
const handleRealtimeA2UIEvent = (eventData: A2UIMessage) => {
  if (!activeUserMessageId) {
    console.warn('[A2UI] No active user message for realtime event');
    return;
  }

  const surfaceId = `surface-${activeUserMessageId}`;

  if (eventData.updateComponents) {
    updateSurfaceComponents(surfaceId, eventData.updateComponents);
  } else if (eventData.updateDataModel) {
    updateSurfaceData(surfaceId, eventData.updateDataModel);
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
 */
const restoreFromHistory = async (groups: ToolCallGroup[], prepend = false) => {
  console.log('[A2UI] Restoring from history:', groups.length, 'groups');
  const newItems: TimelineItem[] = [];

  for (const group of groups) {
    if (!group.userMessage) continue;

    const userMsgId = group.userMessage.id;
    const surfaceId = `surface-${userMsgId}`;

    // 添加用户消息条目
    newItems.push({
      id: userMsgId,
      type: 'user',
      timestamp: group.userMessage.timestamp,
      content: group.userMessage.content
    });

    // 提取 A2UI 事件
    const a2uiEvents = extractA2UIEvents(group.toolCalls);

    // 添加 A2UI 条目
    if (a2uiEvents.length > 0) {
      newItems.push({
        id: `${userMsgId}-a2ui`,
        type: 'a2ui',
        timestamp: group.toolCalls[0]?.timestamp || group.userMessage.timestamp,
        surfaceId
      });
    }
  }

  // 按时间戳排序
  newItems.sort((a, b) => a.timestamp - b.timestamp);

  if (prepend) {
    timelineItems.value = [...newItems, ...timelineItems.value];
  } else {
    timelineItems.value = newItems;
  }

  console.log('[A2UI] Timeline items count:', timelineItems.value.length);

  // 等待 DOM 更新后处理事件
  // Surface 会通过 setSurfaceRef 自动创建
  await nextTick();

  // 处理 A2UI 事件
  for (const group of groups) {
    if (!group.userMessage) continue;

    const userMsgId = group.userMessage.id;
    const surfaceId = `surface-${userMsgId}`;
    const a2uiEvents = extractA2UIEvents(group.toolCalls);

    for (const event of a2uiEvents) {
      if (event.createSurface) {
        continue;
      } else if (event.updateComponents) {
        updateSurfaceComponents(surfaceId, {
          ...event.updateComponents,
          surfaceId
        });
      } else if (event.updateDataModel) {
        updateSurfaceData(surfaceId, {
          ...event.updateDataModel,
          surfaceId
        });
      }
    }
  }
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

  if (list.scrollTop < 50) {
    loadMore();
  }
};

// ==================== 生命周期 ====================

let unsubscribeSpecialEvent: (() => void) | null = null;
let unsubscribeSessionSwitch: (() => void) | null = null;

onMounted(async () => {
  // 初始化处理器
  initProcessor();

  // 监听特殊事件
  unsubscribeSpecialEvent = chatStore.onSpecialEvent((event: SpecialEventData) => {
    if (A2UI_EVENT_NAMES.has(event.name)) {
      handleRealtimeA2UIEvent(event.data);
    }
  });

  // 监听会话切换事件
  unsubscribeSessionSwitch = chatStore.onSessionSwitch(async (newSessionId) => {
    console.log('[A2UI-Messages] Session switched, reloading for:', newSessionId);
    destroyProcessor();
    initProcessor();
    await loadLatest();
  });

  // 加载最新数据
  await loadLatest();
});

onUnmounted(() => {
  if (unsubscribeSpecialEvent) {
    unsubscribeSpecialEvent();
  }
  if (unsubscribeSessionSwitch) {
    unsubscribeSessionSwitch();
  }
  destroyProcessor();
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
              <div class="a2ui-user-text">{{ item.content }}</div>
              <div class="a2ui-user-time">{{ formatTime(item.timestamp) }}</div>
            </div>
            <div class="a2ui-user-avatar">
              <User :size="14" />
            </div>
          </div>
        </div>

        <!-- A2UI 界面 -->
        <div v-else-if="item.type === 'a2ui' && item.surfaceId" class="a2ui-surface-wrapper">
          <a2ui-surface :ref="(el: any) => setSurfaceRef(item.surfaceId!, el)" />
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
