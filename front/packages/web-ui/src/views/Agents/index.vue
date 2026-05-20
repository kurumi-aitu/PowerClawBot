<template>
  <div class="agents-container">
    <!-- Header -->
    <div class="agents-header">
      <h2 class="agents-title">
        <el-icon><Avatar /></el-icon>
        {{ t('agents.title') }}
      </h2>
      <div class="header-actions">
        <el-button type="primary" @click="createNewAgent">
          <el-icon><Plus /></el-icon>
          {{ t('agents.create') }}
        </el-button>
        <el-input
          v-model="searchQuery"
          :placeholder="t('agents.searchPlaceholder')"
          clearable
          class="search-input"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
      </div>
    </div>

    <!-- Agents Grid -->
    <div class="agents-content">
      <div v-if="loading" class="loading-state">
        <el-skeleton :count="6" animated />
      </div>

      <template v-else-if="paginatedAgents.length > 0">
        <div class="agents-grid">
          <div
            v-for="agent in paginatedAgents"
            :key="agent.name"
            :class="['agent-card', { 'is-disabled': agent.isEnabled === false }]"
          >
            <div class="card-header">
              <div class="agent-info">
                <div class="agent-avatar">
                  {{ agent.name.slice(0, 2) }}
                </div>
                <div class="agent-meta">
                  <h4 :class="['agent-name', { 'line-through': agent.isEnabled === false }]">
                    {{ agent.name }}
                  </h4>
                </div>
              </div>
              <el-switch
                :model-value="agent.isEnabled !== false"
                @change="(value: boolean) => toggleAgentEnabled(agent.name, value)"
                @click.stop
              />
            </div>

            <p class="agent-desc">{{ agent.describe }}</p>

            <!-- Agent Stats -->
            <div class="agent-stats">
              <el-tag v-if="agent.skills && agent.skills.length > 0" size="small" type="primary">
                {{ agent.skills.length }} {{ agent.skills.length === 1 ? 'Skill' : 'Skills' }}
              </el-tag>
              <el-tag v-if="agent.tools && agent.tools.length > 0" size="small" type="success">
                {{ agent.tools.length }} {{ agent.tools.length === 1 ? 'Tool' : 'Tools' }}
              </el-tag>
              <el-tag v-if="agent.models && agent.models.length > 0" size="small" type="warning">
                {{ agent.models.length }} {{ agent.models.length === 1 ? 'Model' : 'Models' }}
              </el-tag>
            </div>

            <!-- Actions -->
            <div class="card-actions">
              <el-button size="small" @click="openEditPanel(agent)">
                <el-icon><Edit /></el-icon>
                {{ t('common.edit') }}
              </el-button>
              <el-button size="small" type="danger" @click="deleteAgent(agent)">
                <el-icon><Delete /></el-icon>
                {{ t('common.delete') }}
              </el-button>
            </div>
          </div>
        </div>

        <!-- Pagination -->
        <div v-if="totalPages > 1" class="pagination-area">
          <el-pagination
            v-model:current-page="currentPage"
            :page-size="pageSize"
            :total="filteredAgents.length"
            layout="prev, pager, next, total"
            background
          />
        </div>
      </template>

      <div v-else class="empty-state">
        <el-empty :description="t('agents.noData')" />
      </div>
    </div>

    <!-- Slide-out Edit Panel -->
    <el-drawer
      v-model="editPanelOpen"
      :title="editingAgent?.name"
      :size="drawerSize"
      :before-close="closeEditPanel"
      direction="rtl"
    >
      <template #header>
        <div class="drawer-header">
          <div class="drawer-header-info">
            <div class="agent-avatar">
              {{ editingAgent?.name.slice(0, 2) }}
            </div>
            <div>
              <h3 class="drawer-title">{{ editingAgent?.name }}</h3>
              <p class="drawer-desc">{{ editingAgent?.describe }}</p>
            </div>
          </div>
          <div class="drawer-header-actions">
            <el-button type="primary" @click="saveAgent" :loading="saving">
              <el-icon><Check /></el-icon>
              {{ t('common.save') }}
            </el-button>
          </div>
        </div>
      </template>

      <template v-if="editingAgent">
        <el-tabs v-model="activeTab" class="edit-tabs">
          <!-- Tab 1: Role Configuration -->
          <el-tab-pane :label="t('agents.role_config')" name="role">
            <div class="tab-content">
              <MarkdownEditor
                v-model="editForm.systemPrompt"
                :placeholder="t('agents.role_placeholder')"
              />
            </div>
          </el-tab-pane>

          <!-- Tab 2: Skills Configuration -->
          <el-tab-pane :label="t('agents.skills_config')" name="skills">
            <div class="tab-content">
              <div class="tab-control-section">
                <el-alert type="info" :closable="false" show-icon>
                  <div class="control-row">
                    <div class="control-info">
                      <span class="control-label">{{ t('agents.allow_all_skills') }}</span>
                      <span class="control-desc">{{ t('agents.allow_all_skills_desc') }}</span>
                    </div>
                    <el-switch v-model="editForm.allowAllSkills" />
                  </div>
                </el-alert>
              </div>

              <!-- 技能搜索 -->
              <el-input
                v-model="skillsSearch"
                :placeholder="t('common.search')"
                clearable
                class="tab-search"
              >
                <template #prefix>
                  <el-icon><Search /></el-icon>
                </template>
              </el-input>

              <el-skeleton :loading="loadingResources" animated :count="6">
                <template #default>
                  <div class="config-grid">
                    <ConfigCard
                      v-for="skill in paginatedSkills"
                      :key="skill.name"
                      :title="skill.name"
                      :description="skill.describe"
                      :icon="MagicStick"
                      v-model="skillsMap[skill.name]"
                      :disabled="editForm.allowAllSkills"
                      @update:model-value="toggleSkill(skill.name, $event)"
                    />
                  </div>
                  <div v-if="paginatedSkills.length === 0" class="empty-tab">
                    {{ t('common.no_data') }}
                  </div>
                  <!-- 分页 -->
                  <div v-if="skillsTotalPages > 1" class="tab-pagination">
                    <el-pagination
                      v-model:current-page="skillsPage"
                      :page-size="editPanelPageSize"
                      :total="filteredSkills.length"
                      layout="prev, pager, next"
                      size="small"
                    />
                  </div>
                </template>
              </el-skeleton>
            </div>
          </el-tab-pane>

          <!-- Tab 3: Tools Configuration -->
          <el-tab-pane :label="t('agents.tools_config')" name="tools">
            <div class="tab-content">
              <div class="tab-control-section">
                <el-alert type="info" :closable="false" show-icon>
                  <div class="control-row">
                    <div class="control-info">
                      <span class="control-label">{{ t('agents.allow_all_tools') }}</span>
                      <span class="control-desc">{{ t('agents.allow_all_tools_desc') }}</span>
                    </div>
                    <el-switch v-model="editForm.allowAllTools" />
                  </div>
                </el-alert>
              </div>

              <!-- 工具搜索 -->
              <el-input
                v-model="toolsSearch"
                :placeholder="t('common.search')"
                clearable
                class="tab-search"
              >
                <template #prefix>
                  <el-icon><Search /></el-icon>
                </template>
              </el-input>

              <el-skeleton :loading="loadingResources" animated :count="6">
                <template #default>
                  <div class="config-grid">
                    <ConfigCard
                      v-for="tool in paginatedTools"
                      :key="tool.name"
                      :title="tool.name"
                      :description="tool.describe"
                      :icon="Tools"
                      v-model="toolsMap[tool.name]"
                      :disabled="editForm.allowAllTools"
                      @update:model-value="toggleTool(tool.name, $event)"
                    />
                  </div>
                  <div v-if="paginatedTools.length === 0" class="empty-tab">
                    {{ t('common.no_data') }}
                  </div>
                  <!-- 分页 -->
                  <div v-if="toolsTotalPages > 1" class="tab-pagination">
                    <el-pagination
                      v-model:current-page="toolsPage"
                      :page-size="editPanelPageSize"
                      :total="filteredTools.length"
                      layout="prev, pager, next"
                      size="small"
                    />
                  </div>
                </template>
              </el-skeleton>
            </div>
          </el-tab-pane>

          <!-- Tab 4: Models Configuration -->
          <el-tab-pane :label="t('agents.models_config')" name="models">
            <div class="tab-content">
              <el-skeleton :loading="loadingResources" animated :count="4">
                <template #default>
                  <div class="config-grid">
                    <ConfigCard
                      v-for="model in paginatedModels"
                      :key="model.id"
                      :title="model.id"
                      :description="`${t('models.temperature')}: ${model.temperature}`"
                      :icon="Connection"
                      v-model="modelsMap[model.id]"
                      @update:model-value="toggleModel(model.id, $event)"
                    />
                  </div>
                  <div v-if="paginatedModels.length === 0" class="empty-tab">
                    {{ t('common.no_data') }}
                  </div>
                  <!-- 分页 -->
                  <div v-if="modelsTotalPages > 1" class="tab-pagination">
                    <el-pagination
                      v-model:current-page="modelsPage"
                      :page-size="editPanelPageSize"
                      :total="configuredModels.length"
                      layout="prev, pager, next"
                      size="small"
                    />
                  </div>
                </template>
              </el-skeleton>
            </div>
          </el-tab-pane>

          <!-- Tab 5: Sub-Agents Configuration -->
          <el-tab-pane :label="t('agents.sub_agents_config')" name="subAgents">
            <div class="tab-content">
              <div class="tab-control-section">
                <el-alert type="info" :closable="false" show-icon>
                  <div class="control-row">
                    <div class="control-info">
                      <span class="control-label">{{ t('agents.allow_all_agents') }}</span>
                      <span class="control-desc">{{ t('agents.allow_all_agents_desc') }}</span>
                    </div>
                    <el-switch v-model="editForm.allowAllAgents" />
                  </div>
                </el-alert>
              </div>
              <div class="config-grid">
                <ConfigCard
                  v-for="agent in paginatedSubAgents"
                  :key="agent.name"
                  :title="agent.name"
                  :description="agent.describe"
                  :icon="Connection"
                  v-model="subAgentsMap[agent.name]"
                  :disabled="editForm.allowAllAgents"
                  @update:model-value="toggleSubAgent(agent.name, $event)"
                />
              </div>
              <div v-if="paginatedSubAgents.length === 0" class="empty-tab">
                {{ t('agents.no_sub_agents') }}
              </div>
              <!-- 分页 -->
              <div v-if="subAgentsTotalPages > 1" class="tab-pagination">
                <el-pagination
                  v-model:current-page="subAgentsPage"
                  :page-size="editPanelPageSize"
                  :total="availableSubAgents.length"
                  layout="prev, pager, next"
                  size="small"
                />
              </div>
            </div>
          </el-tab-pane>

          <!-- Tab 6: Knowledge Configuration -->
          <el-tab-pane :label="t('agents.knowledge_config')" name="knowledge">
            <div class="tab-content">
              <!-- 搜索框 -->
              <el-input
                v-model="knowledgeSearch"
                placeholder="搜索知识库（名称、标签、描述）"
                clearable
                class="tab-search"
              >
                <template #prefix>
                  <el-icon><Search /></el-icon>
                </template>
              </el-input>

              <el-skeleton :loading="loadingResources" animated :count="6">
                <template #default>
                  <!-- 知识库列表 -->
                  <div v-if="paginatedKnowledge.length > 0" class="config-grid">
                    <ConfigCard
                      v-for="knowledge in paginatedKnowledge"
                      :key="knowledge.id"
                      :title="knowledge.name"
                      :description="knowledge.description"
                      :icon="Reading"
                      v-model="knowledgeMap[knowledge.id!]"
                      @update:model-value="toggleKnowledge(knowledge.id!, $event)"
                    >
                      <!-- 标签插槽 -->
                      <template #tags v-if="knowledge.tags && knowledge.tags.length > 0">
                        <el-tag
                          v-for="tag in knowledge.tags"
                          :key="tag"
                          size="small"
                          effect="dark"
                          class="knowledge-tag"
                        >
                          {{ tag }}
                        </el-tag>
                      </template>
                    </ConfigCard>
                  </div>
                  <div v-else class="empty-tab">
                    没有找到知识库
                  </div>

                  <!-- 分页 -->
                  <div v-if="knowledgeTotalPages > 1" class="tab-pagination">
                    <el-pagination
                      v-model:current-page="knowledgePage"
                      :page-size="knowledgePageSize"
                      :total="filteredKnowledge.length"
                      layout="prev, pager, next, total"
                      size="small"
                    />
                  </div>
                </template>
              </el-skeleton>
            </div>
          </el-tab-pane>

          <!-- Tab 7: Overview -->
          <el-tab-pane :label="t('agents.overview')" name="overview">
            <div class="tab-content overview-content">
              <el-descriptions :column="1" border>
                <el-descriptions-item :label="t('agents.name')">
                  {{ editingAgent.name }}
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.describe')">
                  {{ editingAgent.describe }}
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.role_config')">
                  <div class="overview-preview">
                    {{ editingAgent.systemPrompt || t('agents.no_role') }}
                  </div>
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.skills_config')">
                  <div class="overview-tags">
                    <el-tag
                      v-for="skill in editForm.skills"
                      :key="skill"
                      size="small"
                    >
                      {{ skill }}
                    </el-tag>
                    <span v-if="!editForm.skills || editForm.skills.length === 0" class="empty-text">
                      {{ t('agents.no_skills') }}
                    </span>
                  </div>
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.tools_config')">
                  <div class="overview-tags">
                    <el-tag
                      v-for="tool in editForm.tools"
                      :key="tool"
                      size="small"
                      type="success"
                    >
                      {{ tool }}
                    </el-tag>
                    <span v-if="!editForm.tools || editForm.tools.length === 0" class="empty-text">
                      {{ t('agents.no_tools') }}
                    </span>
                  </div>
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.models_config')">
                  <div class="overview-tags">
                    <el-tag
                      v-for="model in editForm.models"
                      :key="model"
                      size="small"
                      type="warning"
                    >
                      {{ model }}
                    </el-tag>
                    <span v-if="!editForm.models || editForm.models.length === 0" class="empty-text">
                      {{ t('agents.no_models') }}
                    </span>
                  </div>
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.sub_agents_config')">
                  <div class="overview-tags">
                    <el-tag
                      v-for="subAgent in editForm.subAgents"
                      :key="subAgent"
                      size="small"
                      type="info"
                    >
                      {{ subAgent }}
                    </el-tag>
                    <span v-if="!editForm.subAgents || editForm.subAgents.length === 0" class="empty-text">
                      {{ t('agents.no_sub_agents') }}
                    </span>
                  </div>
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.knowledge_config')">
                  <div class="overview-tags">
                    <el-tag
                      v-for="knowledgeId in editForm.knowledgeIds"
                      :key="knowledgeId"
                      size="small"
                      type="warning"
                    >
                      {{ availableKnowledge.find(k => k.id === knowledgeId)?.name || knowledgeId }}
                    </el-tag>
                    <span v-if="!editForm.knowledgeIds || editForm.knowledgeIds.length === 0" class="empty-text">
                      {{ t('agents.no_knowledge') }}
                    </span>
                  </div>
                </el-descriptions-item>
              </el-descriptions>
            </div>
          </el-tab-pane>
        </el-tabs>
      </template>
    </el-drawer>

    <!-- Create Agent Dialog -->
    <el-dialog
      v-model="createDialogVisible"
      :title="t('agents.create')"
      width="500px"
      :close-on-click-modal="false"
    >
      <el-form :model="createForm" label-width="100px">
        <el-form-item :label="t('agents.name')">
          <el-input
            v-model="createForm.name"
            :placeholder="t('agents.name_placeholder')"
          />
          <p class="form-hint">智能体的唯一标识符</p>
        </el-form-item>
        <el-form-item :label="t('agents.describe')">
          <el-input
            v-model="createForm.describe"
            type="textarea"
            :rows="3"
            :placeholder="t('agents.describe_placeholder')"
          />
          <p class="form-hint">描述这个智能体的功能</p>
        </el-form-item>
      </el-form>

      <div class="create-note">
        <el-alert type="info" :closable="false" show-icon>
          创建智能体后，你可以在编辑面板中配置其系统提示词、技能、工具等设置。
        </el-alert>
      </div>

      <template #footer>
        <el-button @click="createDialogVisible = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button
          type="primary"
          @click="createAgent"
          :loading="creating"
          :disabled="!createForm.name.trim() || !createForm.describe.trim()"
        >
          {{ t('common.create') }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, watch, reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Plus, Edit, Delete, Check, MagicStick, Tools as ToolsIcon, Connection, Reading, Search, Avatar
} from '@element-plus/icons-vue';
import { agentsApi } from '../../api/index.js';
import { skillsApi } from '../../api/index.js';
import { toolsApi } from '../../api/index.js';
import { configApi } from '../../api/index.js';
import { knowledgeApi } from '../../api/index.js';
import type { IAgent, ISkill, ITools, UseModelContext, IKnowledgeMate } from '@xyxandwxx/api-gateway';
import ConfigCard from '../../components/ConfigCard.vue';
import MarkdownEditor from '../../components/MarkdownEditor.vue';

const Tools = ToolsIcon;

const { t } = useI18n();

// ===== 列表状态 =====
const agents = ref<IAgent[]>([]);
const loading = ref(true);
const searchQuery = ref('');
const currentPage = ref(1);
const pageSize = 12;

// ===== 编辑面板状态 =====
const editPanelOpen = ref(false);
const editingAgent = ref<IAgent | null>(null);
const activeTab = ref('role');
const saving = ref(false);

// ===== 创建智能体状态 =====
const createDialogVisible = ref(false);
const creating = ref(false);
const createForm = ref({
  name: '',
  describe: ''
});

// ===== 编辑表单 =====
const editForm = reactive({
  systemPrompt: '',
  skills: [] as string[],
  tools: [] as string[],
  models: [] as string[],
  subAgents: [] as string[],
  knowledgeIds: [] as string[],
  allowAllAgents: false,
  allowAllTools: true,
  allowAllSkills: true
});

// ===== 可用资源 =====
const availableSkills = ref<ISkill[]>([]);
const availableTools = ref<ITools[]>([]);
const configuredModels = ref<UseModelContext[]>([]);
const availableKnowledge = ref<IKnowledgeMate[]>([]);
const loadingResources = ref(false);

// 搜索
const skillsSearch = ref('');
const toolsSearch = ref('');
const knowledgeSearch = ref('');

// 分页
const skillsPage = ref(1);
const toolsPage = ref(1);
const modelsPage = ref(1);
const subAgentsPage = ref(1);
const knowledgePage = ref(1);
const editPanelPageSize = 6;
const knowledgePageSize = 12;

// 桌面端抽屉宽度
const drawerSize = computed(() => {
  return 'min(75vw, 1250px)';
});

onMounted(async () => {
  await loadAgents();
});

// ===== 列表计算 =====
const filteredAgents = computed(() => {
  if (!searchQuery.value.trim()) return agents.value;
  const query = searchQuery.value.toLowerCase();
  return agents.value.filter(
    agent =>
      agent.name.toLowerCase().includes(query) ||
      (agent.describe && agent.describe.toLowerCase().includes(query))
  );
});

const paginatedAgents = computed(() => {
  const start = (currentPage.value - 1) * pageSize;
  return filteredAgents.value.slice(start, start + pageSize);
});

const totalPages = computed(() => Math.ceil(filteredAgents.value.length / pageSize));

// ===== 资源加载 =====
const loadAgents = async () => {
  try {
    loading.value = true;
    const res = await agentsApi.getAll();
    if (res.success && res.data) {
      agents.value = res.data;
    }
  } catch (error) {
    console.error('Failed to load agents:', error);
    ElMessage.error(t('common.error'));
  } finally {
    loading.value = false;
  }
};

const loadAllResources = async () => {
  if (loadingResources.value) return;
  loadingResources.value = true;

  try {
    const [skillsRes, toolsRes, configRes, knowledgeRes] = await Promise.all([
      skillsApi.getAll(),
      toolsApi.getAll(),
      configApi.get(),
      knowledgeApi.getAll()
    ]);

    if (skillsRes.success && skillsRes.data) {
      availableSkills.value = skillsRes.data;
    }
    if (toolsRes.success && toolsRes.data) {
      availableTools.value = toolsRes.data;
    }
    if (configRes.success && configRes.data?.useModelContext) {
      configuredModels.value = configRes.data.useModelContext;
    }
    if (knowledgeRes.success && knowledgeRes.data) {
      availableKnowledge.value = knowledgeRes.data;
    }
  } catch (error) {
    console.error('Failed to load resources:', error);
  } finally {
    loadingResources.value = false;
  }
};

// ===== 编辑面板操作 =====
const openEditPanel = async (agent: IAgent) => {
  editingAgent.value = agent;
  editForm.systemPrompt = agent.systemPrompt || '';
  editForm.skills = [...(agent.skills || [])];
  editForm.tools = [...(agent.tools || [])];
  editForm.models = [...(agent.models || [])];
  editForm.subAgents = [...(agent.subAgents || [])];
  editForm.knowledgeIds = [...(agent.knowledgeIds || [])];
  editForm.allowAllAgents = agent.allowAllAgents ?? false;
  editForm.allowAllTools = agent.allowAllTools ?? true;
  editForm.allowAllSkills = agent.allowAllSkills ?? true;

  // 重置搜索和分页
  skillsSearch.value = '';
  toolsSearch.value = '';
  knowledgeSearch.value = '';
  skillsPage.value = 1;
  toolsPage.value = 1;
  modelsPage.value = 1;
  subAgentsPage.value = 1;
  knowledgePage.value = 1;

  activeTab.value = 'role';
  await loadAllResources();
  updateMaps();
  editPanelOpen.value = true;
};

const closeEditPanel = () => {
  editPanelOpen.value = false;
  setTimeout(() => {
    editingAgent.value = null;
  }, 300);
};

const updateMaps = () => {
  // Skills map
  availableSkills.value.forEach(skill => {
    skillsMap[skill.name] = editForm.skills.includes(skill.name);
  });
  // Tools map
  availableTools.value.forEach(tool => {
    toolsMap[tool.name] = editForm.tools.includes(tool.name);
  });
  // Models map
  configuredModels.value.forEach(model => {
    modelsMap[model.id] = editForm.models.includes(model.id);
  });
  // Sub-agents map
  availableSubAgents.value.forEach(agent => {
    subAgentsMap[agent.name] = editForm.subAgents.includes(agent.name);
  });
  // Knowledge map
  availableKnowledge.value.forEach(knowledge => {
    knowledgeMap[knowledge.id!] = editForm.knowledgeIds.includes(knowledge.id!);
  });
};

// ===== 表单操作 =====
const skillsMap = reactive<Record<string, boolean>>({});
const toolsMap = reactive<Record<string, boolean>>({});
const modelsMap = reactive<Record<string, boolean>>({});
const subAgentsMap = reactive<Record<string, boolean>>({});
const knowledgeMap = reactive<Record<string, boolean>>({});

const toggleSkill = (skillName: string, enabled: boolean) => {
  if (enabled && !editForm.skills.includes(skillName)) {
    editForm.skills.push(skillName);
  } else if (!enabled) {
    const index = editForm.skills.indexOf(skillName);
    if (index > -1) editForm.skills.splice(index, 1);
  }
};

const toggleTool = (toolName: string, enabled: boolean) => {
  if (enabled && !editForm.tools.includes(toolName)) {
    editForm.tools.push(toolName);
  } else if (!enabled) {
    const index = editForm.tools.indexOf(toolName);
    if (index > -1) editForm.tools.splice(index, 1);
  }
};

const toggleModel = (modelId: string, enabled: boolean) => {
  if (enabled && !editForm.models.includes(modelId)) {
    editForm.models.push(modelId);
  } else if (!enabled) {
    const index = editForm.models.indexOf(modelId);
    if (index > -1) editForm.models.splice(index, 1);
  }
};

const toggleSubAgent = (agentName: string, enabled: boolean) => {
  if (enabled && !editForm.subAgents.includes(agentName)) {
    editForm.subAgents.push(agentName);
  } else if (!enabled) {
    const index = editForm.subAgents.indexOf(agentName);
    if (index > -1) editForm.subAgents.splice(index, 1);
  }
};

const toggleKnowledge = (knowledgeId: string, enabled: boolean) => {
  if (enabled && !editForm.knowledgeIds.includes(knowledgeId)) {
    editForm.knowledgeIds.push(knowledgeId);
  } else if (!enabled) {
    const index = editForm.knowledgeIds.indexOf(knowledgeId);
    if (index > -1) editForm.knowledgeIds.splice(index, 1);
  }
};

// ===== 计算可选项 =====
const availableSubAgents = computed(() => {
  if (!editingAgent.value) return [];
  return agents.value.filter(a => a.name !== editingAgent.value?.name);
});

// ===== 过滤和分页 =====
const filteredSkills = computed(() => {
  let result = availableSkills.value;
  if (skillsSearch.value.trim()) {
    const query = skillsSearch.value.toLowerCase();
    result = availableSkills.value.filter(s => {
      if (s.name.toLowerCase().includes(query)) return true;
      if (s.describe?.toLowerCase().includes(query)) return true;
      return false;
    });
  }
  return [...result].sort((a, b) => {
    const aSelected = editForm.skills.includes(a.name) ? 1 : 0;
    const bSelected = editForm.skills.includes(b.name) ? 1 : 0;
    return bSelected - aSelected;
  });
});

const filteredTools = computed(() => {
  let result = availableTools.value;
  if (toolsSearch.value.trim()) {
    const query = toolsSearch.value.toLowerCase();
    result = availableTools.value.filter(tool => {
      if (tool.name.toLowerCase().includes(query)) return true;
      if (tool.describe?.toLowerCase().includes(query)) return true;
      return false;
    });
  }
  return [...result].sort((a, b) => {
    const aSelected = editForm.tools.includes(a.name) ? 1 : 0;
    const bSelected = editForm.tools.includes(b.name) ? 1 : 0;
    return bSelected - aSelected;
  });
});

const filteredKnowledge = computed(() => {
  if (!knowledgeSearch.value.trim()) return availableKnowledge.value;
  const query = knowledgeSearch.value.toLowerCase();
  return availableKnowledge.value.filter(k => {
    if (k.name.toLowerCase().includes(query)) return true;
    if (k.description?.toLowerCase().includes(query)) return true;
    if (k.tags?.some(tag => tag.toLowerCase().includes(query))) return true;
    return false;
  });
});

const paginatedSkills = computed(() => {
  const start = (skillsPage.value - 1) * editPanelPageSize;
  return filteredSkills.value.slice(start, start + editPanelPageSize);
});

const paginatedTools = computed(() => {
  const start = (toolsPage.value - 1) * editPanelPageSize;
  return filteredTools.value.slice(start, start + editPanelPageSize);
});

const paginatedModels = computed(() => {
  const start = (modelsPage.value - 1) * editPanelPageSize;
  return configuredModels.value.slice(start, start + editPanelPageSize);
});

const paginatedSubAgents = computed(() => {
  const start = (subAgentsPage.value - 1) * editPanelPageSize;
  return availableSubAgents.value.slice(start, start + editPanelPageSize);
});

const paginatedKnowledge = computed(() => {
  const start = (knowledgePage.value - 1) * knowledgePageSize;
  return filteredKnowledge.value.slice(start, start + knowledgePageSize);
});

const skillsTotalPages = computed(() => Math.ceil(filteredSkills.value.length / editPanelPageSize));
const toolsTotalPages = computed(() => Math.ceil(filteredTools.value.length / editPanelPageSize));
const modelsTotalPages = computed(() => Math.ceil(configuredModels.value.length / editPanelPageSize));
const subAgentsTotalPages = computed(() => Math.ceil(availableSubAgents.value.length / editPanelPageSize));
const knowledgeTotalPages = computed(() => Math.ceil(filteredKnowledge.value.length / knowledgePageSize));

// ===== 保存操作 =====
const saveAgent = async () => {
  if (!editingAgent.value) return;

  saving.value = true;
  try {
    const updateData = {
      systemPrompt: editForm.systemPrompt,
      skills: editForm.skills,
      tools: editForm.tools,
      models: editForm.models,
      subAgents: editForm.subAgents,
      knowledgeIds: editForm.knowledgeIds,
      allowAllAgents: editForm.allowAllAgents,
      allowAllTools: editForm.allowAllTools,
      allowAllSkills: editForm.allowAllSkills
    };

    const res = await agentsApi.update(editingAgent.value.name, updateData);
    if (res.success) {
      ElMessage.success(t('common.save_success'));
      await loadAgents();
    } else {
      ElMessage.error(t('common.save_failed'));
    }
  } catch (error) {
    console.error('Failed to save agent:', error);
    ElMessage.error(t('common.error'));
  } finally {
    saving.value = false;
  }
};

// ===== 创建智能体 =====
const createNewAgent = () => {
  createForm.value = { name: '', describe: '' };
  createDialogVisible.value = true;
};

const createAgent = async () => {
  if (!createForm.value.name.trim()) {
    ElMessage.warning(t('agents.name_required'));
    return;
  }
  if (!createForm.value.describe.trim()) {
    ElMessage.warning('请输入智能体描述');
    return;
  }

  creating.value = true;
  try {
    const newAgent: IAgent = {
      name: createForm.value.name.trim(),
      describe: createForm.value.describe.trim(),
      systemPrompt: `You are ${createForm.value.name.trim()}, ${createForm.value.describe.trim()}`,
      tools: [],
      skills: [],
      models: [],
      subAgents: [],
      knowledgeIds: [],
      allowAllAgents: false,
      allowAllTools: true,
      allowAllSkills: true,
      isEnabled: true
    };

    const res = await agentsApi.create(newAgent);
    if (res.success) {
      ElMessage.success(t('common.create_success'));
      createDialogVisible.value = false;
      await loadAgents();
      // 自动打开编辑面板
      if (res.data) {
        openEditPanel(res.data);
      }
    }
  } catch (error) {
    console.error('Failed to create agent:', error);
    ElMessage.error(t('common.error'));
  } finally {
    creating.value = false;
  }
};

// ===== 删除智能体 =====
const deleteAgent = async (agent: IAgent) => {
  try {
    await ElMessageBox.confirm(
      t('agents.delete_confirm', { name: agent.name }),
      t('common.warning'),
      {
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
        type: 'warning'
      }
    );

    const res = await agentsApi.delete(agent.name);
    if (res.success) {
      ElMessage.success(t('common.delete_success'));
      if (editingAgent.value?.name === agent.name) {
        closeEditPanel();
      }
      await loadAgents();
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('Failed to delete agent:', error);
      ElMessage.error(t('common.error'));
    }
  }
};

// ===== 启用/禁用 =====
const toggleAgentEnabled = async (name: string, enabled: boolean) => {
  try {
    const res = await agentsApi.disable(name, !enabled);
    if (res.success) {
      ElMessage.success(enabled ? '已启用' : '已禁用');
      await loadAgents();
    }
  } catch (error) {
    console.error('Failed to toggle agent:', error);
    ElMessage.error(t('common.error'));
  }
};

// 监听资源加载完成后更新映射
watch([availableSkills, availableTools, configuredModels, availableKnowledge, availableSubAgents], () => {
  if (editingAgent.value) {
    updateMaps();
  }
});
</script>

<style scoped>
.agents-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background-color: var(--el-bg-color-page);
}

/* Header */
.agents-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 24px 32px;
  background-color: var(--el-bg-color);
  border-bottom: 1px solid var(--el-border-color);
}

.agents-title {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 16px;
}

.search-input {
  width: 320px;
}

/* Content */
.agents-content {
  flex: 1;
  overflow-y: auto;
  padding: 32px;
}

.loading-state {
  padding: 32px;
}

/* Grid */
.agents-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: 20px;
  margin-bottom: 32px;
}

/* Agent Card */
.agent-card {
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  padding: 20px;
  transition: all 0.3s ease;
}

.agent-card:hover {
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
}

.agent-card.is-disabled {
  opacity: 0.5;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
}

.agent-info {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-width: 0;
}

.agent-avatar {
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  background: linear-gradient(135deg, var(--el-color-primary-light-3), var(--el-color-primary));
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 700;
  color: white;
}

.agent-meta {
  flex: 1;
  min-width: 0;
}

.agent-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.agent-desc {
  margin: 0 0 16px 0;
  font-size: 14px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.agent-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}

/* Pagination */
.pagination-area {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}

.empty-state {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 400px;
}

/* Drawer */
.drawer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
}

.drawer-header-info {
  display: flex;
  align-items: center;
  gap: 16px;
}

.drawer-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.drawer-desc {
  margin: 4px 0 0 0;
  font-size: 14px;
  color: var(--el-text-color-secondary);
}

.drawer-header-actions {
  display: flex;
  gap: 12px;
}

/* Edit Tabs */
.edit-tabs {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.edit-tabs :deep(.el-tabs__content) {
  flex: 1;
  overflow: hidden;
}

.edit-tabs :deep(.el-tab-pane) {
  height: 100%;
  overflow-y: auto;
}

.tab-content {
  padding: 24px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.tab-search {
  margin-bottom: 20px;
}

.config-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
  margin-bottom: 20px;
}

.tab-control-section {
  margin-bottom: 24px;
}

.control-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.control-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.control-label {
  font-weight: 600;
  font-size: 14px;
  color: var(--el-text-color-primary);
}

.control-desc {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}

.empty-tab {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 200px;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.tab-pagination {
  display: flex;
  justify-content: center;
  padding: 16px 0;
}

/* Overview */
.overview-content {
  max-width: 100%;
}

.overview-preview {
  max-height: 200px;
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 13px;
  line-height: 1.6;
}

.overview-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.empty-text {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

/* Knowledge tags */
.knowledge-tag {
  margin-right: 6px;
  margin-bottom: 6px;
  font-weight: 600;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  border: 1px solid rgba(64, 158, 255, 0.3);
}

/* Form hint */
.form-hint {
  margin: 4px 0 0 0;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.create-note {
  margin-top: 16px;
}
</style>
