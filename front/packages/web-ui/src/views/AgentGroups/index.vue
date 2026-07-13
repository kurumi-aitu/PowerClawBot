<template>
  <div class="agent-groups-container">
    <div class="agent-groups-header">
      <h3>{{ t('agentGroups.title') }}</h3>
      <div class="header-right">
        <el-input
          v-model="searchQuery"
          :placeholder="t('agentGroups.search_placeholder')"
          clearable
          class="search-input"
          style="width: 300px"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-button @click="handleImportClick">
          <el-icon><Upload /></el-icon>
          {{ t('agentGroups.import') }}
        </el-button>
        <el-button type="primary" @click="showCreateDialog">
          <el-icon><Plus /></el-icon>
          {{ t('agentGroups.create') }}
        </el-button>
      </div>
    </div>

    <el-scrollbar class="agent-groups-content">
      <div v-if="paginatedGroups.length > 0" class="config-grid">
        <el-card
          v-for="group in paginatedGroups"
          :key="group.name"
          class="group-card"
          shadow="hover"
        >
          <div class="card-header">
            <div class="card-info">
              <div class="card-icon">
                <el-icon><Collection /></el-icon>
              </div>
              <div class="card-text">
                <h4 class="card-title">{{ group.name }}</h4>
                <p class="card-description">{{ group.describe || t('agentGroups.no_describe') }}</p>
              </div>
            </div>
            <div class="card-actions">
              <el-button size="small" circle @click="editGroup(group)" :title="t('agentGroups.edit')">
                <el-icon><Edit /></el-icon>
              </el-button>
              <el-button size="small" circle @click="exportGroup(group.name)" :title="t('agentGroups.export')">
                <el-icon><Download /></el-icon>
              </el-button>
              <el-button size="small" circle type="danger" @click="deleteGroup(group.name)" :title="t('common.delete')">
                <el-icon><Delete /></el-icon>
              </el-button>
            </div>
          </div>

          <div class="card-meta">
            <div class="meta-item">
              <el-icon><User /></el-icon>
              <span>{{ t('agentGroups.member_count', { count: group.members.length }) }}</span>
            </div>
            <div class="meta-item">
              <el-icon><Flag /></el-icon>
              <span>{{ t('agentGroups.entry_agent') }}: {{ group.entryAgent || '-' }}</span>
            </div>
          </div>

          <div class="card-members">
            <el-tag
              v-for="member in group.members.slice(0, 5)"
              :key="member"
              size="small"
              type="info"
              class="member-tag"
            >
              {{ member }}
            </el-tag>
            <el-tag v-if="group.members.length > 5" size="small" type="info">
              +{{ group.members.length - 5 }}
            </el-tag>
            <span v-if="group.members.length === 0" class="no-members">
              {{ t('agentGroups.no_members') }}
            </span>
          </div>
        </el-card>
      </div>
      <div v-else class="empty-state">
        <el-empty :description="t('common.no_data')" />
      </div>

      <div v-if="filteredGroups.length > pageSize" class="pagination-container">
        <el-pagination
          v-model:current-page="currentPage"
          :page-size="pageSize"
          :total="filteredGroups.length"
          layout="prev, pager, next, total"
          background
        />
      </div>
    </el-scrollbar>

    <!-- 创建/编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEditing ? t('agentGroups.edit') : t('agentGroups.create')"
      width="560px"
      :close-on-click-modal="false"
    >
      <el-form :model="form" label-width="100px" :rules="formRules" ref="formRef">
        <!-- 基本信息 -->
        <el-form-item :label="t('agentGroups.name')" prop="name">
          <el-input
            v-model="form.name"
            :disabled="isEditing"
            :placeholder="t('agentGroups.name_placeholder')"
          />
        </el-form-item>

        <el-form-item :label="t('agentGroups.describe')">
          <el-input
            v-model="form.describe"
            type="textarea"
            :rows="2"
            :placeholder="t('agentGroups.describe_placeholder')"
          />
        </el-form-item>

        <el-form-item :label="t('agentGroups.entry_agent')" prop="entryAgent">
          <el-select
            v-model="form.entryAgent"
            :placeholder="t('agentGroups.entry_agent_placeholder')"
            style="width: 100%"
            clearable
          >
            <el-option
              v-for="agent in availableEntryAgents"
              :key="agent.name"
              :label="agent.name"
              :value="agent.name"
            />
          </el-select>
        </el-form-item>

        <!-- 成员管理 -->
        <el-divider>{{ t('agentGroups.members') }}</el-divider>

        <div class="members-section">
          <div class="members-header">
            <span>{{ t('agentGroups.members') }}</span>
            <el-button size="small" type="primary" @click="openAddMemberDialog">
              <el-icon><Plus /></el-icon>
              {{ t('agentGroups.add_member') }}
            </el-button>
          </div>

          <div v-if="form.members.length > 0" class="members-list">
            <el-tag
              v-for="member in form.members"
              :key="member"
              closable
              size="small"
              type="info"
              class="member-tag"
              @close="removeMember(member)"
            >
              {{ member }}
            </el-tag>
          </div>
          <div v-else class="no-members-hint">
            {{ t('agentGroups.no_members_hint') }}
          </div>
        </div>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button type="primary" @click="saveGroup" :loading="saving">
          {{ t('common.save') }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 添加成员弹窗 -->
    <el-dialog
      v-model="addMemberVisible"
      :title="t('agentGroups.add_member')"
      width="400px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-select
        v-model="selectedMember"
        :placeholder="t('agentGroups.select_agent_placeholder')"
        style="width: 100%"
        filterable
      >
        <el-option
          v-for="agent in selectableAgents"
          :key="agent.name"
          :label="agent.name"
          :value="agent.name"
        />
      </el-select>

      <template #footer>
        <el-button @click="addMemberVisible = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button type="primary" @click="confirmAddMember" :disabled="!selectedMember">
          {{ t('common.confirm') }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 导入对话框 -->
    <el-dialog
      v-model="importDialogVisible"
      :title="t('agentGroups.import_title')"
      width="600px"
      :close-on-click-modal="false"
      @close="closeImportDialog"
    >
      <div class="import-content">
        <!-- 文件上传 -->
        <el-upload
          class="upload-area"
          drag
          :auto-upload="false"
          :show-file-list="false"
          :on-change="handleFileChange"
          accept=".zip"
        >
          <div class="upload-content">
            <el-icon class="upload-icon"><Upload /></el-icon>
            <div class="upload-text">
              <p v-if="!importFile" class="upload-hint">{{ t('agentGroups.select_zip_file') }}</p>
              <p v-else class="file-name">{{ importFile.name }}</p>
            </div>
          </div>
        </el-upload>

        <!-- 冲突信息 -->
        <div v-if="conflicts && importFile" class="conflicts-info">
          <!-- 冲突详情 -->
          <div v-if="conflicts.hasConflict" class="conflict-details">
            <el-alert :title="t('agentGroups.import_conflicts')" type="warning" :closable="false" show-icon>
              <div class="conflict-list">
                <!-- 智能体冲突 -->
                <div v-if="conflicts.agentConflicts && conflicts.agentConflicts.length > 0" class="conflict-item">
                  <p class="conflict-label">{{ t('agentGroups.conflicting_agents') }}:</p>
                  <div class="tags">
                    <el-tag
                      v-for="item in conflicts.agentConflicts"
                      :key="item.name"
                      size="small"
                      :type="item.exists ? 'warning' : 'info'"
                    >
                      {{ item.name }}
                    </el-tag>
                  </div>
                </div>

                <!-- 技能冲突 -->
                <div v-if="conflicts.skillConflicts && conflicts.skillConflicts.length > 0" class="conflict-item">
                  <p class="conflict-label">{{ t('agentGroups.conflicting_skills') }}:</p>
                  <div class="tags">
                    <el-tag
                      v-for="item in conflicts.skillConflicts"
                      :key="item.name"
                      size="small"
                      :type="item.exists ? 'warning' : 'info'"
                    >
                      {{ item.name }}
                    </el-tag>
                  </div>
                </div>

                <!-- MCP 服务冲突 -->
                <div v-if="conflicts.mcpConflicts && conflicts.mcpConflicts.length > 0" class="conflict-item">
                  <p class="conflict-label">{{ t('agentGroups.conflicting_mcps') || 'MCP 服务冲突' }}:</p>
                  <div class="tags">
                    <el-tag
                      v-for="item in conflicts.mcpConflicts"
                      :key="item.name"
                      size="small"
                      :type="item.exists ? 'warning' : 'info'"
                    >
                      {{ item.name }}
                    </el-tag>
                  </div>
                </div>

                <!-- 覆盖警告 -->
                <el-alert
                  class="overwrite-warning"
                  :title="t('agentGroups.overwrite_warning')"
                  type="warning"
                  :closable="false"
                />
              </div>
            </el-alert>
          </div>

          <!-- 无冲突 -->
          <div v-else>
            <el-alert :title="t('agentGroups.no_conflicts')" type="success" :closable="false" show-icon />
          </div>
        </div>

        <!-- 导入进度 -->
        <div v-if="importing && importProgress" class="import-progress">
          <el-progress
            :percentage="importProgress.percent"
            :status="importProgress.step === 'error' ? 'exception' : importProgress.step === 'done' ? 'success' : undefined"
            :stroke-width="20"
            :text-inside="true"
          />
          <p class="progress-message">{{ importProgress.message }}</p>
        </div>
      </div>

      <template #footer>
        <el-button @click="closeImportDialog" :disabled="importing">
          {{ t('common.cancel') }}
        </el-button>
        <el-button
          v-if="conflicts && conflicts.hasConflict"
          type="warning"
          @click="confirmImport(true)"
          :disabled="!importFile || importing"
          :loading="importing"
        >
          {{ t('agentGroups.overwrite') }}
        </el-button>
        <el-button
          v-else
          type="primary"
          @click="confirmImport(false)"
          :disabled="!importFile || importing"
          :loading="importing"
        >
          {{ t('common.confirm') }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import type { FormInstance, FormRules, UploadFile } from 'element-plus';
import { Plus, Search, Edit, Delete, Collection, User, Flag, Download, Upload } from '@element-plus/icons-vue';
import { agentsApi, agentGroupsApi } from '../../api/index.js';
import type { IAgent, AgentGroup } from '@xyxandwxx/agent-chat';
import type { ImportProgress } from '@xyxandwxx/agent-chat';

const { t } = useI18n();

const groups = ref<AgentGroup[]>([]);
const agents = ref<IAgent[]>([]);
const searchQuery = ref('');
const currentPage = ref(1);
const pageSize = ref(12);
const saving = ref(false);

const dialogVisible = ref(false);
const isEditing = ref(false);
const editingGroupName = ref('');
const formRef = ref<FormInstance>();
const form = reactive({
  name: '',
  describe: '',
  entryAgent: '',
  members: [] as string[]
});

const addMemberVisible = ref(false);
const selectedMember = ref('');

const importDialogVisible = ref(false);
const importFile = ref<File | null>(null);
const conflicts = ref<any>(null);
const importing = ref(false);
const importProgress = ref<ImportProgress | null>(null);

const formRules: FormRules = {
  name: [{ required: true, message: t('agentGroups.name_required'), trigger: 'blur' }],
  entryAgent: [{ required: true, message: t('agentGroups.entry_agent_required'), trigger: 'change' }]
};

onMounted(async () => {
  await loadData();
});

const loadData = async () => {
  try {
    const [agentsRes, groupsRes] = await Promise.all([
      agentsApi.getAll(),
      agentGroupsApi.getAll()
    ]);

    if (agentsRes.success && agentsRes.data) {
      agents.value = agentsRes.data;
    }

    if (groupsRes.success && groupsRes.data) {
      groups.value = groupsRes.data;
    }
  } catch (error) {
    console.error('Failed to load data:', error);
    ElMessage.error(t('common.error'));
  }
};

const filteredGroups = computed(() => {
  if (!searchQuery.value.trim()) {
    return groups.value;
  }
  const query = searchQuery.value.toLowerCase();
  return groups.value.filter(group =>
    group.name.toLowerCase().includes(query) ||
    (group.describe && group.describe.toLowerCase().includes(query)) ||
    group.members.some(m => m.toLowerCase().includes(query))
  );
});

const paginatedGroups = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  const end = start + pageSize.value;
  return filteredGroups.value.slice(start, end);
});

// 可作为入口智能体的列表（当前组内成员）
const availableEntryAgents = computed(() => {
  return agents.value.filter(a => form.members.includes(a.name) && a.isEnabled !== false);
});

// 弹窗中可添加的成员（未在组中的智能体）
const selectableAgents = computed(() => {
  return agents.value.filter(a => !form.members.includes(a.name));
});

const showCreateDialog = () => {
  isEditing.value = false;
  editingGroupName.value = '';
  form.name = '';
  form.describe = '';
  form.entryAgent = '';
  form.members = [];
  dialogVisible.value = true;
};

const editGroup = (group: AgentGroup) => {
  isEditing.value = true;
  editingGroupName.value = group.name;
  form.name = group.name;
  form.describe = group.describe || '';
  form.entryAgent = group.entryAgent || '';
  form.members = [...group.members];
  dialogVisible.value = true;
};

const saveGroup = async () => {
  if (!formRef.value) return;

  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  saving.value = true;
  try {
    if (isEditing.value) {
      // 更新组基本信息
      const updates: Partial<Pick<AgentGroup, 'name' | 'describe' | 'entryAgent'>> = {};
      if (form.describe !== undefined) updates.describe = form.describe;
      if (form.entryAgent !== undefined) updates.entryAgent = form.entryAgent;

      const res = await agentGroupsApi.update(editingGroupName.value, updates);
      if (!res.success) {
        ElMessage.error(t('common.save_failed'));
        return;
      }

      // 同步成员：先获取原组成员，计算差异
      const originalGroup = groups.value.find(g => g.name === editingGroupName.value);
      if (originalGroup) {
        const toAdd = form.members.filter(m => !originalGroup.members.includes(m));
        const toRemove = originalGroup.members.filter(m => !form.members.includes(m));

        for (const agentName of toAdd) {
          await agentGroupsApi.addMember(editingGroupName.value, agentName);
        }
        for (const agentName of toRemove) {
          await agentGroupsApi.removeMember(editingGroupName.value, agentName);
        }
      }

      ElMessage.success(t('common.save_success'));
    } else {
      // 创建新组
      const res = await agentGroupsApi.create(
        form.name,
        form.describe,
        form.entryAgent
      );
      if (res.success) {
        // 添加成员
        for (const agentName of form.members) {
          await agentGroupsApi.addMember(form.name, agentName);
        }
        ElMessage.success(t('common.create_success'));
      }
    }

    dialogVisible.value = false;
    await loadData();
  } catch (error: any) {
    console.error('Failed to save group:', error);
    ElMessage.error(error?.response?.data?.error || t('common.error'));
  } finally {
    saving.value = false;
  }
};

const deleteGroup = async (name: string) => {
  try {
    await ElMessageBox.confirm(
      t('agentGroups.delete_confirm', { name }),
      t('common.warning'),
      {
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
        type: 'warning'
      }
    );

    const res = await agentGroupsApi.delete(name);
    if (res.success) {
      ElMessage.success(t('common.delete_success'));
      await loadData();
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('Failed to delete group:', error);
      ElMessage.error(t('common.error'));
    }
  }
};

const openAddMemberDialog = () => {
  selectedMember.value = '';
  addMemberVisible.value = true;
};

const removeMember = (member: string) => {
  const index = form.members.indexOf(member);
  if (index > -1) {
    form.members.splice(index, 1);
  }
};

const confirmAddMember = () => {
  if (selectedMember.value && !form.members.includes(selectedMember.value)) {
    form.members.push(selectedMember.value);
  }
  selectedMember.value = '';
  addMemberVisible.value = false;
};

const exportGroup = async (groupName: string) => {
  try {
    const response = await agentGroupsApi.export(groupName);

    // 响应拦截器会提取 response.data，所以 response 就是 Blob
    // 但也可能是完整的 AxiosResponse，需要兼容处理
    const blob = response instanceof Blob ? response : response.data;

    // 检查是否是错误响应（JSON 格式的 Blob）
    if (blob instanceof Blob && blob.type === 'application/json') {
      const text = await blob.text();
      try {
        const errorData = JSON.parse(text);
        if (!errorData.success && errorData.error) {
          ElMessage.error(errorData.error);
          return;
        }
      } catch {
        // 解析失败，继续正常的下载流程
      }
    }

    // 创建下载链接
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${groupName}.zip`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);

    ElMessage.success(t('agentGroups.export_success'));
  } catch (error: any) {
    console.error('Failed to export group:', error);
    // 尝试从错误响应中提取具体的错误信息
    let errorMessage = t('common.error');
    if (error?.response?.data instanceof Blob) {
      try {
        const text = await error.response.data.text();
        const errorData = JSON.parse(text);
        if (errorData.error) {
          errorMessage = errorData.error;
        }
      } catch {
        // 解析失败，使用默认错误信息
      }
    } else if (error?.message) {
      errorMessage = error.message;
    }
    ElMessage.error(errorMessage);
  }
};

const handleImportClick = () => {
  importDialogVisible.value = true;
};

const handleFileChange = async (file: UploadFile) => {
  if (!file.raw) return false;

  if (!file.name.endsWith('.zip')) {
    ElMessage.warning(t('agentGroups.select_zip_file'));
    return false;
  }

  try {
    importFile.value = file.raw;

    // 检查冲突（使用新的统一接口）
    const res = await agentsApi.checkImport(file.raw);
    if (res.success && res.data) {
      conflicts.value = res.data;
    }
  } catch (error) {
    console.error('Failed to check import:', error);
    ElMessage.error(t('common.error'));
  }

  return false; // 阻止自动上传
};

const confirmImport = async (overwrite: boolean) => {
  if (!importFile.value) return;

  importing.value = true;
  importProgress.value = null;

  try {
    // 使用新的统一导入接口（支持 SSE 进度推送）
    const res = await agentsApi.import(importFile.value, overwrite, (progress) => {
      importProgress.value = progress;
    });

    if (res.success) {
      ElMessage.success(t('agentGroups.import_success'));
      importDialogVisible.value = false;
      importFile.value = null;
      conflicts.value = null;
      importProgress.value = null;
      await loadData();
    }
  } catch (error: any) {
    console.error('Failed to import:', error);
    ElMessage.error(error?.error || error?.message || t('common.error'));
  } finally {
    importing.value = false;
  }
};

const closeImportDialog = () => {
  importDialogVisible.value = false;
  importFile.value = null;
  conflicts.value = null;
  importProgress.value = null;
};
</script>

<style scoped>
.agent-groups-container {
  padding: 24px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.agent-groups-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.agent-groups-header h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.header-right {
  display: flex;
  gap: 12px;
  align-items: center;
}

.agent-groups-content {
  flex: 1;
  overflow-y: auto;
}

.config-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 16px;
}

.group-card {
  transition: all 0.3s ease;
  border: 2px solid transparent;
}

.group-card:hover {
  transform: translateY(-2px);
  border-color: var(--el-color-primary-light-7);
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
  font-size: 28px;
  color: var(--el-color-primary);
  flex-shrink: 0;
  display: flex;
  align-items: center;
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
  flex-shrink: 0;
}

.card-meta {
  display: flex;
  gap: 16px;
  margin-bottom: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.card-members {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 24px;
}

.member-tag {
  margin-right: 0;
}

.no-members {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.empty-state {
  padding: 40px 0;
}

.pagination-container {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}

/* 弹窗内成员管理 */
.members-section {
  padding: 0 12px;
}

.members-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.members-header span {
  font-weight: 600;
  font-size: 14px;
  color: var(--el-text-color-primary);
}

.members-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 32px;
  padding: 8px;
  border-radius: 4px;
  background-color: var(--el-fill-color-light);
}

.no-members-hint {
  padding: 16px;
  text-align: center;
  color: var(--el-text-color-placeholder);
  font-size: 13px;
  background-color: var(--el-fill-color-light);
  border-radius: 4px;
}

/* 导入对话框样式 */
.import-content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.upload-area {
  width: 100%;
}

.upload-content {
  padding: 40px;
  text-align: center;
}

.upload-icon {
  font-size: 60px;
  color: var(--el-color-primary);
  margin-bottom: 16px;
}

.upload-text {
  margin-top: 16px;
}

.upload-hint {
  font-size: 14px;
  color: var(--el-text-color-secondary);
  margin: 0;
}

.file-name {
  font-size: 14px;
  color: var(--el-text-color-primary);
  font-weight: 500;
  margin: 0;
}

.conflicts-info {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.group-name {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 500;
}

.conflict-details {
  margin-top: 8px;
}

.conflict-list {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.conflict-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.conflict-label {
  font-size: 13px;
  font-weight: 500;
  margin: 0;
  color: var(--el-text-color-primary);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.overwrite-warning {
  margin-top: 8px;
}

/* 导入进度样式 */
.import-progress {
  margin-top: 20px;
  padding: 16px;
  background-color: var(--el-fill-color-lighter);
  border-radius: 8px;
}

.progress-message {
  margin: 8px 0 0 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
