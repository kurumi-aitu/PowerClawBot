<template>
  <div class="session-tabs">
    <!-- 会话标签列表 -->
    <div class="tabs-list">
      <div
        v-for="tab in openTabs"
        :key="tab.sessionId"
        class="tab-item"
        :class="{ active: tab.sessionId === currentSessionId }"
        @click="$emit('select-session', tab.sessionId)"
      >
        <!-- 关闭按钮 -->
        <button
          v-if="openTabs.length > 1"
          class="tab-close"
          @click.stop="handleCloseTab(tab.sessionId)"
          type="button"
        >
          <el-icon><Close /></el-icon>
        </button>

        <div class="tab-content">
          <span class="tab-time">{{ formatTime(tab.timestamp) }}</span>
          <span v-if="tab.title" class="tab-title">{{ tab.title }}</span>
        </div>
      </div>
    </div>

    <!-- 添加按钮和下拉菜单 -->
    <div class="dropdown-wrapper" ref="dropdownRef">
      <el-button
        circle
        size="small"
        class="add-btn"
        @click="showDropdown = !showDropdown"
        @mouseenter="handleMouseEnter"
      >
        <el-icon><Plus /></el-icon>
      </el-button>

      <!-- 下拉菜单 -->
      <div v-show="showDropdown" class="dropdown-menu">
        <!-- 新建会话 -->
        <div class="dropdown-item create-item" @click="handleCreateSession">
          <el-icon><Plus /></el-icon>
          <span>{{ t('chat.new_session') }}</span>
        </div>

        <div class="dropdown-divider" />

        <!-- 历史会话列表 -->
        <div v-if="isLoadingHistory" class="dropdown-loading">
          {{ t('common.loading') }}
        </div>
        <div v-else-if="filteredHistorySessions.length === 0" class="dropdown-empty">
          {{ t('chat.no_sessions') }}
        </div>
        <div v-else class="dropdown-sessions">
          <div
            v-for="session in filteredHistorySessions"
            :key="session.sessionId"
            class="dropdown-item session-item"
            @click="handleSelectSession(session.sessionId)"
          >
            <div class="session-info">
              <div class="session-title">{{ session.title || formatSessionTime(session.timestamp) }}</div>
              <div class="session-meta">
                <span>{{ formatTime(session.timestamp) }}</span>
                <span class="dot">·</span>
                <span>{{ formatFullTime(session.timestamp) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { Plus, Close } from '@element-plus/icons-vue';
import { messagesApi } from '@/api/index.js';

interface HistorySession {
  sessionId: string;
  username: string;
  timestamp: number;
  title?: string;
}

interface Props {
  currentSessionId: string;
  sessionTitle?: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  (e: 'select-session', sessionId: string): void;
  (e: 'create-session'): void;
}>();

const { t } = useI18n();

const openTabs = ref<HistorySession[]>([]);
const historySessions = ref<HistorySession[]>([]);
const showDropdown = ref(false);
const isLoadingHistory = ref(false);
const dropdownRef = ref<HTMLElement>();

// 过滤掉已打开的历史会话
const filteredHistorySessions = computed(() => {
  const openIds = new Set(openTabs.value.map(t => t.sessionId));
  return historySessions.value.filter(s => !openIds.has(s.sessionId));
});

// 监听 currentSessionId 变化，更新 openTabs
watch(() => props.currentSessionId, (newId) => {
  if (!newId) return;
  if (!openTabs.value.find(tab => tab.sessionId === newId)) {
    const session = historySessions.value.find(s => s.sessionId === newId);
    if (session) {
      openTabs.value.push(session);
    } else {
      openTabs.value.push({
        sessionId: newId,
        username: '',
        timestamp: Date.now(),
        title: props.sessionTitle
      });
    }
  }
}, { immediate: true });

// 历史会话加载完成后，更新已打开标签的标题
watch(() => historySessions.value, () => {
  if (historySessions.value.length === 0) return;
  openTabs.value = openTabs.value.map(tab => {
    const session = historySessions.value.find(s => s.sessionId === tab.sessionId);
    if (session && (!tab.title || tab.title !== session.title)) {
      return { ...tab, ...session };
    }
    return tab;
  });
});

// 加载历史会话
const loadHistorySessions = async () => {
  if (isLoadingHistory.value) return;
  isLoadingHistory.value = true;
  try {
    const response = await messagesApi.getHistorySessions();
    if (response.success && response.data) {
      const sorted = [...response.data].sort((a: HistorySession, b: HistorySession) => b.timestamp - a.timestamp);
      historySessions.value = sorted;
    }
  } catch (error) {
    console.error('[SessionTabs] Failed to load history sessions:', error);
  } finally {
    isLoadingHistory.value = false;
  }
};

// 鼠标移入时预加载历史会话
const handleMouseEnter = () => {
  if (!showDropdown.value && historySessions.value.length === 0) {
    loadHistorySessions();
  }
};

// 选择会话
const handleSelectSession = (sessionId: string) => {
  const session = historySessions.value.find(s => s.sessionId === sessionId);
  if (session && !openTabs.value.find(tab => tab.sessionId === sessionId)) {
    openTabs.value.push(session);
  }
  emit('select-session', sessionId);
  showDropdown.value = false;
};

// 关闭标签
const handleCloseTab = (sessionId: string) => {
  const newTabs = openTabs.value.filter(tab => tab.sessionId !== sessionId);
  openTabs.value = newTabs;

  // 如果关闭的是当前会话，切换到第一个剩余的会话
  if (sessionId === props.currentSessionId && newTabs.length > 0) {
    emit('select-session', newTabs[0].sessionId);
  }
};

// 新建会话
const handleCreateSession = () => {
  emit('create-session');
  showDropdown.value = false;
};

// 格式化时间
const formatTime = (timestamp: number): string => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const nowOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((nowOnly.getTime() - dateOnly.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } else if (diffDays === 1) {
    return t('chat.yesterday');
  } else if (diffDays < 7) {
    return `${diffDays}${t('chat.days_ago') || '天前'}`;
  } else {
    return date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
  }
};

// 格式化完整时间
const formatFullTime = (timestamp: number): string => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
};

// 格式化会话时间（用于标题）
const formatSessionTime = (timestamp: number): string => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

// 点击外部关闭下拉菜单
const handleClickOutside = (e: MouseEvent) => {
  if (dropdownRef.value && !dropdownRef.value.contains(e.target as Node)) {
    showDropdown.value = false;
  }
};

onMounted(() => {
  document.addEventListener('mousedown', handleClickOutside);
});

onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside);
});
</script>

<style scoped>
.session-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--el-border-color);
  background-color: var(--el-bg-color);
  flex-shrink: 0;
}

.tabs-list {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}

.tabs-list::-webkit-scrollbar {
  display: none;
}

.tab-item {
  position: relative;
  min-width: 140px;
  max-width: 180px;
  padding: 8px 12px;
  padding-right: 24px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  background-color: var(--el-fill-color-light);
  border: 1px solid transparent;
}

.tab-item:hover {
  background-color: var(--el-fill-color);
}

.tab-item.active {
  background-color: var(--el-bg-color);
  border-color: var(--el-border-color);
  box-shadow: var(--el-box-shadow-light);
}

.tab-close {
  position: absolute;
  top: 4px;
  right: 4px;
  background: none;
  border: none;
  padding: 2px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  opacity: 0;
  transition: opacity 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tab-item:hover .tab-close {
  opacity: 1;
}

.tab-close:hover {
  color: var(--el-color-danger);
}

.tab-content {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tab-time {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.tab-title {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Dropdown */
.dropdown-wrapper {
  position: relative;
  flex-shrink: 0;
}

.add-btn {
  flex-shrink: 0;
}

.dropdown-menu {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  width: 280px;
  max-height: 400px;
  overflow-y: auto;
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  box-shadow: var(--el-box-shadow-dark);
  z-index: 50;
  padding: 4px 0;
}

.dropdown-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  cursor: pointer;
  transition: background-color 0.2s;
  font-size: 13px;
}

.dropdown-item:hover {
  background-color: var(--el-fill-color-light);
}

.create-item {
  font-weight: 500;
  color: var(--el-text-color-primary);
  border-bottom: 1px solid var(--el-border-color-light);
  margin-bottom: 4px;
  padding-bottom: 10px;
}

.dropdown-divider {
  height: 1px;
  background-color: var(--el-border-color-light);
  margin: 4px 0;
}

.dropdown-loading,
.dropdown-empty {
  padding: 20px;
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.session-item {
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.session-info {
  width: 100%;
}

.session-title {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.session-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.dot {
  opacity: 0.5;
}
</style>
