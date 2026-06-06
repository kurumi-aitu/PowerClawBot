<template>
  <div class="user-agent-mapping">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>用户Agent匹配管理</span>
          <el-button type="primary" :icon="Refresh" @click="loadData">刷新</el-button>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="users"
        stripe
        style="width: 100%"
      >
        <el-table-column prop="username" label="用户名" width="180" />
        <el-table-column prop="role" label="角色" width="120">
          <template #default="{ row }">
            <el-tag
              :type="row.role === 'admin' ? 'danger' : row.role === 'tenant' ? 'warning' : 'info'"
            >
              {{ roleText(row.role) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="agent" label="绑定Agent" width="200">
          <template #default="{ row }">
            <el-tag v-if="row.agent" type="success">{{ row.agent }}</el-tag>
            <span v-else style="color: #999;">未绑定</span>
          </template>
        </el-table-column>
        <el-table-column prop="isEnabled" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.isEnabled ? 'success' : 'danger'">
              {{ row.isEnabled ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column prop="lastLoginAt" label="最后登录" width="180">
          <template #default="{ row }">
            {{ row.lastLoginAt ? formatDate(row.lastLoginAt) : '从未登录' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" fixed="right" width="150">
          <template #default="{ row }">
            <el-button
              type="primary"
              size="small"
              @click="handleEditAgent(row)"
            >
              配置Agent
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- Agent配置对话框 -->
    <el-dialog
      v-model="dialogVisible"
      :title="`配置Agent - ${currentUser?.username}`"
      width="500px"
    >
      <el-form :model="form" label-width="100px">
        <el-form-item label="Agent名称">
          <el-select
            v-model="form.agent"
            placeholder="请选择Agent（留空则清除绑定）"
            clearable
            filterable
            style="width: 100%"
          >
            <el-option
              v-for="agent in agents"
              :key="agent.name"
              :label="agent.name"
              :value="agent.name"
            >
              <div style="display: flex; align-items: center;">
                <span style="margin-right: 8px;">{{ agent.icon }}</span>
                <span>{{ agent.name }}</span>
                <span style="margin-left: auto; color: #999; font-size: 12px;">
                  {{ agent.describe }}
                </span>
              </div>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="说明">
          <el-text type="info" size="small">
            为用户绑定入口Agent后，该用户登录时将直接使用指定的Agent进行对话
          </el-text>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">
          保存
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { Refresh } from '@element-plus/icons-vue';
import { usersApi, type UserListItem } from '../../api/index.js';
import { agentsApi } from '../../api/index.js';
import type { IAgent } from '@xyxandwxx/api-gateway';

const loading = ref(false);
const saving = ref(false);
const users = ref<UserListItem[]>([]);
const agents = ref<IAgent[]>([]);
const dialogVisible = ref(false);
const currentUser = ref<UserListItem | null>(null);
const form = ref({
  agent: ''
});

/**
 * 加载数据
 */
const loadData = async () => {
  try {
    loading.value = true;

    // 并行加载用户和Agent列表
    const [usersResponse, agentsResponse] = await Promise.all([
      usersApi.getAllUsers(),
      agentsApi.getAll()
    ]);

    if (usersResponse.success && usersResponse.data) {
      users.value = usersResponse.data;
    }

    if (agentsResponse.success && agentsResponse.data) {
      agents.value = agentsResponse.data;
    }
  } catch (error) {
    console.error('Failed to load data:', error);
    ElMessage.error('加载数据失败');
  } finally {
    loading.value = false;
  }
};

/**
 * 打开编辑对话框
 */
const handleEditAgent = (user: UserListItem) => {
  currentUser.value = user;
  form.value.agent = user.agent || '';
  dialogVisible.value = true;
};

/**
 * 保存Agent绑定
 */
const handleSave = async () => {
  if (!currentUser.value) return;

  try {
    saving.value = true;

    const response = await usersApi.updateUserAgent(currentUser.value.id, {
      agent: form.value.agent || undefined
    });

    if (response.success) {
      ElMessage.success('Agent绑定已更新');
      dialogVisible.value = false;

      // 更新本地数据
      const user = users.value.find(u => u.id === currentUser.value!.id);
      if (user) {
        user.agent = form.value.agent || undefined;
      }
    } else {
      ElMessage.error(response.error || '更新失败');
    }
  } catch (error) {
    console.error('Failed to update agent:', error);
    ElMessage.error('更新Agent绑定失败');
  } finally {
    saving.value = false;
  }
};

/**
 * 角色文本
 */
const roleText = (role: string) => {
  const map: Record<string, string> = {
    admin: '管理员',
    user: '普通用户',
    tenant: '租户'
  };
  return map[role] || role;
};

/**
 * 格式化日期
 */
const formatDate = (timestamp: number) => {
  return new Date(timestamp).toLocaleString('zh-CN');
};

onMounted(() => {
  loadData();
});
</script>

<style scoped>
.user-agent-mapping {
  padding: 20px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
