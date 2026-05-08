<template>
  <el-dialog
    v-model="visible"
    title="管理MCP服务"
    width="1000px"
    :close-on-click-modal="false"
    @open="loadServices"
  >
    <div class="manage-container">
      <el-table
        :data="services"
        v-loading="loading"
        style="width: 100%"
      >
        <el-table-column prop="name" label="服务名称" width="200" />
        <el-table-column prop="config.describe" label="描述" min-width="200" />
        <el-table-column label="传输类型" width="100">
          <template #default="{ row }">
            <el-tag size="small">{{ row.config.transportType }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="连接状态" width="120">
          <template #default="{ row }">
            <el-tag
              :type="row.status.connected ? 'success' : 'danger'"
              size="small"
            >
              {{ row.status.connected ? '已连接' : '连接失败' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="错误信息" min-width="150">
          <template #default="{ row }">
            <span
              v-if="row.status.error"
              class="error-text"
              :title="row.status.error"
            >
              {{ row.status.error }}
            </span>
            <span v-else class="text-secondary">-</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button
              size="small"
              @click="handleEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="!row.status.connected"
              size="small"
              type="warning"
              @click="handleReload(row)"
              :loading="reloadingMap[row.name]"
            >
              重试
            </el-button>
            <el-button
              size="small"
              type="danger"
              @click="handleDelete(row)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="services.length === 0 && !loading" class="empty-state">
        <el-empty description="暂无MCP服务" />
      </div>
    </div>

    <!-- 编辑对话框 -->
    <AddMCPDialog
      v-model="editDialogVisible"
      :edit-service="editingService"
      @success="handleEditSuccess"
    />
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { mcpsApi, type McpService } from '../../../api/index.js';
import AddMCPDialog from './AddMCPDialog.vue';

interface Props {
  modelValue: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'success': [];
}>();

const visible = ref(false);
const loading = ref(false);
const services = ref<McpService[]>([]);
const editDialogVisible = ref(false);
const editingService = ref<{ name: string; config: any } | undefined>();
const reloadingMap = ref<Record<string, boolean>>({});

watch(() => props.modelValue, (val) => {
  visible.value = val;
});

watch(visible, (val) => {
  emit('update:modelValue', val);
});

const loadServices = async () => {
  loading.value = true;
  try {
    const res = await mcpsApi.getAll();
    if (res.success && res.data) {
      services.value = res.data;
    }
  } catch (error) {
    ElMessage.error('加载MCP服务列表失败');
  } finally {
    loading.value = false;
  }
};

const handleEdit = (row: McpService) => {
  editingService.value = {
    name: row.name,
    config: row.config
  };
  editDialogVisible.value = true;
};

const handleReload = async (row: McpService) => {
  reloadingMap.value[row.name] = true;
  try {
    const res = await mcpsApi.reload(row.name);
    if (res.success) {
      ElMessage.success('重新连接成功');
      await loadServices();
      emit('success');
    } else {
      ElMessage.error(res.error || '重新连接失败');
    }
  } catch (error) {
    ElMessage.error('重新连接失败');
  } finally {
    reloadingMap.value[row.name] = false;
  }
};

const handleDelete = async (row: McpService) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除MCP服务"${row.name}"吗？此操作不可恢复。`,
      '确认删除',
      {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      }
    );

    const res = await mcpsApi.delete(row.name);
    if (res.success) {
      ElMessage.success('删除成功');
      await loadServices();
      emit('success');
    } else {
      ElMessage.error(res.error || '删除失败');
    }
  } catch (error: any) {
    if (error !== 'cancel') {
      ElMessage.error('删除失败');
    }
  }
};

const handleEditSuccess = async () => {
  await loadServices();
  emit('success');
};
</script>

<style scoped>
.manage-container {
  min-height: 400px;
}

.error-text {
  color: var(--el-color-danger);
  font-size: 12px;
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.text-secondary {
  color: var(--el-text-color-secondary);
}

.empty-state {
  padding: 60px 0;
}
</style>
