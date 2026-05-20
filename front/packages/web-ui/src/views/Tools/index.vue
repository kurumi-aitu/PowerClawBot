<template>
  <div class="tools-container">
    <div class="tools-header">
      <h3>{{ t('tools.list') }}</h3>
      <div class="header-actions">
        <el-button type="primary" @click="addMCPDialogVisible = true">
          <el-icon><Plus /></el-icon>
          添加MCP服务
        </el-button>
        <el-button @click="manageMCPDialogVisible = true">
          <el-icon><Setting /></el-icon>
          管理MCP服务
        </el-button>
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
          <!-- 右上角类型标签 -->
          <el-tag
            v-if="tool.toolLibrary"
            class="type-tag"
            :type="tool.toolLibrary.toolsLibraryType === 'system' ? 'success' : 'warning'"
            size="small"
            :title="getLibraryTooltip(tool.toolLibrary)"
          >
            {{ tool.toolLibrary.toolsLibraryType === 'system' ? 'SYSTEM' : 'MCP' }}
          </el-tag>

          <div class="card-header">
            <div class="card-info">
              <div
                class="card-icon"
                :class="getToolIconClass(tool.toolLibrary)"
                :title="tool.toolLibrary ? getLibraryTooltip(tool.toolLibrary) : ''"
              >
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

    <!-- 添加MCP服务对话框 -->
    <AddMCPDialog
      v-model="addMCPDialogVisible"
      @success="handleMCPSuccess"
    />

    <!-- 管理MCP服务对话框 -->
    <ManageMCPDialog
      v-model="manageMCPDialogVisible"
      @success="handleMCPSuccess"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import { Tools, VideoPlay, Plus, Setting } from '@element-plus/icons-vue';
import { toolsApi } from '../../api/index.js';
import type { ITools } from '@xyxandwxx/api-gateway';
import TestToolDialog from './components/TestToolDialog.vue';
import AddMCPDialog from './components/AddMCPDialog.vue';
import ManageMCPDialog from './components/ManageMCPDialog.vue';

const { t } = useI18n();
const tools = ref<ITools[]>([]);
const testDialogVisible = ref(false);
const selectedTool = ref<ITools | undefined>();
const searchQuery = ref('');
const currentPage = ref(1);
const pageSize = ref(12);
const addMCPDialogVisible = ref(false);
const manageMCPDialogVisible = ref(false);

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

const getToolIconClass = (library: any) => {
  // 根据工具库类型返回图标样式类
  if (!library) {
    return 'icon-default';
  }
  if (library.toolsLibraryType === 'system') {
    return 'icon-system'; // 系统工具 - 绿色
  }
  return 'icon-mcp'; // MCP工具 - 橙色
};

const getLibraryTooltip = (library: any) => {
  // 返回工具库的提示信息
  if (!library) {
    return '';
  }
  if (library.toolsLibraryType === 'system') {
    return `系统工具库: ${library.name}`;
  }
  return `MCP工具库: ${library.name || '未知'}`;
};

const handleMCPSuccess = async () => {
  // MCP服务添加/编辑/删除成功后，重新加载工具列表
  await loadTools();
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

.header-actions {
  display: flex;
  gap: 12px;
  align-items: center;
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
  position: relative;
  transition: all 0.3s ease;
  border: 2px solid transparent;
}

.type-tag {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 1;
  font-weight: 600;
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
  flex-shrink: 0;
  cursor: help;
}

.card-icon.icon-system {
  color: var(--el-color-success);
}

.card-icon.icon-mcp {
  color: var(--el-color-warning);
}

.card-icon.icon-default {
  color: var(--el-text-color-secondary);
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
