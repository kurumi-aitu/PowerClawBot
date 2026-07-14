<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { ChatDotRound, Plus, Fold, Expand } from '@element-plus/icons-vue';
import { useChatStore, useUserStore } from '@xyxandwxx/agent-chat';
import { messagesApi } from '@xyxandwxx/agent-chat';
import type { WorkflowContextHistoryHeader } from '@xyxandwxx/agent-chat';

interface Props {
  horizontalAlignment?: 'Left' | 'Center' | 'Right' | 'Full';
  margin?: string;
  inputWidth?: string;
}

const props = withDefaults(defineProps<Props>(), {
  horizontalAlignment: 'Full',
  margin: '10px 10px',
  inputWidth: ''
});

const emit = defineEmits<{
  'new-session': [];
  'switch-session': [sessionId: string];
  'update:horizontalAlignment': [value: 'Left' | 'Center' | 'Right' | 'Full'];
  'update:margin': [value: string];
  'update:inputWidth': [value: string];
}>();

const chatStore = useChatStore();
const userStore = useUserStore();

// 侧边栏收起状态
const isCollapsed = ref(false);

// 会话列表状态
const sessions = ref<WorkflowContextHistoryHeader[]>([]);
const isLoadingSessions = ref(false);

// 用户头像文字
const userAvatarText = computed(() => {
  const name = userStore.user?.username || '';
  return name.length > 2 ? name.slice(-2) : name;
});

// 对齐方式选项
const alignmentOptions = [
  { label: 'Full（填充）', value: 'Full' },
  { label: 'Left（左对齐）', value: 'Left' },
  { label: 'Center（居中）', value: 'Center' },
  { label: 'Right（右对齐）', value: 'Right' },
];

// 切换侧边栏
const toggleSidebar = () => {
  isCollapsed.value = !isCollapsed.value;
};

// 加载会话列表
const loadSessions = async () => {
  isLoadingSessions.value = true;
  try {
    const result = await messagesApi.getHistorySessions();
    if (result.success && result.data) {
      sessions.value = result.data;
    }
  } catch (error) {
    console.error('[Sidebar] Failed to load sessions:', error);
  } finally {
    isLoadingSessions.value = false;
  }
};

// 切换会话
const handleSwitchSession = (sessionId: string) => {
  emit('switch-session', sessionId);
};

// 新建会话
const handleNewSession = () => {
  emit('new-session');
};

// 格式化时间
const formatTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  
  if (isToday) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  }
  
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return '昨天';
  }
  
  return date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
};

// 组件挂载时加载会话列表
onMounted(() => {
  loadSessions();
});

// 暴露刷新方法
defineExpose({
  loadSessions
});
</script>

<template>
  <aside class="sidebar" :class="{ collapsed: isCollapsed }">
    <!-- 侧边栏头部 -->
    <div class="sidebar-top">
      <!-- 用户信息 + 收起按钮 -->
      <div class="user-info">
        <el-avatar :size="32" class="user-avatar">
          {{ userAvatarText }}
        </el-avatar>
        <span v-if="!isCollapsed" class="user-name">{{ userStore.user?.username || '未登录' }}</span>
        <el-icon class="collapse-btn" @click="toggleSidebar">
          <Fold v-if="!isCollapsed" />
          <Expand v-else />
        </el-icon>
      </div>

      <!-- 新建会话按钮 -->
      <div class="sidebar-header">
        <el-button type="primary" class="new-session-btn" @click="handleNewSession">
          <el-icon><Plus /></el-icon>
          <span v-if="!isCollapsed">新建会话</span>
        </el-button>
      </div>
    </div>

    <!-- 历史会话列表 -->
    <div class="session-list">
      <div v-if="isLoadingSessions" class="session-loading">
        {{ isCollapsed ? '...' : '加载中...' }}
      </div>
      <div v-else-if="sessions.length === 0" class="session-empty">
        {{ isCollapsed ? '' : '暂无会话' }}
      </div>
      <div
        v-for="session in sessions"
        :key="session.sessionId"
        class="session-item"
        :class="{ active: session.sessionId === chatStore.sessionId }"
        :title="isCollapsed ? (session.title || '新会话') : ''"
        @click="handleSwitchSession(session.sessionId)"
      >
        <el-icon class="session-icon"><ChatDotRound /></el-icon>
        <div v-if="!isCollapsed" class="session-content">
          <div class="session-title">{{ session.title || '新会话' }}</div>
          <div class="session-time">{{ formatTime(session.timestamp) }}</div>
        </div>
      </div>
    </div>

    <!-- 底部工具栏配置 -->
    <div v-if="!isCollapsed" class="sidebar-footer">
      <div class="config-section">
        <div class="config-item">
          <span class="config-label">对齐方式</span>
          <el-select 
            :model-value="horizontalAlignment" 
            size="small"
            style="width: 100%;"
            @update:model-value="(val: string) => emit('update:horizontalAlignment', val as any)"
          >
            <el-option
              v-for="opt in alignmentOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
        </div>
        <div class="config-item">
          <span class="config-label">Margin</span>
          <el-input 
            :model-value="margin" 
            size="small"
            placeholder="如 10px 20px" 
            clearable
            @update:model-value="(val: string) => emit('update:margin', val)"
          />
        </div>
        <div class="config-item">
          <span class="config-label">InputWidth</span>
          <el-input 
            :model-value="inputWidth" 
            size="small"
            placeholder="如 600px / 80%" 
            clearable
            @update:model-value="(val: string) => emit('update:inputWidth', val)"
          />
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  width: 260px;
  background-color: #1e1e2e;
  border-right: 1px solid #313244;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  transition: width 0.3s ease;
  overflow: hidden;
}

.sidebar.collapsed {
  width: 56px;
}

/* 侧边栏顶部 */
.sidebar-top {
  flex-shrink: 0;
}

/* 用户信息 */
.user-info {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-bottom: 1px solid #313244;
}

.sidebar.collapsed .user-info {
  justify-content: center;
  padding: 12px 8px;
}

.user-avatar {
  background-color: #89b4fa;
  color: #1e1e2e;
  font-size: 14px;
  font-weight: 600;
  flex-shrink: 0;
}

.user-name {
  flex: 1;
  font-size: 14px;
  font-weight: 500;
  color: #cdd6f4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.collapse-btn {
  font-size: 18px;
  color: #6c7086;
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  transition: all 0.2s;
  flex-shrink: 0;
}

.collapse-btn:hover {
  color: #cdd6f4;
  background-color: #313244;
}

.sidebar.collapsed .user-avatar {
  display: none;
}

.sidebar.collapsed .collapse-btn {
  margin: 0 auto;
}

.sidebar-header {
  padding: 12px;
  border-bottom: 1px solid #313244;
}

.new-session-btn {
  width: 100%;
  background-color: #313244;
  border-color: #45475a;
  color: #cdd6f4;
}

.new-session-btn:hover {
  background-color: #45475a;
  border-color: #585b70;
}

/* 会话列表 */
.session-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.session-loading,
.session-empty {
  padding: 16px;
  text-align: center;
  color: #6c7086;
  font-size: 13px;
}

.session-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.2s;
  margin-bottom: 4px;
}

.session-item:hover {
  background-color: #313244;
}

.session-item.active {
  background-color: #45475a;
  border: 1px solid #585b70;
}

.session-icon {
  font-size: 18px;
  color: #6c7086;
  flex-shrink: 0;
}

.session-item.active .session-icon {
  color: #89b4fa;
}

.session-content {
  flex: 1;
  min-width: 0;
}

.session-title {
  font-size: 13px;
  font-weight: 500;
  color: #cdd6f4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.session-time {
  font-size: 11px;
  color: #6c7086;
  margin-top: 2px;
}

/* 底部工具栏配置 */
.sidebar-footer {
  flex-shrink: 0;
  border-top: 1px solid #313244;
  padding: 12px;
}

.config-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.config-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.config-label {
  font-size: 11px;
  color: #6c7086;
  white-space: nowrap;
}

/* 滚动条样式 */
.session-list::-webkit-scrollbar {
  width: 6px;
}

.session-list::-webkit-scrollbar-track {
  background: transparent;
}

.session-list::-webkit-scrollbar-thumb {
  background-color: #45475a;
  border-radius: 3px;
}

.session-list::-webkit-scrollbar-thumb:hover {
  background-color: #585b70;
}
</style>
