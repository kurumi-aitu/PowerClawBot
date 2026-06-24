<template>
  <div class="agents-container">
    <!-- Header -->
    <div class="agents-header">
      <h2 class="agents-title">
        <el-icon><Avatar /></el-icon>
        {{ t('agents.title') }}
      </h2>
      <div class="header-actions">
        <el-button @click="handleImportClick">
          <el-icon><Upload /></el-icon>
          {{ t('common.import') }}
        </el-button>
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
              <el-button size="small" @click="exportAgent(agent.name)">
                <el-icon><Download /></el-icon>
                {{ t('common.export') }}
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
              <div class="tab-control-section">
                <el-alert type="info" :closable="false" show-icon>
                  <div class="control-row">
                    <div class="control-info">
                      <span class="control-label">{{ t('agents.isEnableLoadAgentDoc') }}</span>
                      <span class="control-desc">{{ t('agents.isEnableLoadAgentDoc_desc') }}</span>
                    </div>
                    <el-switch v-model="editForm.isEnableLoadAgentDoc" />
                  </div>
                </el-alert>
              </div>
              <!-- 预览模式 -->
              <div v-if="!isEditingRole" class="role-preview-mode">
                <div class="role-preview-header">
                  <h4>{{ t('agents.role_preview') }}</h4>
                  <el-button type="primary" size="small" @click="enterRoleEditMode">
                    <el-icon><Edit /></el-icon>
                    {{ t('agents.edit_role') }}
                  </el-button>
                </div>
                <div class="role-preview-content">
                  <div v-if="editForm.systemPrompt" class="markdown-preview" v-html="renderedSystemPrompt"></div>
                  <div v-else class="empty-role">{{ t('agents.no_role') }}</div>
                </div>
              </div>
              <!-- 编辑模式 -->
              <div v-else class="role-edit-mode">
                <div class="role-edit-header">
                  <h4>{{ t('agents.role_edit') }}</h4>
                  <div class="role-edit-actions">
                    <el-button size="small" @click="cancelRoleEdit">
                      {{ t('common.cancel') }}
                    </el-button>
                    <el-button type="primary" size="small" @click="saveRoleEdit">
                      <el-icon><Check /></el-icon>
                      {{ t('common.confirm') }}
                    </el-button>
                  </div>
                </div>
                <MarkdownEditor
                  v-model="roleEditContent"
                  :placeholder="t('agents.role_placeholder')"
                />
              </div>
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

              <!-- 技能搜索输入框（带实时检索下拉框） -->
              <div class="skill-search-wrapper" ref="skillSearchWrapperRef">
                <el-input
                  v-model="skillsSearchQuery"
                  :placeholder="t('agents.skills_search_placeholder')"
                  clearable
                  class="skill-search-input"
                  @input="handleSkillsSearchInput"
                  @focus="showSkillsDropdown = true"
                  @blur="handleSkillsSearchBlur"
                  @keydown="handleSkillKeydown"
                >
                  <template #prefix>
                    <el-icon><Search /></el-icon>
                  </template>
                </el-input>
                <!-- 检索下拉框 -->
                <div v-show="showSkillsDropdown && filteredSkillOptions.length > 0" class="skill-dropdown">
                  <div class="skill-dropdown__list">
                    <div
                      v-for="(skill, index) in filteredSkillOptions"
                      :key="skill.name"
                      :class="['skill-dropdown__item', { 'skill-dropdown__item--active': index === skillDropdownIndex }]"
                      @click="handleSkillOptionClick(skill)"
                      @mouseenter="skillDropdownIndex = index"
                    >
                      <div class="skill-dropdown__item-info">
                        <span class="skill-dropdown__item-name">{{ skill.name }}</span>
                        <span class="skill-dropdown__item-desc">{{ skill.describe }}</span>
                      </div>
                      <el-tag
                        :type="isSkillConfigured(skill.name) ? 'success' : 'info'"
                        size="small"
                      >
                        {{ isSkillConfigured(skill.name) ? t('agents.skill_configured') : t('agents.skill_not_configured') }}
                      </el-tag>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 已配置的技能列表 -->
              <div class="configured-skills-section">
                <h4 class="section-label">{{ t('agents.configured_skills') }} ({{ editForm.skills.length }})</h4>
                <div v-if="editForm.skills.length > 0" class="configured-skills-list">
                  <div
                    v-for="skillName in editForm.skills"
                    :key="skillName"
                    class="configured-skill-item"
                  >
                    <div class="configured-skill-info">
                      <el-icon class="configured-skill-icon"><MagicStick /></el-icon>
                      <span class="configured-skill-name">{{ skillName }}</span>
                      <span class="configured-skill-desc">{{ getSkillDescription(skillName) }}</span>
                    </div>
                    <el-button
                      type="danger"
                      size="small"
                      link
                      @click="removeSkill(skillName)"
                      :disabled="editForm.allowAllSkills"
                    >
                      <el-icon><Delete /></el-icon>
                      {{ t('common.remove') }}
                    </el-button>
                  </div>
                </div>
                <div v-else class="empty-tab">
                  {{ t('agents.no_skills_configured') }}
                </div>
              </div>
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

              <!-- 工具搜索输入框（带实时检索下拉框） -->
              <div class="skill-search-wrapper" ref="toolSearchWrapperRef">
                <el-input
                  v-model="toolsSearchQuery"
                  :placeholder="t('agents.tools_search_placeholder')"
                  clearable
                  class="skill-search-input"
                  @input="handleToolsSearchInput"
                  @focus="showToolsDropdown = true"
                  @blur="handleToolsSearchBlur"
                  @keydown="handleToolKeydown"
                >
                  <template #prefix>
                    <el-icon><Search /></el-icon>
                  </template>
                </el-input>
                <!-- 检索下拉框 -->
                <div v-show="showToolsDropdown && filteredToolOptions.length > 0" class="skill-dropdown">
                  <div class="skill-dropdown__list" ref="toolDropdownListRef">
                    <div
                      v-for="(tool, index) in filteredToolOptions"
                      :key="tool.name"
                      :class="['skill-dropdown__item', { 'skill-dropdown__item--active': index === toolDropdownIndex }]"
                      @click="handleToolOptionClick(tool)"
                      @mouseenter="toolDropdownIndex = index"
                    >
                      <div class="skill-dropdown__item-info">
                        <span class="skill-dropdown__item-name">{{ tool.name }}</span>
                        <span class="skill-dropdown__item-desc">{{ tool.describe }}</span>
                        <span v-if="tool.toolLibrary" class="skill-dropdown__item-library">{{ tool.toolLibrary.name }}</span>
                      </div>
                      <el-tag
                        :type="isToolConfigured(tool.name) ? 'success' : 'info'"
                        size="small"
                      >
                        {{ isToolConfigured(tool.name) ? t('agents.tool_configured') : t('agents.tool_not_configured') }}
                      </el-tag>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 已配置的工具列表 -->
              <div class="configured-skills-section">
                <h4 class="section-label">{{ t('agents.configured_tools') }} ({{ editForm.tools.length }})</h4>
                <div v-if="editForm.tools.length > 0" class="configured-skills-list">
                  <div
                    v-for="toolName in editForm.tools"
                    :key="toolName"
                    class="configured-skill-item"
                  >
                    <div class="configured-skill-info">
                      <el-icon class="configured-skill-icon"><Tools /></el-icon>
                      <span class="configured-skill-name">{{ toolName }}</span>
                      <span class="configured-skill-desc">{{ getToolDescription(toolName) }}</span>
                    </div>
                    <el-button
                      type="danger"
                      size="small"
                      link
                      @click="removeTool(toolName)"
                      :disabled="editForm.allowAllTools"
                    >
                      <el-icon><Delete /></el-icon>
                      {{ t('common.remove') }}
                    </el-button>
                  </div>
                </div>
                <div v-else class="empty-tab">
                  {{ t('agents.no_tools_configured') }}
                </div>
              </div>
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

              <!-- 子智能体搜索输入框（带实时检索下拉框） -->
              <div class="skill-search-wrapper" ref="subAgentSearchWrapperRef">
                <el-input
                  v-model="subAgentsSearchQuery"
                  :placeholder="t('agents.sub_agents_search_placeholder')"
                  clearable
                  class="skill-search-input"
                  @input="handleSubAgentsSearchInput"
                  @focus="showSubAgentsDropdown = true"
                  @blur="handleSubAgentsSearchBlur"
                  @keydown="handleSubAgentKeydown"
                >
                  <template #prefix>
                    <el-icon><Search /></el-icon>
                  </template>
                </el-input>
                <!-- 检索下拉框 -->
                <div v-show="showSubAgentsDropdown && filteredSubAgentOptions.length > 0" class="skill-dropdown">
                  <div class="skill-dropdown__list">
                    <div
                      v-for="(agent, index) in filteredSubAgentOptions"
                      :key="agent.name"
                      :class="['skill-dropdown__item', { 'skill-dropdown__item--active': index === subAgentDropdownIndex }]"
                      @click="handleSubAgentOptionClick(agent)"
                      @mouseenter="subAgentDropdownIndex = index"
                    >
                      <div class="skill-dropdown__item-info">
                        <span class="skill-dropdown__item-name">{{ agent.name }}</span>
                        <span class="skill-dropdown__item-desc">{{ agent.describe }}</span>
                      </div>
                      <el-tag
                        :type="isSubAgentConfigured(agent.name) ? 'success' : 'info'"
                        size="small"
                      >
                        {{ isSubAgentConfigured(agent.name) ? t('agents.sub_agent_configured') : t('agents.sub_agent_not_configured') }}
                      </el-tag>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 已配置的子智能体列表 -->
              <div class="configured-skills-section">
                <h4 class="section-label">{{ t('agents.configured_sub_agents') }} ({{ editForm.subAgents.length }})</h4>
                <div v-if="editForm.subAgents.length > 0" class="configured-skills-list">
                  <div
                    v-for="agentName in editForm.subAgents"
                    :key="agentName"
                    class="configured-skill-item"
                  >
                    <div class="configured-skill-info">
                      <el-icon class="configured-skill-icon"><Connection /></el-icon>
                      <span class="configured-skill-name">{{ agentName }}</span>
                      <span class="configured-skill-desc">{{ getSubAgentDescription(agentName) }}</span>
                    </div>
                    <el-button
                      type="danger"
                      size="small"
                      link
                      @click="removeSubAgent(agentName)"
                      :disabled="editForm.allowAllAgents"
                    >
                      <el-icon><Delete /></el-icon>
                      {{ t('common.remove') }}
                    </el-button>
                  </div>
                </div>
                <div v-else class="empty-tab">
                  {{ t('agents.no_sub_agents_configured') }}
                </div>
              </div>
            </div>
          </el-tab-pane>

          <!-- Tab 6: Overview -->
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
          <p class="form-hint">{{ t('agents.name_hint') }}</p>
        </el-form-item>
        <el-form-item :label="t('agents.describe')">
          <el-input
            v-model="createForm.describe"
            type="textarea"
            :rows="3"
            :placeholder="t('agents.describe_placeholder')"
          />
          <p class="form-hint">{{ t('agents.describe_hint') }}</p>
        </el-form-item>
      </el-form>

      <div class="create-note">
        <el-alert type="info" :closable="false" show-icon>
          {{ t('agents.create_note') }}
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

    <!-- 导入对话框 -->
    <el-dialog
      v-model="importDialogVisible"
      :title="t('agents.import_title')"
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
                <!-- 智能体冲突（只显示已存在的） -->
                <div v-if="existingAgentConflicts.length > 0" class="conflict-item">
                  <p class="conflict-label">{{ t('agentGroups.conflicting_agents') }}:</p>
                  <div class="tags">
                    <el-tag
                      v-for="item in existingAgentConflicts"
                      :key="item.name"
                      size="small"
                      type="warning"
                    >
                      {{ item.name }}
                    </el-tag>
                  </div>
                </div>

                <!-- 技能冲突（只显示已存在的） -->
                <div v-if="existingSkillConflicts.length > 0" class="conflict-item">
                  <p class="conflict-label">{{ t('agentGroups.conflicting_skills') }}:</p>
                  <div class="tags">
                    <el-tag
                      v-for="item in existingSkillConflicts"
                      :key="item.name"
                      size="small"
                      type="warning"
                    >
                      {{ item.name }}
                    </el-tag>
                  </div>
                </div>

                <!-- MCP 服务冲突（只显示已存在的） -->
                <div v-if="existingMcpConflicts.length > 0" class="conflict-item">
                  <p class="conflict-label">{{ t('agentGroups.conflicting_mcps') }}:</p>
                  <div class="tags">
                    <el-tag
                      v-for="item in existingMcpConflicts"
                      :key="item.name"
                      size="small"
                      type="warning"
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
import { ref, onMounted, computed, watch, reactive, nextTick } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Plus, Edit, Delete, Check, MagicStick, Tools as ToolsIcon, Connection, Search, Avatar, Download, Upload
} from '@element-plus/icons-vue';
import { agentsApi } from '../../api/index.js';
import { skillsApi } from '../../api/index.js';
import { toolsApi } from '../../api/index.js';
import { configApi } from '../../api/index.js';
import type { IAgent, ISkill, ITools, UseModelContext } from '@xyxandwxx/agent-chat';
import type { ImportProgress, ConflictReport } from '../../api/index.js';
import type { UploadFile } from 'element-plus';
import MarkdownIt from 'markdown-it';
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

// ===== 角色编辑状态 =====
const isEditingRole = ref(false);
const roleEditContent = ref('');
const md = new MarkdownIt();

// 渲染系统提示词为 HTML
const renderedSystemPrompt = computed(() => {
  return md.render(editForm.systemPrompt || '');
});

// ===== 创建智能体状态 =====
const createDialogVisible = ref(false);
const creating = ref(false);
const createForm = ref({
  name: '',
  describe: ''
});

// ===== 导入状态 =====
const importDialogVisible = ref(false);
const importFile = ref<File | null>(null);
const conflicts = ref<ConflictReport | null>(null);
const importing = ref(false);
const importProgress = ref<ImportProgress | null>(null);
const importAbortController = ref<AbortController | null>(null);

// 过滤出实际存在的冲突项
const existingAgentConflicts = computed(() =>
  conflicts.value?.agentConflicts?.filter(item => item.exists) || []
);
const existingSkillConflicts = computed(() =>
  conflicts.value?.skillConflicts?.filter(item => item.exists) || []
);
const existingMcpConflicts = computed(() =>
  conflicts.value?.mcpConflicts?.filter(item => item.exists) || []
);

// ===== 编辑表单 =====
const editForm = reactive({
  systemPrompt: '',
  skills: [] as string[],
  tools: [] as string[],
  models: [] as string[],
  subAgents: [] as string[],
  allowAllAgents: false,
  allowAllTools: true,
  allowAllSkills: true,
  isEnableLoadAgentDoc: false
});

// ===== 可用资源 =====
const availableSkills = ref<ISkill[]>([]);
const availableTools = ref<ITools[]>([]);
const configuredModels = ref<UseModelContext[]>([]);
const loadingResources = ref(false);

// 搜索
const skillsSearch = ref('');
const toolsSearch = ref('');

// 技能搜索下拉框状态
const skillsSearchQuery = ref('');
const showSkillsDropdown = ref(false);
const skillDropdownIndex = ref(0);
const skillSearchWrapperRef = ref<HTMLElement>();

// 工具搜索下拉框状态
const toolsSearchQuery = ref('');
const showToolsDropdown = ref(false);
const toolDropdownIndex = ref(0);
const toolSearchWrapperRef = ref<HTMLElement>();
const toolDropdownListRef = ref<HTMLElement>();

// 子智能体搜索下拉框状态
const subAgentsSearchQuery = ref('');
const showSubAgentsDropdown = ref(false);
const subAgentDropdownIndex = ref(0);
const subAgentSearchWrapperRef = ref<HTMLElement>();

// 分页
const skillsPage = ref(1);
const toolsPage = ref(1);
const modelsPage = ref(1);
const subAgentsPage = ref(1);
const editPanelPageSize = 6;

// 桌面端抽屉宽度
const drawerSize = computed(() => {
  return 'min(75vw, 1250px)';
});

onMounted(async () => {
  await loadAgents();

  // 点击外部关闭搜索下拉框
  document.addEventListener('click', (e) => {
    if (skillSearchWrapperRef.value && !skillSearchWrapperRef.value.contains(e.target as Node)) {
      showSkillsDropdown.value = false;
    }
    if (toolSearchWrapperRef.value && !toolSearchWrapperRef.value.contains(e.target as Node)) {
      showToolsDropdown.value = false;
    }
    if (subAgentSearchWrapperRef.value && !subAgentSearchWrapperRef.value.contains(e.target as Node)) {
      showSubAgentsDropdown.value = false;
    }
  });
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
    const [skillsRes, toolsRes, configRes] = await Promise.all([
      skillsApi.getAll(),
      toolsApi.getAll(),
      configApi.get()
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
  editForm.allowAllAgents = agent.allowAllAgents ?? false;
  editForm.allowAllTools = agent.allowAllTools ?? true;
  editForm.allowAllSkills = agent.allowAllSkills ?? true;
  editForm.isEnableLoadAgentDoc = agent.isEnableLoadAgentDoc ?? false;

  // 重置搜索和分页
  skillsSearch.value = '';
  toolsSearch.value = '';
  skillsSearchQuery.value = '';
  showSkillsDropdown.value = false;
  skillDropdownIndex.value = 0;
  toolsSearchQuery.value = '';
  showToolsDropdown.value = false;
  toolDropdownIndex.value = 0;
  subAgentsSearchQuery.value = '';
  showSubAgentsDropdown.value = false;
  subAgentDropdownIndex.value = 0;
  skillsPage.value = 1;
  toolsPage.value = 1;
  modelsPage.value = 1;
  subAgentsPage.value = 1;

  // 重置角色编辑状态
  isEditingRole.value = false;
  roleEditContent.value = '';

  activeTab.value = 'role';
  await loadAllResources();
  updateMaps();
  editPanelOpen.value = true;
};

const closeEditPanel = () => {
  editPanelOpen.value = false;
  setTimeout(() => {
    editingAgent.value = null;
    isEditingRole.value = false;
    roleEditContent.value = '';
  }, 300);
};

// ===== 角色编辑操作 =====
const enterRoleEditMode = () => {
  roleEditContent.value = editForm.systemPrompt;
  isEditingRole.value = true;
};

const cancelRoleEdit = () => {
  isEditingRole.value = false;
  roleEditContent.value = '';
};

const saveRoleEdit = () => {
  editForm.systemPrompt = roleEditContent.value;
  isEditingRole.value = false;
  roleEditContent.value = '';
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
};

// ===== 表单操作 =====
const skillsMap = reactive<Record<string, boolean>>({});
const toolsMap = reactive<Record<string, boolean>>({});
const modelsMap = reactive<Record<string, boolean>>({});
const subAgentsMap = reactive<Record<string, boolean>>({});

const toggleSkill = (skillName: string, enabled: boolean) => {
  if (enabled && !editForm.skills.includes(skillName)) {
    editForm.skills.push(skillName);
  } else if (!enabled) {
    const index = editForm.skills.indexOf(skillName);
    if (index > -1) editForm.skills.splice(index, 1);
  }
};

// ===== 技能搜索下拉框方法 =====

// 过滤后的技能选项（根据搜索查询）
const filteredSkillOptions = computed(() => {
  const query = skillsSearchQuery.value.toLowerCase().trim();
  if (!query) {
    // 无搜索时不显示任何选项
    return [];
  }
  // 模糊匹配名称和描述
  return availableSkills.value.filter(skill => {
    const nameMatch = skill.name.toLowerCase().includes(query);
    const descMatch = skill.describe?.toLowerCase().includes(query);
    return nameMatch || descMatch;
  });
});

// 检查技能是否已配置
const isSkillConfigured = (skillName: string) => {
  return editForm.skills.includes(skillName);
};

// 获取技能描述
const getSkillDescription = (skillName: string) => {
  const skill = availableSkills.value.find(s => s.name === skillName);
  return skill?.describe || '';
};

// 搜索输入处理
const handleSkillsSearchInput = () => {
  showSkillsDropdown.value = true;
  skillDropdownIndex.value = 0;
};

// 失去焦点时隐藏下拉框（延迟处理，避免点击选项时无法触发）
const handleSkillsSearchBlur = () => {
  setTimeout(() => {
    showSkillsDropdown.value = false;
  }, 200);
};

// 统一的技能搜索键盘事件处理
const handleSkillKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    handleSkillEnterSelect();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    navigateSkillDropdown(-1);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    navigateSkillDropdown(1);
  } else if (e.key === 'Escape') {
    showSkillsDropdown.value = false;
  }
};

// 键盘导航下拉框
const navigateSkillDropdown = (direction: number) => {
  const options = filteredSkillOptions.value;
  if (options.length === 0) return;

  skillDropdownIndex.value = (skillDropdownIndex.value + direction + options.length) % options.length;
};

// 回车选中技能
const handleSkillEnterSelect = () => {
  const options = filteredSkillOptions.value;
  if (options.length === 0) return;

  const selectedSkill = options[skillDropdownIndex.value];
  if (selectedSkill && !isSkillConfigured(selectedSkill.name)) {
    // 添加到配置列表
    editForm.skills.push(selectedSkill.name);
    skillsSearchQuery.value = '';
    showSkillsDropdown.value = false;
  }
};

// 点击下拉选项
const handleSkillOptionClick = (skill: ISkill) => {
  if (!isSkillConfigured(skill.name)) {
    editForm.skills.push(skill.name);
    skillsSearchQuery.value = '';
    showSkillsDropdown.value = false;
  }
};

// 移除已配置的技能
const removeSkill = (skillName: string) => {
  const index = editForm.skills.indexOf(skillName);
  if (index > -1) {
    editForm.skills.splice(index, 1);
  }
};

// ===== 工具搜索下拉框方法 =====

// 过滤后的工具选项（根据搜索查询）
const filteredToolOptions = computed(() => {
  const query = toolsSearchQuery.value.toLowerCase().trim();
  if (!query) {
    // 无搜索时不显示任何选项
    return [];
  }
  // 模糊匹配名称、描述和工具库名称
  return availableTools.value.filter(tool => {
    const nameMatch = tool.name.toLowerCase().includes(query);
    const descMatch = tool.describe?.toLowerCase().includes(query);
    const libraryMatch = tool.toolLibrary?.name?.toLowerCase().includes(query);
    return nameMatch || descMatch || libraryMatch;
  });
});

// 检查工具是否已配置
const isToolConfigured = (toolName: string) => {
  return editForm.tools.includes(toolName);
};

// 获取工具描述
const getToolDescription = (toolName: string) => {
  const tool = availableTools.value.find(t => t.name === toolName);
  return tool?.describe || '';
};

// 搜索输入处理
const handleToolsSearchInput = () => {
  showToolsDropdown.value = true;
  toolDropdownIndex.value = 0;
};

// 失去焦点时隐藏下拉框（延迟处理，避免点击选项时无法触发）
const handleToolsSearchBlur = () => {
  setTimeout(() => {
    showToolsDropdown.value = false;
  }, 200);
};

// 统一的工具搜索键盘事件处理
const handleToolKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    handleToolEnterSelect();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    navigateToolDropdown(-1);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    navigateToolDropdown(1);
  } else if (e.key === 'Escape') {
    showToolsDropdown.value = false;
  }
};

// 键盘导航下拉框
const navigateToolDropdown = (direction: number) => {
  const options = filteredToolOptions.value;
  if (options.length === 0) return;

  toolDropdownIndex.value = (toolDropdownIndex.value + direction + options.length) % options.length;
  
  // 滚动到当前焦点项
  nextTick(() => {
    if (toolDropdownListRef.value) {
      const activeItem = toolDropdownListRef.value.querySelector('.skill-dropdown__item--active');
      if (activeItem) {
        activeItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  });
};

// 回车选中工具
const handleToolEnterSelect = () => {
  const options = filteredToolOptions.value;
  if (options.length === 0) return;

  const selectedTool = options[toolDropdownIndex.value];
  if (selectedTool && !isToolConfigured(selectedTool.name)) {
    // 添加到配置列表
    editForm.tools.push(selectedTool.name);
    toolsSearchQuery.value = '';
    showToolsDropdown.value = false;
  }
};

// 点击下拉选项
const handleToolOptionClick = (tool: ITools) => {
  if (!isToolConfigured(tool.name)) {
    editForm.tools.push(tool.name);
    toolsSearchQuery.value = '';
    showToolsDropdown.value = false;
  }
};

// 移除已配置的工具
const removeTool = (toolName: string) => {
  const index = editForm.tools.indexOf(toolName);
  if (index > -1) {
    editForm.tools.splice(index, 1);
  }
};

// ===== 子智能体搜索下拉框方法 =====

// 过滤后的子智能体选项（根据搜索查询，排除当前编辑的智能体）
const filteredSubAgentOptions = computed(() => {
  const query = subAgentsSearchQuery.value.toLowerCase().trim();
  // 排除当前编辑的智能体
  const availableAgents = agents.value.filter(a => a.name !== editingAgent.value?.name);

  if (!query) {
    // 无搜索时不显示任何选项
    return [];
  }
  // 模糊匹配名称和描述
  return availableAgents.filter(agent => {
    const nameMatch = agent.name.toLowerCase().includes(query);
    const descMatch = agent.describe?.toLowerCase().includes(query);
    return nameMatch || descMatch;
  });
});

// 检查子智能体是否已配置
const isSubAgentConfigured = (agentName: string) => {
  return editForm.subAgents.includes(agentName);
};

// 获取子智能体描述
const getSubAgentDescription = (agentName: string) => {
  const agent = agents.value.find(a => a.name === agentName);
  return agent?.describe || '';
};

// 搜索输入处理
const handleSubAgentsSearchInput = () => {
  showSubAgentsDropdown.value = true;
  subAgentDropdownIndex.value = 0;
};

// 失去焦点时隐藏下拉框（延迟处理，避免点击选项时无法触发）
const handleSubAgentsSearchBlur = () => {
  setTimeout(() => {
    showSubAgentsDropdown.value = false;
  }, 200);
};

// 统一的子智能体搜索键盘事件处理
const handleSubAgentKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    handleSubAgentEnterSelect();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    navigateSubAgentDropdown(-1);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    navigateSubAgentDropdown(1);
  } else if (e.key === 'Escape') {
    showSubAgentsDropdown.value = false;
  }
};

// 键盘导航下拉框
const navigateSubAgentDropdown = (direction: number) => {
  const options = filteredSubAgentOptions.value;
  if (options.length === 0) return;

  subAgentDropdownIndex.value = (subAgentDropdownIndex.value + direction + options.length) % options.length;
};

// 回车选中子智能体
const handleSubAgentEnterSelect = () => {
  const options = filteredSubAgentOptions.value;
  if (options.length === 0) return;

  const selectedAgent = options[subAgentDropdownIndex.value];
  if (selectedAgent && !isSubAgentConfigured(selectedAgent.name)) {
    // 添加到配置列表
    editForm.subAgents.push(selectedAgent.name);
    subAgentsSearchQuery.value = '';
    showSubAgentsDropdown.value = false;
  }
};

// 点击下拉选项
const handleSubAgentOptionClick = (agent: IAgent) => {
  if (!isSubAgentConfigured(agent.name)) {
    editForm.subAgents.push(agent.name);
    subAgentsSearchQuery.value = '';
    showSubAgentsDropdown.value = false;
  }
};

// 移除已配置的子智能体
const removeSubAgent = (agentName: string) => {
  const index = editForm.subAgents.indexOf(agentName);
  if (index > -1) {
    editForm.subAgents.splice(index, 1);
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

const skillsTotalPages = computed(() => Math.ceil(filteredSkills.value.length / editPanelPageSize));
const toolsTotalPages = computed(() => Math.ceil(filteredTools.value.length / editPanelPageSize));
const modelsTotalPages = computed(() => Math.ceil(configuredModels.value.length / editPanelPageSize));
const subAgentsTotalPages = computed(() => Math.ceil(availableSubAgents.value.length / editPanelPageSize));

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
      allowAllAgents: editForm.allowAllAgents,
      allowAllTools: editForm.allowAllTools,
      allowAllSkills: editForm.allowAllSkills,
      isEnableLoadAgentDoc: editForm.isEnableLoadAgentDoc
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
    ElMessage.warning(t('agents.describe_required'));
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
      allowAllAgents: false,
      allowAllTools: true,
      allowAllSkills: true,
      isEnabled: true,
      isEnableLoadAgentDoc: false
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

// ===== 导出智能体 =====
const exportAgent = async (name: string) => {
  try {
    const response = await agentsApi.exportAgent(name);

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
    link.setAttribute('download', `导出${name}.zip`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);

    ElMessage.success(t('agents.export_success'));
  } catch (error: any) {
    console.error('Failed to export agent:', error);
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

// ===== 导入智能体 =====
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

    // 检查冲突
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
  const abortController = new AbortController();
  importAbortController.value = abortController;

  try {
    // 使用统一导入接口（支持 SSE 进度推送，可通过 AbortController 中止）
    const res = await agentsApi.import(importFile.value, overwrite, (progress) => {
      importProgress.value = progress;
    }, abortController.signal);

    if (res.success) {
      ElMessage.success(t('agentGroups.import_success'));
      importDialogVisible.value = false;
      importFile.value = null;
      conflicts.value = null;
      importProgress.value = null;
      await loadAgents();
    }
  } catch (error: any) {
    if (error?.name === 'AbortError') return; // 用户主动中止，不提示错误
    console.error('Failed to import:', error);
    ElMessage.error(error?.error || error?.message || t('common.error'));
  } finally {
    importing.value = false;
    importAbortController.value = null;
  }
};

const closeImportDialog = () => {
  // 如果正在导入，中止 SSE 连接
  if (importing.value && importAbortController.value) {
    importAbortController.value.abort();
  }
  importDialogVisible.value = false;
  importFile.value = null;
  conflicts.value = null;
  importProgress.value = null;
};

// ===== 启用/禁用 =====
const toggleAgentEnabled = async (name: string, enabled: boolean) => {
  try {
    const res = await agentsApi.disable(name, !enabled);
    if (res.success) {
      ElMessage.success(enabled ? t('agents.enabled') : t('agents.disabled'));
      await loadAgents();
    }
  } catch (error) {
    console.error('Failed to toggle agent:', error);
    ElMessage.error(t('common.error'));
  }
};

// 监听资源加载完成后更新映射
watch([availableSkills, availableTools, configuredModels, availableSubAgents], () => {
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

/* Form hint */
.form-hint {
  margin: 4px 0 0 0;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.create-note {
  margin-top: 16px;
}

/* ===== 角色预览/编辑模式样式 ===== */
.role-preview-mode,
.role-edit-mode {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.role-preview-header,
.role-edit-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.role-preview-header h4,
.role-edit-header h4 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.role-edit-actions {
  display: flex;
  gap: 8px;
}

.role-preview-content {
  flex: 1;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  padding: 16px;
  background-color: var(--el-fill-color-lighter);
}

.markdown-preview {
  font-size: 14px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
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
  background-color: var(--el-fill-color-light);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: 0.9em;
}

.markdown-preview :deep(pre) {
  background-color: var(--el-fill-color-light);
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

.empty-role {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 200px;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

/* ===== 技能搜索下拉框样式 ===== */
.skill-search-wrapper {
  position: relative;
  margin-bottom: 20px;
}

.skill-search-input {
  width: 100%;
}

.skill-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  z-index: 100;
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  margin-top: 4px;
  max-height: 400px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.skill-dropdown__list {
  overflow-y: auto;
  padding: 4px;
}

.skill-dropdown__item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  cursor: pointer;
  border-radius: 6px;
  transition: background-color 0.2s;
}

.skill-dropdown__item:hover,
.skill-dropdown__item--active {
  background-color: var(--el-fill-color-light);
}

.skill-dropdown__item-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.skill-dropdown__item-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.skill-dropdown__item-desc {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.skill-dropdown__item-library {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
}

.skill-dropdown__item-library::before {
  content: '';
  display: inline-block;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background-color: var(--el-text-color-placeholder);
}

/* ===== 已配置技能列表样式 ===== */
.configured-skills-section {
  flex: 1;
  min-height: 0;
}

.section-label {
  margin: 0 0 12px 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.configured-skills-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 600px;
  overflow-y: auto;
  padding: 4px;
}

.configured-skill-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background-color: var(--el-fill-color-lighter);
  border-radius: 8px;
  transition: all 0.2s;
}

.configured-skill-item:hover {
  background-color: var(--el-fill-color-light);
}

.configured-skill-info {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
}

.configured-skill-icon {
  font-size: 18px;
  color: var(--el-color-primary);
  flex-shrink: 0;
}

.configured-skill-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.configured-skill-desc {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
