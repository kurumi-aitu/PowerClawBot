<template>
  <div class="skills-container">
    <div class="skills-header">
      <h3>{{ t('skills.list') }}</h3>
      <div class="header-actions">
        <el-input
          v-model="searchQuery"
          placeholder="搜索技能（名称、描述）"
          clearable
          class="search-input"
          style="width: 300px; margin-right: 12px;"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-upload
          :show-file-list="false"
          :http-request="handleImportSkill"
          accept=".zip"
        >
          <el-button size="default">
            <el-icon><Upload /></el-icon>
            {{ t('skills.import') }}
          </el-button>
        </el-upload>
        <el-button type="primary" size="default" @click="showCreateDialog">
          <el-icon><Plus /></el-icon>
          {{ t('skills.create') }}
        </el-button>
      </div>
    </div>

    <el-scrollbar class="skills-content">
      <div v-if="paginatedSkills.length > 0" class="config-grid">
        <el-card
          v-for="skill in paginatedSkills"
          :key="skill.name"
          class="skill-card"
          :class="{ 'is-disabled': skill.isEnabled === false }"
          shadow="hover"
        >
          <div class="card-header">
            <div class="card-info">
              <div class="card-icon">
                <el-icon><MagicStick /></el-icon>
              </div>
              <div class="card-text">
                <h4 class="card-title">{{ skill.name }}</h4>
                <p class="card-description">{{ skill.describe }}</p>
                <el-tag v-if="skill.global" size="small" type="success" style="margin-top: 8px;">
                  {{ t('skills.global') }}
                </el-tag>
              </div>
            </div>
            <el-switch
              :model-value="skill.isEnabled !== false"
              @change="(value: boolean) => toggleSkillEnabled(skill.name, value)"
            />
          </div>
          <div class="card-actions">
            <el-button size="small" @click.stop="openViewPanel(skill)">
              <el-icon><View /></el-icon>
              {{ t('skills.view') }}
            </el-button>
            <el-button size="small" type="danger" @click.stop="handleDeleteSkill(skill)">
              <el-icon><Delete /></el-icon>
              {{ t('common.delete') }}
            </el-button>
          </div>
        </el-card>
      </div>
      <div v-else class="empty-state">
        <el-empty :description="t('common.no_data')" />
      </div>
      <div v-if="filteredSkills.length > pageSize" class="pagination-container">
        <el-pagination
          v-model:current-page="currentPage"
          :page-size="pageSize"
          :total="filteredSkills.length"
          layout="prev, pager, next, total"
          background
        />
      </div>
    </el-scrollbar>

    <!-- 创建技能弹窗 -->
    <el-dialog
      v-model="createDialogVisible"
      :title="t('skills.create')"
      width="500px"
      :close-on-click-modal="false"
    >
      <el-form :model="createForm" label-width="80px">
        <el-form-item :label="t('skills.name')" required>
          <el-input
            v-model="createForm.name"
            :placeholder="t('skills.name_placeholder')"
            autofocus
          />
          <p class="form-hint">{{ t('skills.name_hint') }}</p>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="createDialogVisible = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button
          type="primary"
          @click="confirmCreate"
          :disabled="!createForm.name.trim()"
        >
          {{ t('common.confirm') }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 技能查看/编辑面板 -->
    <el-drawer
      v-model="drawerVisible"
      :title="isNewSkill ? t('skills.create') : editingSkill?.name"
      :size="drawerSize"
      direction="rtl"
      :before-close="closeDrawer"
    >
      <template #header>
        <div class="drawer-header">
          <div class="drawer-header-info">
            <div class="drawer-icon">
              <el-icon><MagicStick /></el-icon>
            </div>
            <div>
              <h3 class="drawer-title">{{ isNewSkill ? createForm.name : editingSkill?.name }}</h3>
              <el-tag v-if="!isNewSkill && editingSkill?.global" size="small" type="success">
                {{ t('skills.global') }}
              </el-tag>
              <el-tag v-if="isNewSkill" size="small" type="warning">
                {{ t('skills.new_skill') }}
              </el-tag>
            </div>
          </div>
          <div class="drawer-header-actions">
            <template v-if="!isEditing && !isNewSkill">
              <el-button type="primary" @click="enterEditMode">
                <el-icon><Edit /></el-icon>
                {{ t('skills.edit') }}
              </el-button>
            </template>
            <template v-else>
              <el-button @click="cancelEdit">
                {{ t('common.cancel') }}
              </el-button>
              <el-button type="primary" @click="saveSkill" :loading="saving">
                <el-icon><Check /></el-icon>
                {{ isNewSkill ? t('common.create') : t('common.save') }}
              </el-button>
            </template>
          </div>
        </div>
      </template>

      <template v-if="editingSkill || isNewSkill">
        <!-- 预览模式（仅编辑已有技能时） -->
        <div v-if="!isEditing && !isNewSkill" class="skill-preview">
          <div class="preview-section">
            <h4 class="section-title">{{ t('skills.describe') }}</h4>
            <div class="section-content description-content">
              {{ editingSkill?.describe || '-' }}
            </div>
          </div>
          <div class="preview-section">
            <h4 class="section-title">{{ t('skills.prompt') }}</h4>
            <div class="section-content markdown-preview" v-html="renderedPrompt"></div>
          </div>
        </div>

        <!-- 编辑模式 -->
        <div v-else class="skill-edit">
          <div class="edit-section">
            <h4 class="section-title">{{ t('skills.describe') }}</h4>
            <el-input
              v-model="editForm.describe"
              type="textarea"
              :rows="3"
              :placeholder="t('skills.describe_placeholder')"
            />
          </div>
          <div class="edit-section edit-prompt-section">
            <h4 class="section-title">{{ t('skills.prompt') }}</h4>
            <MarkdownEditor
              v-model="editForm.prompt"
              :placeholder="t('skills.prompt_placeholder')"
            />
          </div>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus, MagicStick, Search, View, Edit, Check, Upload, Delete } from '@element-plus/icons-vue';
import MarkdownIt from 'markdown-it';
import { skillsApi } from '../../api/index.js';
import type { ISkill } from '@xyxandwxx/agent-chat';
import MarkdownEditor from '../../components/MarkdownEditor.vue';

const { t } = useI18n();
const skills = ref<ISkill[]>([]);
const searchQuery = ref('');
const currentPage = ref(1);
const pageSize = ref(12);

// ===== 创建技能弹窗状态 =====
const createDialogVisible = ref(false);
const createForm = ref({
  name: ''
});

// ===== 查看/编辑面板状态 =====
const drawerVisible = ref(false);
const editingSkill = ref<ISkill | null>(null);
const isNewSkill = ref(false);
const isEditing = ref(false);
const saving = ref(false);
const editForm = reactive({
  describe: '',
  prompt: ''
});

// Markdown 渲染器
const md = new MarkdownIt();

// 抽屉宽度
const drawerSize = computed(() => 'min(70vw, 1000px)');

// 预览模式下的 Markdown 渲染
const renderedPrompt = computed(() => {
  return md.render(editingSkill.value?.prompt || '');
});

onMounted(async () => {
  await loadSkills();
});

const loadSkills = async () => {
  try {
    const res = await skillsApi.getAll();
    if (res.success && res.data) {
      skills.value = res.data;
    }
  } catch (error) {
    console.error('Failed to load skills:', error);
    ElMessage.error(t('common.error'));
  }
};

const filteredSkills = computed(() => {
  if (!searchQuery.value.trim()) {
    return skills.value;
  }
  const query = searchQuery.value.toLowerCase();
  return skills.value.filter(skill =>
    skill.name.toLowerCase().includes(query) ||
    (skill.describe && skill.describe.toLowerCase().includes(query))
  );
});

const paginatedSkills = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  const end = start + pageSize.value;
  return filteredSkills.value.slice(start, end);
});

const toggleSkillEnabled = async (name: string, enabled: boolean) => {
  try {
    const res = await skillsApi.disable(name, !enabled);
    if (res.success) {
      ElMessage.success(t(enabled ? 'skills.enabled_success' : 'skills.disabled_success'));
      await loadSkills();
    }
  } catch (error) {
    console.error('Failed to toggle skill:', error);
    ElMessage.error(t('common.error'));
  }
};

// ===== 导入技能 =====
const handleImportSkill = async (options: any) => {
  const file = options.file;
  try {
    const res = await skillsApi.upload(file);
    if (res.success) {
      ElMessage.success(res.message || t('skills.import_success'));
      await loadSkills();
    } else {
      ElMessage.error(res.error || t('skills.import_failed'));
    }
  } catch (error: any) {
    ElMessage.error(error?.message || t('skills.import_failed'));
  }
};

// ===== 删除技能 =====
const handleDeleteSkill = async (skill: ISkill) => {
  try {
    await ElMessageBox.confirm(
      t('skills.delete_confirm', { name: skill.name }),
      t('common.warning'),
      {
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
        type: 'warning'
      }
    );

    const res = await skillsApi.delete(skill.name);
    if (res.success) {
      ElMessage.success(t('common.delete_success'));
      await loadSkills();
    } else {
      ElMessage.error(res.error || t('common.error'));
    }
  } catch (error: any) {
    if (error !== 'cancel') {
      ElMessage.error(error?.message || t('common.error'));
    }
  }
};

// ===== 创建技能操作 =====
const showCreateDialog = () => {
  createForm.value.name = '';
  createDialogVisible.value = true;
};

const confirmCreate = () => {
  const name = createForm.value.name.trim();
  if (!name) return;

  // 检查名称是否已存在
  if (skills.value.some(s => s.name === name)) {
    ElMessage.warning(t('skills.name_exists'));
    return;
  }

  createDialogVisible.value = false;
  isNewSkill.value = true;
  editingSkill.value = null;
  editForm.describe = '';
  editForm.prompt = '';
  isEditing.value = true; // 新建时直接进入编辑模式
  drawerVisible.value = true;
};

// ===== 查看/编辑面板操作 =====
const openViewPanel = (skill: ISkill) => {
  editingSkill.value = skill;
  isNewSkill.value = false;
  editForm.describe = skill.describe || '';
  editForm.prompt = skill.prompt || '';
  isEditing.value = false;
  drawerVisible.value = true;
};

const closeDrawer = () => {
  drawerVisible.value = false;
  setTimeout(() => {
    editingSkill.value = null;
    isNewSkill.value = false;
    isEditing.value = false;
  }, 300);
};

const enterEditMode = () => {
  isEditing.value = true;
};

const cancelEdit = () => {
  if (isNewSkill.value) {
    // 新建技能时取消，直接关闭面板
    closeDrawer();
    return;
  }
  // 编辑已有技能时取消，恢复原始数据
  if (editingSkill.value) {
    editForm.describe = editingSkill.value.describe || '';
    editForm.prompt = editingSkill.value.prompt || '';
  }
  isEditing.value = false;
};

const saveSkill = async () => {
  saving.value = true;
  try {
    if (isNewSkill.value) {
      // 新建技能
      // @ts-ignore
      const res = await skillsApi.create({
        name: createForm.value.name.trim(),
        describe: editForm.describe,
        prompt: editForm.prompt,
        global: false
      });
      if (res.success) {
        ElMessage.success(t('common.create_success'));
        isNewSkill.value = false;
        isEditing.value = false;
        // 更新 editingSkill 为新创建的技能数据
        // @ts-ignore
        editingSkill.value = res.data || {
          name: createForm.value.name.trim(),
          describe: editForm.describe,
          prompt: editForm.prompt,
          global: false
        };
        await loadSkills();
      } else {
        ElMessage.error(t('common.create_failed'));
      }
    } else if (editingSkill.value) {
      // 更新已有技能
      const res = await skillsApi.update(editingSkill.value.name, {
        describe: editForm.describe,
        prompt: editForm.prompt
      });
      if (res.success) {
        ElMessage.success(t('common.save_success'));
        // 更新本地数据
        editingSkill.value.describe = editForm.describe;
        editingSkill.value.prompt = editForm.prompt;
        isEditing.value = false;
        await loadSkills();
      } else {
        ElMessage.error(t('common.save_failed'));
      }
    }
  } catch (error) {
    console.error('Failed to save skill:', error);
    ElMessage.error(t('common.error'));
  } finally {
    saving.value = false;
  }
};
</script>

<style scoped>
.skills-container {
  padding: 24px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.skills-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.skills-header h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.header-actions {
  display: flex;
  align-items: center;
}

.skills-content {
  flex: 1;
  overflow-y: auto;
}

.config-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 16px;
}

.skill-card {
  transition: all 0.3s ease;
  border: 2px solid transparent;
}

.skill-card:hover {
  transform: translateY(-2px);
}

.skill-card.is-disabled {
  opacity: 0.5;
}

.skill-card.is-disabled .card-title {
  text-decoration: line-through;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.card-info {
  display: flex;
  gap: 12px;
  flex: 1;
  min-width: 0;
}

.card-icon {
  font-size: 24px;
  color: var(--el-color-primary);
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
  justify-content: flex-end;
  margin-top: 12px;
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

/* ===== 抽屉面板样式 ===== */
.drawer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
}

.drawer-header-info {
  display: flex;
  align-items: center;
  gap: 12px;
}

.drawer-icon {
  font-size: 28px;
  color: var(--el-color-primary);
}

.drawer-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.drawer-header-actions {
  display: flex;
  gap: 8px;
}

/* 预览模式样式 */
.skill-preview {
  padding: 0 4px;
}

.preview-section {
  margin-bottom: 24px;
}

.section-title {
  margin: 0 0 12px 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.section-content {
  font-size: 14px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

.description-content {
  padding: 12px;
  background-color: var(--el-fill-color-light);
  border-radius: 8px;
  white-space: pre-wrap;
}

.markdown-preview {
  padding: 16px;
  background-color: var(--el-fill-color-light);
  border-radius: 8px;
  overflow-y: auto;
  max-height: 60vh;
}

.markdown-preview :deep(h1),
.markdown-preview :deep(h2),
.markdown-preview :deep(h3),
.markdown-preview :deep(h4),
.markdown-preview :deep(h5),
.markdown-preview :deep(h6) {
  margin: 16px 0 8px 0;
  font-weight: 600;
}

.markdown-preview :deep(p) {
  margin: 8px 0;
}

.markdown-preview :deep(code) {
  background-color: var(--el-bg-color);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: 0.9em;
}

.markdown-preview :deep(pre) {
  background-color: var(--el-bg-color);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 12px 0;
}

.markdown-preview :deep(pre code) {
  background: none;
  padding: 0;
}

.markdown-preview :deep(ul),
.markdown-preview :deep(ol) {
  padding-left: 24px;
  margin: 8px 0;
}

.markdown-preview :deep(blockquote) {
  border-left: 4px solid var(--el-color-primary);
  padding-left: 16px;
  margin: 12px 0;
  color: var(--el-text-color-secondary);
}

/* 编辑模式样式 */
.skill-edit {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.edit-section {
  margin-bottom: 20px;
}

.edit-prompt-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.edit-prompt-section :deep(.markdown-editor) {
  flex: 1;
  min-height: 400px;
}

.form-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
