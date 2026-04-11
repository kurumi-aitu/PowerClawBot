<template>
  <div class="tools-container">
    <div class="tools-header">
      <h3>{{ t('tools.list') }}</h3>
      <!-- 搜索框 -->
      <el-input
        v-model="searchQuery"
        placeholder="搜索工具（名称、描述）"
        clearable
        class="search-input"
        style="width: 300px"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
    </div>

    <el-scrollbar class="tools-content">
      <div v-if="paginatedTools.length > 0" class="config-grid">
        <el-card
          v-for="tool in paginatedTools"
          :key="tool.name"
          class="tool-card"
          :class="{ 'is-disabled': tool.isEnabled === false }"
          shadow="hover"
        >
          <div class="card-header">
            <div class="card-info">
              <div class="card-icon">
                <el-icon><Tools /></el-icon>
              </div>
              <div class="card-text">
                <h4 class="card-title">{{ tool.name }}</h4>
                <p class="card-description">{{ tool.describe }}</p>
              </div>
            </div>
            <div class="card-actions">
              <el-switch
                :model-value="tool.isEnabled !== false"
                @change="(value: boolean) => toggleToolEnabled(tool.name, value)"
              />
            </div>
          </div>
          <div class="card-footer">
            <el-button size="small" @click="testTool(tool)">
              <el-icon><VideoPlay /></el-icon>
              {{ t('tools.test') }}
            </el-button>
          </div>
        </el-card>
      </div>
      <div v-else class="empty-state">
        <el-empty :description="t('common.no_data')" />
      </div>
      <div v-if="filteredTools.length > pageSize" class="pagination-container">
        <el-pagination
          v-model:current-page="currentPage"
          :page-size="pageSize"
          :total="filteredTools.length"
          layout="prev, pager, next, total"
          background
        />
      </div>
    </el-scrollbar>

    <!-- 测试工具对话框 -->
    <TestToolDialog
      v-model="testDialogVisible"
      :tool="selectedTool"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import { Tools, VideoPlay } from '@element-plus/icons-vue';
import { toolsApi } from '../../api/tools.js';
import type { ITools } from '@xyxandwxx/common';
import TestToolDialog from './components/TestToolDialog.vue';

const { t } = useI18n();
const tools = ref<ITools[]>([]);
const testDialogVisible = ref(false);
const selectedTool = ref<ITools | undefined>();
const searchQuery = ref('');
const currentPage = ref(1);
const pageSize = ref(12);

onMounted(async () => {
  await loadTools();
});

const loadTools = async () => {
  try {
    const res = await toolsApi.getAll();
    if (res.success && res.data) {
      tools.value = res.data;
    }
  } catch (error) {
    console.error('Failed to load tools:', error);
    ElMessage.error(t('common.error'));
  }
};

const filteredTools = computed(() => {
  if (!searchQuery.value.trim()) {
    return tools.value;
  }
  const query = searchQuery.value.toLowerCase();
  return tools.value.filter(tool =>
    tool.name.toLowerCase().includes(query) ||
    (tool.describe && tool.describe.toLowerCase().includes(query))
  );
});

const paginatedTools = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  const end = start + pageSize.value;
  return filteredTools.value.slice(start, end);
});

const toggleToolEnabled = async (name: string, enabled: boolean) => {
  try {
    const res = await toolsApi.disable(name, !enabled);
    if (res.success) {
      ElMessage.success(t(enabled ? 'tools.enabled_success' : 'tools.disabled_success'));
      await loadTools();
    }
  } catch (error) {
    console.error('Failed to toggle tool:', error);
    ElMessage.error(t('common.error'));
  }
};

const testTool = (tool: ITools) => {
  selectedTool.value = tool;
  testDialogVisible.value = true;
};
</script>

<style scoped>
.tools-container {
  padding: 24px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.tools-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.tools-header h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.tools-content {
  flex: 1;
  overflow-y: auto;
}

.config-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 16px;
}

.tool-card {
  transition: all 0.3s ease;
  border: 2px solid transparent;
}

.tool-card:hover {
  transform: translateY(-2px);
}

.tool-card.is-disabled {
  opacity: 0.5;
}

.tool-card.is-disabled .card-title {
  text-decoration: line-through;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
}

.card-info {
  display: flex;
  gap: 12px;
  flex: 1;
  min-width: 0;
}

.card-icon {
  font-size: 24px;
  color: var(--el-color-success);
  flex-shrink: 0;
}

.card-text {
  flex: 1;
  min-width: 0;
}

.card-title {
  margin: 0 0 4px 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-description {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.card-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.card-footer {
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.empty-state {
  padding: 40px 0;
}

.pagination-container {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}
</style>
