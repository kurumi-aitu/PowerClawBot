<template>
  <div class="agents-container">
    <!-- Left Sidebar: Agent List -->
    <div class="agents-sidebar">
      <div class="sidebar-header">
        <h3>{{ t('agents.list') }}</h3>
        <div class="header-actions">
          <el-button
            type="primary"
            size="small"
            circle
            @click="createNewAgent"
            :title="t('agents.create')"
          >
            <el-icon><Plus /></el-icon>
          </el-button>
          <el-button
            size="small"
            circle
            @click="createGroup"
            :title="t('agents.create_group')"
          >
            <el-icon><FolderAdd /></el-icon>
          </el-button>
        </div>
      </div>

      <el-scrollbar class="agents-list">
        <!-- 组列表 -->
        <div
          v-for="group in groups"
          :key="group.name"
          class="agent-group"
          :class="{ 'drag-over': dragOverGroup === group.name }"
          @dragover.prevent="handleDragOver(group.name)"
          @dragleave="handleDragLeave"
          @drop.prevent="handleDrop(group.name)"
        >
          <div class="group-header" @click="toggleGroup(group.name)">
            <div class="group-info">
              <el-icon class="expand-icon" :class="{ 'is-expanded': expandedGroups.has(group.name) }">
                <ArrowRight />
              </el-icon>
              <span class="group-name">{{ group.name }}</span>
              <el-tag size="small" type="info">{{ group.members.length }}</el-tag>
            </div>
            <div class="group-actions" @click.stop>
              <el-dropdown trigger="click">
                <el-button size="small" circle>
                  <el-icon><More /></el-icon>
                </el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item @click="editGroupName(group.name)">
                      <el-icon><Edit /></el-icon>
                      {{ t('common.edit') }}
                    </el-dropdown-item>
                    <el-dropdown-item @click="showAddMemberDialog(group.name)">
                      <el-icon><Plus /></el-icon>
                      {{ t('agents.add_member') }}
                    </el-dropdown-item>
                    <el-dropdown-item divided @click="deleteGroup(group.name)">
                      <el-icon><Delete /></el-icon>
                      <span style="color: var(--el-color-danger)">{{ t('common.delete') }}</span>
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </div>

          <!-- 组成员列表 -->
          <div v-show="expandedGroups.has(group.name)" class="group-members">
            <div
              v-for="agent in getGroupAgents(group)"
              :key="agent.name"
              :class="['agent-item', 'group-member-item', { 'is-active': selectedAgent?.name === agent.name, 'is-disabled': agent.isEnabled === false }]"
              @click="selectAgent(agent)"
            >
              <AgentIcon :emoji="agent.icon || '🤖'" size="small" />
              <div class="agent-item-info">
                <span class="agent-item-name">{{ agent.name }}</span>
                <el-tag v-if="agent.name === 'main'" size="small" type="success">
                  DEFAULT
                </el-tag>
              </div>
              <div class="member-actions">
                <el-switch
                  v-if="agent.name !== 'main'"
                  :model-value="agent.isEnabled !== false"
                  size="small"
                  @click.stop
                  @change="(value: boolean) => toggleAgentEnabled(agent.name, value)"
                />
                <el-button
                  size="small"
                  type="danger"
                  link
                  @click.stop="removeAgentFromGroup(group.name, agent.name)"
                  :title="t('agents.remove_from_group')"
                >
                  <el-icon><Close /></el-icon>
                </el-button>
              </div>
            </div>
            <div v-if="getGroupAgents(group).length === 0" class="empty-group-hint">
              {{ t('agents.empty_group') }}
            </div>
          </div>
        </div>

        <!-- 未分组的智能体 -->
        <div v-if="getUngroupedAgents.length > 0" class="ungrouped-section">
          <div class="section-divider">
            <span>{{ t('agents.ungrouped') }}</span>
          </div>
          <div
            v-for="agent in getUngroupedAgents"
            :key="agent.name"
            :class="['agent-item', { 'is-active': selectedAgent?.name === agent.name, 'is-disabled': agent.isEnabled === false }]"
            draggable="true"
            @dragstart="handleDragStart(agent)"
            @dragend="handleDragEnd"
            @click="selectAgent(agent)"
          >
            <AgentIcon :emoji="agent.icon || '🤖'" size="medium" />
            <div class="agent-item-info">
              <span class="agent-item-name">{{ agent.name }}</span>
              <el-tag v-if="agent.name === 'main'" size="small" type="success">
                DEFAULT
              </el-tag>
            </div>
            <el-switch
              v-if="agent.name !== 'main'"
              :model-value="agent.isEnabled !== false"
              size="small"
              @click.stop
              @change="(value: boolean) => toggleAgentEnabled(agent.name, value)"
            />
          </div>
        </div>
      </el-scrollbar>
    </div>

    <!-- Right Panel: Configuration Tabs -->
    <div class="agents-main">
      <div v-if="selectedAgent" class="config-panel">
        <div class="panel-header">
          <div class="header-left">
            <AgentIcon :emoji="selectedAgent.icon || '🤖'" size="large" />
            <div>
              <h2 class="agent-title">{{ selectedAgent.name }}</h2>
              <p class="agent-desc">{{ selectedAgent.describe }}</p>
            </div>
          </div>
          <div class="header-actions">
            <el-button @click="editBasicInfo">
              <el-icon><Edit /></el-icon>
              {{ t('common.edit') }}
            </el-button>
            <el-button type="primary" @click="saveAgent" :loading="saving">
              <el-icon><Check /></el-icon>
              {{ t('common.save') }}
            </el-button>
            <el-button
              v-if="selectedAgent.name !== 'main'"
              type="danger"
              @click="deleteAgent"
            >
              <el-icon><Delete /></el-icon>
              {{ t('common.delete') }}
            </el-button>
          </div>
        </div>

        <el-tabs v-model="activeTab" class="config-tabs">
          <!-- Tab 1: Role Configuration -->
          <el-tab-pane :label="t('agents.role_config')" name="role">
            <div class="tab-content">
              <MarkdownEditor
                v-model="agentForm.systemPrompt"
                :placeholder="t('agents.role_placeholder')"
              />
            </div>
          </el-tab-pane>

          <!-- Tab 2: Skills Configuration -->
          <el-tab-pane :label="t('agents.skills_config')" name="skills">
            <div class="tab-content">
              <div class="tab-control-section">
                <el-alert
                  type="info"
                  :closable="false"
                  show-icon
                >
                  <div class="control-row">
                    <div class="control-info">
                      <span class="control-label">{{ t('agents.allow_all_skills') }}</span>
                      <span class="control-desc">{{ t('agents.allow_all_skills_desc') }}</span>
                    </div>
                    <el-switch
                      v-model="agentForm.allowAllSkills"
                    />
                  </div>
                </el-alert>
              </div>
              <el-skeleton :loading="loadingSkills" animated :count="6">
                <template #default>
                  <div class="config-grid">
                    <ConfigCard
                      v-for="skill in availableSkills"
                      :key="skill.name"
                      :title="skill.name"
                      :description="skill.describe"
                      :icon="MagicStick"
                      v-model="skillsMap[skill.name]"
                      :disabled="agentForm.allowAllSkills"
                      @update:model-value="toggleSkill(skill.name, $event)"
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
                <el-alert
                  type="info"
                  :closable="false"
                  show-icon
                >
                  <div class="control-row">
                    <div class="control-info">
                      <span class="control-label">{{ t('agents.allow_all_tools') }}</span>
                      <span class="control-desc">{{ t('agents.allow_all_tools_desc') }}</span>
                    </div>
                    <el-switch
                      v-model="agentForm.allowAllTools"
                    />
                  </div>
                </el-alert>
              </div>
              <el-skeleton :loading="loadingTools" animated :count="6">
                <template #default>
                  <div class="config-grid">
                    <ConfigCard
                      v-for="tool in availableTools"
                      :key="tool.name"
                      :title="tool.name"
                      :description="tool.describe"
                      :icon="Tools"
                      v-model="toolsMap[tool.name]"
                      :disabled="agentForm.allowAllTools"
                      @update:model-value="toggleTool(tool.name, $event)"
                    />
                  </div>
                </template>
              </el-skeleton>
            </div>
          </el-tab-pane>

          <!-- Tab 4: Models Configuration -->
          <el-tab-pane :label="t('agents.models_config')" name="models">
            <div class="tab-content">
              <el-skeleton :loading="loadingModels" animated :count="4">
                <template #default>
                  <div class="config-grid">
                    <ConfigCard
                      v-for="model in configuredModels"
                      :key="model.id"
                      :title="model.id"
                      :description="`${t('models.temperature')}: ${model.temperature}`"
                      :icon="Connection"
                      v-model="modelsMap[model.id]"
                      @update:model-value="toggleModel(model.id, $event)"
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
                <el-alert
                  type="info"
                  :closable="false"
                  show-icon
                >
                  <div class="control-row">
                    <div class="control-info">
                      <span class="control-label">{{ t('agents.allow_all_agents') }}</span>
                      <span class="control-desc">{{ t('agents.allow_all_agents_desc') }}</span>
                    </div>
                    <el-switch
                      v-model="agentForm.allowAllAgents"
                    />
                  </div>
                </el-alert>
              </div>
              <div class="config-grid">
                <ConfigCard
                  v-for="agent in availableSubAgents"
                  :key="agent.name"
                  :title="agent.name"
                  :description="agent.describe"
                  :icon="Connection"
                  v-model="subAgentsMap[agent.name]"
                  :disabled="agentForm.allowAllAgents"
                  @update:model-value="toggleSubAgent(agent.name, $event)"
                />
              </div>
            </div>
          </el-tab-pane>

          <!-- Tab 6: Knowledge Configuration -->
          <el-tab-pane :label="t('agents.knowledge_config')" name="knowledge">
            <div class="tab-content">
              <!-- 搜索框 -->
              <div class="knowledge-search">
                <el-input
                  v-model="knowledgeSearch"
                  placeholder="搜索知识库（名称、标签、描述）"
                  clearable
                  class="search-input"
                >
                  <template #prefix>
                    <el-icon><Search /></el-icon>
                  </template>
                </el-input>
              </div>

              <el-skeleton :loading="loadingKnowledge" animated :count="6">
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
                      <!-- 标签插槽 - 显示在卡片内部 -->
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
                  <div v-else class="empty-state">
                    <el-empty description="没有找到知识库" />
                  </div>

                  <!-- 分页 -->
                  <div v-if="filteredKnowledge.length > knowledgePageSize" class="pagination-area">
                    <el-pagination
                      v-model:current-page="knowledgePage"
                      :page-size="knowledgePageSize"
                      :total="filteredKnowledge.length"
                      layout="prev, pager, next, total"
                      background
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
                  {{ selectedAgent.name }}
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.describe')">
                  {{ selectedAgent.describe }}
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.icon')">
                  <AgentIcon :emoji="selectedAgent.icon || '🤖'" size="small" />
                  {{ selectedAgent.icon || '🤖' }}
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.role_config')">
                  <div class="overview-preview">
                    {{ selectedAgent.systemPrompt || t('agents.no_role') }}
                  </div>
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.skills_config')">
                  <el-tag
                    v-for="skill in agentForm.skills"
                    :key="skill"
                    size="small"
                    style="margin-right: 8px; margin-bottom: 4px;"
                  >
                    {{ skill }}
                  </el-tag>
                  <span v-if="!agentForm.skills || agentForm.skills.length === 0">
                    {{ t('agents.no_skills') }}
                  </span>
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.tools_config')">
                  <el-tag
                    v-for="tool in agentForm.tools"
                    :key="tool"
                    size="small"
                    type="success"
                    style="margin-right: 8px; margin-bottom: 4px;"
                  >
                    {{ tool }}
                  </el-tag>
                  <span v-if="!agentForm.tools || agentForm.tools.length === 0">
                    {{ t('agents.no_tools') }}
                  </span>
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.models_config')">
                  <el-tag
                    v-for="model in agentForm.models"
                    :key="model"
                    size="small"
                    type="warning"
                    style="margin-right: 8px; margin-bottom: 4px;"
                  >
                    {{ model }}
                  </el-tag>
                  <span v-if="!agentForm.models || agentForm.models.length === 0">
                    {{ t('agents.no_models') }}
                  </span>
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.sub_agents_config')">
                  <el-tag
                    v-for="subAgent in agentForm.subAgents"
                    :key="subAgent"
                    size="small"
                    type="info"
                    style="margin-right: 8px; margin-bottom: 4px;"
                  >
                    {{ subAgent }}
                  </el-tag>
                  <span v-if="!agentForm.subAgents || agentForm.subAgents.length === 0">
                    {{ t('agents.no_sub_agents') }}
                  </span>
                </el-descriptions-item>
                <el-descriptions-item :label="t('agents.knowledge_config')">
                  <el-tag
                    v-for="knowledgeId in agentForm.knowledgeIds"
                    :key="knowledgeId"
                    size="small"
                    type="warning"
                    style="margin-right: 8px; margin-bottom: 4px;"
                  >
                    {{ availableKnowledge.find(k => k.id === knowledgeId)?.name || knowledgeId }}
                  </el-tag>
                  <span v-if="!agentForm.knowledgeIds || agentForm.knowledgeIds.length === 0">
                    {{ t('agents.no_knowledge') }}
                  </span>
                </el-descriptions-item>
              </el-descriptions>
            </div>
          </el-tab-pane>
        </el-tabs>
      </div>

      <el-empty v-else :description="t('agents.select_agent')" />
    </div>

    <!-- Basic Info Edit Dialog -->
    <el-dialog
      v-model="basicInfoDialogVisible"
      :title="isCreating ? t('agents.create') : t('agents.edit_basic')"
      width="500px"
      :close-on-click-modal="false"
    >
      <el-form :model="basicInfoForm" label-width="100px">
        <el-form-item :label="t('agents.name')">
          <el-input
            v-model="basicInfoForm.name"
            :disabled="!isCreating"
            :placeholder="t('agents.name_placeholder')"
          />
        </el-form-item>
        <el-form-item :label="t('agents.icon')">
          <div style="display: flex; gap: 12px; align-items: center;">
            <el-input
              v-model="basicInfoForm.icon"
              :placeholder="t('agents.icon_placeholder')"
              style="flex: 1;"
            />
            <AgentIcon :emoji="basicInfoForm.icon || '🤖'" size="medium" />
          </div>
        </el-form-item>
        <el-form-item :label="t('agents.describe')">
          <el-input
            v-model="basicInfoForm.describe"
            type="textarea"
            :rows="3"
            :placeholder="t('agents.describe_placeholder')"
          />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="basicInfoDialogVisible = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button type="primary" @click="saveBasicInfo" :loading="saving">
          {{ t('common.save') }}
        </el-button>
      </template>
    </el-dialog>

    <!-- Group Dialog -->
    <el-dialog
      v-model="groupDialogVisible"
      :title="isEditingGroup ? t('agents.edit_group') : t('agents.create_group')"
      width="400px"
      :close-on-click-modal="false"
    >
      <el-form :model="groupForm" label-width="80px">
        <el-form-item :label="t('agents.group_name')">
          <el-input
            v-model="groupForm.name"
            :placeholder="t('agents.group_name_placeholder')"
          />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="groupDialogVisible = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button type="primary" @click="saveGroup">
          {{ t('common.save') }}
        </el-button>
      </template>
    </el-dialog>

    <!-- Add Member Dialog -->
    <el-dialog
      v-model="addMemberDialogVisible"
      :title="t('agents.add_member')"
      width="400px"
      :close-on-click-modal="false"
    >
      <el-form :model="addMemberForm" label-width="80px">
        <el-form-item :label="t('agents.select_agent')">
          <el-select
            v-model="addMemberForm.agentName"
            :placeholder="t('agents.select_agent_placeholder')"
            style="width: 100%"
          >
            <el-option
              v-for="agent in availableAgentsForGroup"
              :key="agent.name"
              :label="agent.name"
              :value="agent.name"
            />
          </el-select>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="addMemberDialogVisible = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button type="primary" @click="confirmAddMember">
          {{ t('common.confirm') }}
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
  Plus, Edit, Delete, Check, MagicStick, Tools as ToolsIcon, Connection, Reading, Search,
  FolderAdd, ArrowRight, More, Close
} from '@element-plus/icons-vue';
import { agentsApi, agentGroupsApi } from '../../api/agents.js';
import { skillsApi } from '../../api/skills.js';
import { toolsApi } from '../../api/tools.js';
import { configApi } from '../../api/config.js';
import { knowledgeApi } from '../../api/knowledge.js';
import type { IAgent, IAgentManager, ISkill, ISkillManager, ITools, IToolsManager, UseModelContext, IKnowledgeMate, AgentGroup } from '@xyxandwxx/common';
import AgentIcon from '../../components/AgentIcon.vue';
import ConfigCard from '../../components/ConfigCard.vue';
import MarkdownEditor from '../../components/MarkdownEditor.vue';

const Tools = ToolsIcon;

const { t } = useI18n();

const agents = ref<IAgent[]>([]);
const groups = ref<AgentGroup[]>([]);
const expandedGroups = ref<Set<string>>(new Set());
const selectedAgent = ref<IAgent | null>(null);
const activeTab = ref('role');
const basicInfoDialogVisible = ref(false);
const isCreating = ref(false);
const saving = ref(false);
const groupDialogVisible = ref(false);
const groupForm = ref({ name: '' });
const isEditingGroup = ref(false);
const editingGroupName = ref('');

// 添加成员对话框
const addMemberDialogVisible = ref(false);
const addMemberForm = ref({ groupName: '', agentName: '' });
const availableAgentsForGroup = ref<IAgent[]>([]);

// 拖拽状态
const draggedAgent = ref<IAgent | null>(null);
const dragOverGroup = ref<string | null>(null);

// 处理拖拽开始
const handleDragStart = (agent: IAgent) => {
  draggedAgent.value = agent;
};

// 处理拖拽结束
const handleDragEnd = () => {
  draggedAgent.value = null;
  dragOverGroup.value = null;
};

// 处理拖拽经过组
const handleDragOver = (groupName: string) => {
  dragOverGroup.value = groupName;
};

// 处理拖拽离开组
const handleDragLeave = () => {
  dragOverGroup.value = null;
};

// 处理放置到组
const handleDrop = async (groupName: string) => {
  if (!draggedAgent.value) return;

  const group = groups.value.find(g => g.name === groupName);
  if (!group) return;

  // 检查是否已在组中
  if (group.members.includes(draggedAgent.value.name)) {
    ElMessage.info(t('agents.already_in_group'));
    return;
  }

  try {
    const res = await agentGroupsApi.addMember(groupName, draggedAgent.value.name);
    if (res.success) {
      ElMessage.success(t('agents.add_member_success'));
      await loadAgents();
    }
  } catch (error) {
    console.error('Failed to add member via drag:', error);
    ElMessage.error(t('common.error'));
  } finally {
    draggedAgent.value = null;
    dragOverGroup.value = null;
  }
};

const availableSkills = ref<ISkill[]>([]);
const availableTools = ref<ITools[]>([]);
const configuredModels = ref<UseModelContext[]>([]);
const availableKnowledge = ref<IKnowledgeMate[]>([]);

const loadingSkills = ref(false);
const loadingTools = ref(false);
const loadingModels = ref(false);
const loadingKnowledge = ref(false);

// 知识库搜索和分页
const knowledgeSearch = ref('');
const knowledgePage = ref(1);
const knowledgePageSize = ref(12);

const agentForm = reactive({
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

const basicInfoForm = ref({
  name: '',
  icon: '',
  describe: ''
});

const skillsMap = reactive<Record<string, boolean>>({});
const toolsMap = reactive<Record<string, boolean>>({});
const modelsMap = reactive<Record<string, boolean>>({});
const subAgentsMap = reactive<Record<string, boolean>>({});
const knowledgeMap = reactive<Record<string, boolean>>({});

onMounted(async () => {
  await loadAgents();
  await loadAllResources();
});

const loadAgents = async () => {
  try {
    const [agentsRes, groupsRes] = await Promise.all([
      agentsApi.getAll(),
      agentGroupsApi.getAll()
    ]);

    if (agentsRes.success && agentsRes.data) {
      agents.value = agentsRes.data;
      if (agents.value.length > 0 && !selectedAgent.value) {
        // 默认选择第一个不在组中的智能体或第一个智能体
        const firstUngroupedAgent = getUngroupedAgents.value[0];
        if (firstUngroupedAgent) {
          selectAgent(firstUngroupedAgent);
        } else {
          selectAgent(agents.value[0]);
        }
      }
    }

    if (groupsRes.success && groupsRes.data) {
      groups.value = groupsRes.data;
      // 默认展开所有组
      expandedGroups.value = new Set(groups.value.map(g => g.name));
    }
  } catch (error) {
    console.error('Failed to load agents:', error);
    ElMessage.error(t('common.error'));
  }
};

const loadAllResources = async () => {
  loadingSkills.value = true;
  loadingTools.value = true;
  loadingModels.value = true;
  loadingKnowledge.value = true;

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
    loadingSkills.value = false;
    loadingTools.value = false;
    loadingModels.value = false;
    loadingKnowledge.value = false;
  }
};

const selectAgent = (agent: IAgent) => {
  selectedAgent.value = agent;
  agentForm.systemPrompt = agent.systemPrompt || '';
  agentForm.skills = [...(agent.skills || [])];
  agentForm.tools = [...(agent.tools || [])];
  agentForm.models = [...(agent.models || [])];
  agentForm.subAgents = [...(agent.subAgents || [])];
  agentForm.knowledgeIds = [...(agent.knowledgeIds || [])];
  agentForm.allowAllAgents = agent.allowAllAgents ?? false;
  agentForm.allowAllTools = agent.allowAllTools ?? true;
  agentForm.allowAllSkills = agent.allowAllSkills ?? true;

  // 更新映射
  updateMaps();
};

const updateMaps = () => {
  // Skills map
  availableSkills.value.forEach(skill => {
    skillsMap[skill.name] = agentForm.skills.includes(skill.name);
  });

  // Tools map
  availableTools.value.forEach(tool => {
    toolsMap[tool.name] = agentForm.tools.includes(tool.name);
  });

  // Models map
  configuredModels.value.forEach(model => {
    modelsMap[model.id] = agentForm.models.includes(model.id);
  });

  // Sub-agents map
  availableSubAgents.value.forEach(agent => {
    subAgentsMap[agent.name] = agentForm.subAgents.includes(agent.name);
  });

  // Knowledge map
  availableKnowledge.value.forEach(knowledge => {
    knowledgeMap[knowledge.id!] = agentForm.knowledgeIds.includes(knowledge.id!);
  });
};

const toggleSkill = (skillName: string, enabled: boolean) => {
  if (enabled && !agentForm.skills.includes(skillName)) {
    agentForm.skills.push(skillName);
  } else if (!enabled) {
    const index = agentForm.skills.indexOf(skillName);
    if (index > -1) agentForm.skills.splice(index, 1);
  }
};

const toggleTool = (toolName: string, enabled: boolean) => {
  if (enabled && !agentForm.tools.includes(toolName)) {
    agentForm.tools.push(toolName);
  } else if (!enabled) {
    const index = agentForm.tools.indexOf(toolName);
    if (index > -1) agentForm.tools.splice(index, 1);
  }
};

const toggleModel = (modelId: string, enabled: boolean) => {
  if (enabled && !agentForm.models.includes(modelId)) {
    agentForm.models.push(modelId);
  } else if (!enabled) {
    const index = agentForm.models.indexOf(modelId);
    if (index > -1) agentForm.models.splice(index, 1);
  }
};

const toggleSubAgent = (agentName: string, enabled: boolean) => {
  if (enabled && !agentForm.subAgents.includes(agentName)) {
    agentForm.subAgents.push(agentName);
  } else if (!enabled) {
    const index = agentForm.subAgents.indexOf(agentName);
    if (index > -1) agentForm.subAgents.splice(index, 1);
  }
};

const toggleKnowledge = (knowledgeId: string, enabled: boolean) => {
  if (enabled && !agentForm.knowledgeIds.includes(knowledgeId)) {
    agentForm.knowledgeIds.push(knowledgeId);
  } else if (!enabled) {
    const index = agentForm.knowledgeIds.indexOf(knowledgeId);
    if (index > -1) agentForm.knowledgeIds.splice(index, 1);
  }
};

// 计算可用的子智能体（排除当前智能体）
const availableSubAgents = computed(() => {
  if (!selectedAgent.value) return [];
  return agents.value.filter(agent => agent.name !== selectedAgent.value?.name);
});

// 获取所有已分组智能体的名称集合
const groupedAgentNames = computed(() => {
  const names = new Set<string>();
  groups.value.forEach(group => {
    group.members.forEach(member => names.add(member));
  });
  return names;
});

// 获取未分组的智能体
const getUngroupedAgents = computed(() => {
  return agents.value.filter(agent => !groupedAgentNames.value.has(agent.name));
});

// 过滤知识库（根据搜索词）
const filteredKnowledge = computed(() => {
  if (!knowledgeSearch.value) {
    return availableKnowledge.value;
  }

  const searchLower = knowledgeSearch.value.toLowerCase();
  return availableKnowledge.value.filter(k => {
    // 搜索名称
    if (k.name.toLowerCase().includes(searchLower)) return true;
    // 搜索描述
    if (k.description?.toLowerCase().includes(searchLower)) return true;
    // 搜索标签
    if (k.tags?.some(tag => tag.toLowerCase().includes(searchLower))) return true;
    return false;
  });
});

// 分页后的知识库
const paginatedKnowledge = computed(() => {
  const start = (knowledgePage.value - 1) * knowledgePageSize.value;
  const end = start + knowledgePageSize.value;
  return filteredKnowledge.value.slice(start, end);
});

const createNewAgent = () => {
  isCreating.value = true;
  basicInfoForm.value = {
    name: '',
    icon: '🤖',
    describe: ''
  };
  basicInfoDialogVisible.value = true;
};

const editBasicInfo = () => {
  if (!selectedAgent.value) return;
  isCreating.value = false;
  basicInfoForm.value = {
    name: selectedAgent.value.name,
    icon: selectedAgent.value.icon || '',
    describe: selectedAgent.value.describe
  };
  basicInfoDialogVisible.value = true;
};

const saveBasicInfo = async () => {
  if (!basicInfoForm.value.name.trim()) {
    ElMessage.warning(t('agents.name_required'));
    return;
  }

  saving.value = true;
  try {
    if (isCreating.value) {
      const newAgent: IAgent = {
        name: basicInfoForm.value.name,
        describe: basicInfoForm.value.describe || basicInfoForm.value.name,
        icon: basicInfoForm.value.icon,
        systemPrompt: `你是 ${basicInfoForm.value.name}，一个专业的 AI 助手。`,
        skills: [],
        tools: [],
        models: [],
      };

      const res = await agentsApi.create(newAgent);
      if (res.success) {
        ElMessage.success(t('common.create_success'));
        basicInfoDialogVisible.value = false;
        await loadAgents();
        if (res.data) {
          selectAgent(res.data);
          updateMaps();
        }
      }
    } else {
      if (!selectedAgent.value) return;

      const res = await agentsApi.update(selectedAgent.value.name, {
        describe: basicInfoForm.value.describe,
        icon: basicInfoForm.value.icon
      });

      if (res.success) {
        ElMessage.success(t('common.save_success'));
        basicInfoDialogVisible.value = false;
        await loadAgents();
      }
    }
  } catch (error) {
    console.error('Failed to save basic info:', error);
    ElMessage.error(t('common.error'));
  } finally {
    saving.value = false;
  }
};

const saveAgent = async () => {
  if (!selectedAgent.value) return;

  saving.value = true;
  try {
    const updateData = {
      systemPrompt: agentForm.systemPrompt,
      skills: agentForm.skills,
      tools: agentForm.tools,
      models: agentForm.models,
      subAgents: agentForm.subAgents,
      knowledgeIds: agentForm.knowledgeIds,
      allowAllAgents: agentForm.allowAllAgents,
      allowAllTools: agentForm.allowAllTools,
      allowAllSkills: agentForm.allowAllSkills
    };

    const res = await agentsApi.update(selectedAgent.value.name, updateData);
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

const deleteAgent = async () => {
  if (!selectedAgent.value || selectedAgent.value.name === 'main') return;

  try {
    await ElMessageBox.confirm(
      t('agents.delete_confirm', { name: selectedAgent.value.name }),
      t('common.warning'),
      {
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
        type: 'warning'
      }
    );

    const res = await agentsApi.delete(selectedAgent.value.name);
    if (res.success) {
      ElMessage.success(t('common.delete_success'));
      selectedAgent.value = null;
      await loadAgents();
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('Failed to delete agent:', error);
      ElMessage.error(t('common.error'));
    }
  }
};

const toggleAgentEnabled = async (name: string, enabled: boolean) => {
  try {
    const res = await agentsApi.disable(name, !enabled);
    if (res.success) {
      ElMessage.success(t(enabled ? 'agents.enabled_success' : 'agents.disabled_success'));
      await loadAgents();
    }
  } catch (error) {
    console.error('Failed to toggle agent:', error);
    ElMessage.error(t('common.error'));
  }
};

// ============ 组相关方法 ============

// 切换组展开状态
const toggleGroup = (groupName: string) => {
  if (expandedGroups.value.has(groupName)) {
    expandedGroups.value.delete(groupName);
  } else {
    expandedGroups.value.add(groupName);
  }
};

// 获取组内的智能体列表
const getGroupAgents = (group: AgentGroup) => {
  return agents.value.filter(agent => group.members.includes(agent.name));
};

// 创建组
const createGroup = () => {
  isEditingGroup.value = false;
  editingGroupName.value = '';
  groupForm.value = { name: '' };
  groupDialogVisible.value = true;
};

// 编辑组名
const editGroupName = (groupName: string) => {
  isEditingGroup.value = true;
  editingGroupName.value = groupName;
  groupForm.value = { name: groupName };
  groupDialogVisible.value = true;
};

// 保存组
const saveGroup = async () => {
  if (!groupForm.value.name.trim()) {
    ElMessage.warning(t('agents.group_name_required'));
    return;
  }

  try {
    if (isEditingGroup.value) {
      const res = await agentGroupsApi.rename(editingGroupName.value, groupForm.value.name.trim());
      if (res.success) {
        ElMessage.success(t('common.save_success'));
        groupDialogVisible.value = false;
        await loadAgents();
      }
    } else {
      const res = await agentGroupsApi.create(groupForm.value.name.trim());
      if (res.success) {
        ElMessage.success(t('common.create_success'));
        groupDialogVisible.value = false;
        await loadAgents();
      }
    }
  } catch (error: any) {
    console.error('Failed to save group:', error);
    ElMessage.error(error?.response?.data?.error || t('common.error'));
  }
};

// 删除组
const deleteGroup = async (groupName: string) => {
  try {
    await ElMessageBox.confirm(
      t('agents.delete_group_confirm', { name: groupName }),
      t('common.warning'),
      {
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
        type: 'warning'
      }
    );

    const res = await agentGroupsApi.delete(groupName);
    if (res.success) {
      ElMessage.success(t('common.delete_success'));
      await loadAgents();
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('Failed to delete group:', error);
      ElMessage.error(t('common.error'));
    }
  }
};

// 从组中移除成员
const removeAgentFromGroup = async (groupName: string, agentName: string) => {
  try {
    const res = await agentGroupsApi.removeMember(groupName, agentName);
    if (res.success) {
      ElMessage.success(t('agents.remove_from_group_success'));
      await loadAgents();
    }
  } catch (error) {
    console.error('Failed to remove agent from group:', error);
    ElMessage.error(t('common.error'));
  }
};

// 添加成员到组
const showAddMemberDialog = (groupName: string) => {
  // 获取未在该组中的智能体
  const group = groups.value.find(g => g.name === groupName);
  if (!group) return;

  const availableAgents = agents.value.filter(
    agent => !group.members.includes(agent.name)
  );

  if (availableAgents.length === 0) {
    ElMessage.info(t('agents.no_available_agents'));
    return;
  }

  availableAgentsForGroup.value = availableAgents;
  addMemberForm.value = { groupName, agentName: '' };
  addMemberDialogVisible.value = true;
};

// 确认添加成员
const confirmAddMember = async () => {
  if (!addMemberForm.value.agentName) {
    ElMessage.warning(t('agents.select_agent_placeholder'));
    return;
  }

  try {
    const res = await agentGroupsApi.addMember(
      addMemberForm.value.groupName,
      addMemberForm.value.agentName
    );
    if (res.success) {
      ElMessage.success(t('agents.add_member_success'));
      addMemberDialogVisible.value = false;
      await loadAgents();
    }
  } catch (error) {
    console.error('Failed to add member:', error);
    ElMessage.error(t('common.error'));
  }
};

// 监听资源加载完成后更新映射
watch([availableSkills, availableTools, configuredModels, availableKnowledge, availableSubAgents], () => {
  if (selectedAgent.value) {
    updateMaps();
  }
});
</script>

<style scoped>
.agents-container {
  display: flex;
  height: 100%;
  overflow: hidden;
}

.agents-sidebar {
  width: 250px;
  border-right: 1px solid var(--el-border-color);
  display: flex;
  flex-direction: column;
  background-color: var(--el-bg-color);
}

.sidebar-header {
  padding: 20px;
  border-bottom: 1px solid var(--el-border-color);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.sidebar-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.header-actions {
  display: flex;
  gap: 8px;
}

.agents-list {
  flex: 1;
  padding: 12px;
}

/* 智能体组样式 */
.agent-group {
  margin-bottom: 8px;
  border: 2px solid transparent;
  border-radius: 10px;
  transition: all 0.2s ease;
}

.agent-group.drag-over {
  border-color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
}

.agent-group.drag-over .group-header {
  background-color: var(--el-color-primary-light-8);
}

.group-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  background-color: var(--el-fill-color-light);
}

.group-header:hover {
  background-color: var(--el-fill-color);
}

.group-info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
}

.expand-icon {
  transition: transform 0.2s ease;
  font-size: 14px;
  color: var(--el-text-color-secondary);
}

.expand-icon.is-expanded {
  transform: rotate(90deg);
}

.group-name {
  font-weight: 600;
  font-size: 14px;
  color: var(--el-text-color-primary);
}

.group-actions {
  opacity: 0;
  transition: opacity 0.2s ease;
}

.group-header:hover .group-actions {
  opacity: 1;
}

.group-members {
  padding-left: 16px;
  padding-top: 4px;
}

.group-member-item {
  padding: 8px 12px;
  margin-bottom: 4px;
}

.empty-group-hint {
  padding: 12px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: center;
}

.ungrouped-section {
  margin-top: 16px;
}

.section-divider {
  display: flex;
  align-items: center;
  margin: 16px 0 12px 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.section-divider::before,
.section-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background-color: var(--el-border-color);
}

.section-divider span {
  padding: 0 12px;
}

.member-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.agent-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  margin-bottom: 8px;
}

.agent-item:hover {
  background-color: var(--el-fill-color-light);
}

.agent-item.is-active {
  background-color: var(--el-color-primary-light-9);
  border: 1px solid var(--el-color-primary-light-7);
}

.agent-item.is-disabled {
  opacity: 0.5;
}

.agent-item.is-disabled .agent-item-name {
  text-decoration: line-through;
}

.agent-item-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.agent-item-name {
  font-weight: 500;
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.agents-main {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.config-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel-header {
  padding: 24px;
  border-bottom: 1px solid var(--el-border-color);
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: var(--el-bg-color);
}

.header-left {
  display: flex;
  gap: 16px;
  align-items: center;
}

.agent-title {
  margin: 0 0 4px 0;
  font-size: 24px;
  font-weight: 600;
}

.agent-desc {
  margin: 0;
  font-size: 14px;
  color: var(--el-text-color-secondary);
}

.header-actions {
  display: flex;
  gap: 12px;
}

.config-tabs {
  margin-left: 20px;
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.config-tabs :deep(.el-tabs__content) {
  flex: 1;
  overflow: hidden;
}

.config-tabs :deep(.el-tab-pane) {
  height: 100%;
  overflow-y: auto;
}

.tab-content {
  padding: 24px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.config-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

/* 知识库搜索 */
.knowledge-search {
  margin-bottom: 20px;
}

.search-input {
  max-width: 400px;
}

/* 分页 */
.pagination-area {
  display: flex;
  justify-content: center;
  padding: 16px 0;
}

.empty-state {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 300px;
}

.overview-content {
  max-width: 900px;
}

.overview-preview {
  max-height: 200px;
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 13px;
  line-height: 1.6;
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

/* 知识库标签突出显示 */
.knowledge-tag {
  margin-right: 6px;
  margin-bottom: 6px;
  font-weight: 600;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  border: 1px solid rgba(64, 158, 255, 0.3);
}
</style>
