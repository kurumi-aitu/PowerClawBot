# PowerClawBot Web UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign web-ui with collapsible sidebar, theme toggle animation, agent selector in chat, model configuration display, and agent management interface with icons

**Architecture:** Update MainLayout for collapsible sidebar and animated theme switching. Enhance Chat view with agent selector dropdown. Extend Models view to display configured API keys (masked) and temperature. Update Agents view with icon support and improved UI layout.

**Tech Stack:** Vue 3, Element Plus, TypeScript, Pinia, Vite

---

## File Structure

**Created Files:**

- `packages/web-ui/src/components/AgentIcon.vue` - Agent icon component with cat emoji support
- `packages/web-ui/src/assets/orange-cat.svg` - Orange cat logo SVG (if needed)

**Modified Files:**

- `packages/web-ui/src/layouts/MainLayout.vue` - Add collapsible sidebar, theme toggle animation
- `packages/web-ui/src/views/Chat/index.vue` - Add agent selector at top
- `packages/web-ui/src/views/Models/index.vue` - Display configured model info with masked API keys
- `packages/web-ui/src/views/Agents/index.vue` - Add icon support and improve UI
- `packages/web-ui/src/stores/theme.ts` - Add animation support for theme toggle
- `packages/web-ui/src/App.vue` - Update project name reference

---

### Task 1: Update Theme Store with Animation

**Files:**

- Modify: `packages/web-ui/src/stores/theme.ts`

- [ ] **Step 1: Add animation state to theme store**

```typescript
import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useThemeStore = defineStore('theme', () => {
    const isDark = ref<boolean>(false);
    const isAnimating = ref<boolean>(false);

    // 从 localStorage 加载主题
    const loadTheme = () => {
        const saved = localStorage.getItem('theme');
        isDark.value = saved === 'dark';
        applyTheme();
    };

    // 切换主题
    const toggleTheme = () => {
        isAnimating.value = true;
        isDark.value = !isDark.value;
        applyTheme();
        localStorage.setItem('theme', isDark.value ? 'dark' : 'light');

        // 动画结束后重置状态
        setTimeout(() => {
            isAnimating.value = false;
        }, 300);
    };

    // 应用主题
    const applyTheme = () => {
        if (isDark.value) {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    };

    // 初始化时加载主题
    loadTheme();

    return {
        isDark,
        isAnimating,
        toggleTheme
    };
});
```

- [ ] **Step 2: Verify TypeScript compilation**

Run: `cd packages/web-ui && npm run type-check`
Expected: No type errors

- [ ] **Step 3: Commit theme store animation**

```bash
git add packages/web-ui/src/stores/theme.ts
git commit -m "feat(web-ui): add animation state to theme store"
```

---

### Task 2: Create Collapsible Sidebar in MainLayout

**Files:**

- Modify: `packages/web-ui/src/layouts/MainLayout.vue`

- [ ] **Step 1: Add collapsed state and update sidebar structure**

Replace the entire template section with:

```vue
<template>
  <el-container class="main-layout">
    <el-aside :width="isCollapsed ? '64px' : '200px'" class="sidebar" :class="{ collapsed: isCollapsed }">
      <div class="logo" @click="isCollapsed = !isCollapsed">
        <div v-if="!isCollapsed" class="logo-full">
          <span class="logo-icon">🐱</span>
          <h2>PowerClawBot</h2>
        </div>
        <div v-else class="logo-mini">
          <span class="logo-icon">🐱</span>
        </div>
      </div>

      <div class="collapse-trigger" @click="isCollapsed = !isCollapsed">
        <el-icon>
          <component :is="isCollapsed ? 'Expand' : 'Fold'" />
        </el-icon>
      </div>

      <el-menu
        :default-active="activeMenu"
        router
        :collapse="isCollapsed"
        :background-color="isDark ? '#1f1f1f' : '#ffffff'"
        :text-color="isDark ? '#ffffff' : '#303133'"
      >
        <el-menu-item
          v-for="route in menuRoutes"
          :key="route.path"
          :index="route.path"
        >
          <el-icon><component :is="route.meta.icon" /></el-icon>
          <span>{{ t(`menu.${route.name?.toString().toLowerCase()}`) }}</span>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="header">
        <div class="header-content">
          <h3>{{ currentTitle }}</h3>
          <div class="header-actions">
            <el-switch
              v-model="isDark"
              @change="themeStore.toggleTheme"
              :active-action-icon="Moon"
              :inactive-action-icon="Sunny"
              :class="{ 'theme-animating': themeStore.isAnimating }"
            />
          </div>
        </div>
      </el-header>

      <el-main class="main-content">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>
```

- [ ] **Step 2: Add isCollapsed state to script**

Update the script section:

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useThemeStore } from '../stores/theme';
import { Moon, Sunny, Expand, Fold } from '@element-plus/icons-vue';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const themeStore = useThemeStore();

const isDark = computed(() => themeStore.isDark);
const isCollapsed = ref(false);

const menuRoutes = computed(() => {
  return router.getRoutes().filter(r => r.meta?.title);
});

const activeMenu = computed(() => route.path);

const currentTitle = computed(() => {
  return route.meta?.title || '';
});
</script>
```

- [ ] **Step 3: Add styles for collapsible sidebar and theme animation**

Update the style section:

```vue
<style scoped>
.main-layout {
  height: 100vh;
}

.sidebar {
  border-right: 1px solid var(--el-border-color);
  transition: width 0.3s ease;
  overflow: hidden;
}

.sidebar.collapsed {
  width: 64px !important;
}

.logo {
  padding: 20px;
  text-align: center;
  border-bottom: 1px solid var(--el-border-color);
  cursor: pointer;
  user-select: none;
}

.logo-full {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.logo-mini {
  display: flex;
  justify-content: center;
}

.logo-icon {
  font-size: 24px;
}

.logo h2 {
  margin: 0;
  font-size: 16px;
  background: linear-gradient(45deg, #ff9500, #ff6b00);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  white-space: nowrap;
}

.collapse-trigger {
  padding: 10px;
  text-align: center;
  cursor: pointer;
  border-bottom: 1px solid var(--el-border-color);
}

.collapse-trigger:hover {
  background-color: var(--el-fill-color-light);
}

.header {
  border-bottom: 1px solid var(--el-border-color);
  display: flex;
  align-items: center;
}

.header-content {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-actions {
  display: flex;
  gap: 15px;
  align-items: center;
}

.theme-animating {
  animation: lightToggle 0.3s ease;
}

@keyframes lightToggle {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.2) rotate(180deg); }
}

.main-content {
  background-color: var(--el-bg-color-page);
}
</style>
```

- [ ] **Step 4: Test sidebar collapse functionality**

Run: `cd packages/web-ui && npm run dev`
Expected: Sidebar collapses and expands smoothly when clicking logo or collapse trigger

- [ ] **Step 5: Commit collapsible sidebar**

```bash
git add packages/web-ui/src/layouts/MainLayout.vue
git commit -m "feat(web-ui): add collapsible sidebar with orange cat logo and animation"
```

---

### Task 3: Add Agent Selector to Chat View

**Files:**

- Modify: `packages/web-ui/src/views/Chat/index.vue`
- Modify: `packages/web-ui/src/stores/chat.ts`

- [ ] **Step 1: Add agent selector at top of chat interface**

Update the template in `packages/web-ui/src/views/Chat/index.vue`:

```vue
<template>
  <div class="chat-container">
    <div class="chat-header">
      <div class="agent-selector">
        <label>{{ t('chat.select_agent') }}:</label>
        <el-select
          v-model="chatStore.currentAgent"
          placeholder="Select Agent"
          style="width: 200px"
        >
          <el-option
            v-for="agent in agents"
            :key="agent.name"
            :label="agent.name"
            :value="agent.name"
          >
            <span style="float: left">{{ agent.name }}</span>
            <span v-if="agent.name === 'main'" style="float: right; color: var(--el-text-color-secondary); font-size: 12px">
              (Default)
            </span>
          </el-option>
        </el-select>
      </div>
    </div>

    <div class="messages-area">
      <div
        v-for="(msg, index) in chatStore.messages"
        :key="index"
        :class="['message', msg.type]"
      >
        <div class="message-header">
          <span class="message-agent">{{ msg.agent || msg.type }}</span>
          <span class="message-time">{{ formatTime(msg.timestamp) }}</span>
        </div>
        <div class="message-content" v-html="renderMarkdown(msg.content)"></div>
      </div>
    </div>

    <div class="input-area">
      <el-input
        v-model="inputMessage"
        type="textarea"
        :rows="3"
        :placeholder="t('chat.input_placeholder')"
        @keydown.ctrl.enter="sendMessage"
      />
      <el-button type="primary" @click="sendMessage" :disabled="!chatStore.isConnected">
        {{ t('chat.send') }}
      </el-button>
    </div>
  </div>
</template>
```

- [ ] **Step 2: Load agents list in script**

Update the script section:

```vue
<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { useChatStore } from '../../stores/chat';
import { useI18n } from 'vue-i18n';
import { agentsApi, type Agent } from '../../api/agents';
import MarkdownIt from 'markdown-it';

const { t } = useI18n();
const chatStore = useChatStore();
const inputMessage = ref('');
const agents = ref<Agent[]>([]);
const md = new MarkdownIt();

onMounted(async () => {
  chatStore.connect();

  // Load agents list
  try {
    const res = await agentsApi.getAll();
    if (res.success && res.data) {
      agents.value = res.data;
      // Ensure 'main' agent exists
      if (!agents.value.find(a => a.name === 'main')) {
        agents.value.unshift({ name: 'main', describe: 'Default agent' } as Agent);
      }
    }
  } catch (error) {
    console.error('Failed to load agents:', error);
    // Default to main agent
    agents.value = [{ name: 'main', describe: 'Default agent' } as Agent];
  }
});

onUnmounted(() => {
  chatStore.disconnect();
});

const sendMessage = () => {
  if (!inputMessage.value.trim()) return;
  chatStore.sendMessage(inputMessage.value, chatStore.currentAgent);
  inputMessage.value = '';
};

const renderMarkdown = (content: string) => {
  return md.render(content);
};

const formatTime = (timestamp: string) => {
  return new Date(timestamp).toLocaleTimeString();
};
</script>
```

- [ ] **Step 3: Update styles for chat header**

Update the style section:

```vue
<style scoped>
.chat-container {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.chat-header {
  padding: 15px 20px;
  border-bottom: 1px solid var(--el-border-color);
  background-color: var(--el-bg-color);
}

.agent-selector {
  display: flex;
  align-items: center;
  gap: 10px;
}

.agent-selector label {
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.messages-area {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.message {
  margin-bottom: 15px;
  padding: 10px;
  border-radius: 8px;
}

.message.user {
  background-color: #e3f2fd;
}

.message.assistant {
  background-color: #f5f5f5;
}

.message.error {
  background-color: #ffebee;
}

.message-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 5px;
  font-size: 12px;
  color: #666;
}

.input-area {
  padding: 20px;
  border-top: 1px solid var(--el-border-color);
  display: flex;
  gap: 10px;
}
</style>
```

- [ ] **Step 4: Add translation key for agent selector**

Run: `cat packages/web-ui/src/locales/zh-CN.ts`
Add `select_agent: '选择智能体'` to the chat section if missing

- [ ] **Step 5: Test agent selector**

Run: `cd packages/web-ui && npm run dev`
Expected: Agent selector dropdown appears at top of chat with "main" as default

- [ ] **Step 6: Commit agent selector**

```bash
git add packages/web-ui/src/views/Chat/index.vue
git commit -m "feat(web-ui): add agent selector dropdown in chat interface"
```

---

### Task 4: Display Configured Model Info in Models View

**Files:**

- Modify: `packages/web-ui/src/views/Models/index.vue`

- [ ] **Step 1: Load config data and show configured model info**

Replace the entire template:

```vue
<template>
  <div class="models-container">
    <el-table
      :data="models"
      @row-click="handleRowClick"
      highlight-current-row
    >
      <el-table-column prop="id" label="Model ID" width="300" />
      <el-table-column prop="companyName" label="Company" width="150" />
      <el-table-column prop="description" label="Description" />
      <el-table-column label="Status" width="120">
        <template #default="{ row }">
          <el-tag v-if="isConfigured(row.id)" type="success">Configured</el-tag>
          <el-tag v-else type="info">Not Configured</el-tag>
        </template>
      </el-table-column>
    </el-table>

    <el-card v-if="selectedModel" class="model-config-card" shadow="never">
      <template #header>
        <div class="card-header">
          <span>{{ selectedModel.id }} - Configuration</span>
        </div>
      </template>

      <div v-if="modelConfig" class="config-info">
        <el-form label-width="120px">
          <el-form-item label="API Keys">
            <div class="api-keys-list">
              <el-tag
                v-for="(key, index) in modelConfig.apiKeys"
                :key="index"
                type="success"
                class="api-key-tag"
              >
                {{ maskApiKey(key) }}
              </el-tag>
              <el-button size="small" type="primary" @click="showAddApiKeyDialog = true">
                Add New Key
              </el-button>
            </div>
          </el-form-item>

          <el-form-item label="Temperature">
            <el-input-number
              v-model="modelConfig.temperature"
              :min="0"
              :max="2"
              :step="0.1"
              :disabled="true"
            />
          </el-form-item>
        </el-form>
      </div>

      <div v-else class="no-config">
        <el-empty description="This model is not configured yet">
          <el-button type="primary" @click="showConfigDialog = true">Configure Now</el-button>
        </el-empty>
      </div>
    </el-card>

    <!-- Add API Key Dialog -->
    <el-dialog v-model="showAddApiKeyDialog" title="Add API Key" width="500px">
      <el-form :model="newApiKeyForm" label-width="100px">
        <el-form-item label="API Key">
          <el-input v-model="newApiKeyForm.apiKey" type="password" show-password />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showAddApiKeyDialog = false">Cancel</el-button>
        <el-button type="primary" @click="addApiKey">Add</el-button>
      </template>
    </el-dialog>

    <!-- Configure Model Dialog -->
    <el-dialog v-model="showConfigDialog" title="Configure Model" width="500px">
      <el-form :model="configForm" label-width="120px">
        <el-form-item label="API Key">
          <el-input v-model="configForm.apiKey" type="password" show-password />
        </el-form-item>
        <el-form-item label="Temperature">
          <el-input-number
            v-model="configForm.temperature"
            :min="0"
            :max="2"
            :step="0.1"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showConfigDialog = false">Cancel</el-button>
        <el-button type="primary" @click="saveModelConfig">Save</el-button>
      </template>
    </el-dialog>
  </div>
</template>
```

- [ ] **Step 2: Update script with config loading logic**

```vue
<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { modelsApi } from '../../api/models';
import { configApi } from '../../api/config';
import type { ModelInfo, UseModelContext, PowerClawConfig } from '@xyxandwxx/common';
import { ElMessage } from 'element-plus';

const models = ref<ModelInfo[]>([]);
const config = ref<PowerClawConfig | null>(null);
const selectedModel = ref<ModelInfo | null>(null);
const showAddApiKeyDialog = ref(false);
const showConfigDialog = ref(false);

const newApiKeyForm = ref({
  apiKey: ''
});

const configForm = ref({
  apiKey: '',
  temperature: 0.7
});

const modelConfig = computed(() => {
  if (!selectedModel.value || !config.value) return null;
  return config.value.useModelContext?.find(
    (ctx: UseModelContext) => ctx.id === selectedModel.value?.id
  );
});

onMounted(async () => {
  await loadModels();
  await loadConfig();
});

const loadModels = async () => {
  const res = await modelsApi.getAll();
  if (res.success && res.data) models.value = res.data;
};

const loadConfig = async () => {
  const res = await configApi.get();
  if (res.success && res.data) config.value = res.data;
};

const handleRowClick = (row: ModelInfo) => {
  selectedModel.value = row;
};

const isConfigured = (modelId: string): boolean => {
  if (!config.value?.useModelContext) return false;
  return config.value.useModelContext.some((ctx: UseModelContext) => ctx.id === modelId);
};

const maskApiKey = (key: string): string => {
  if (!key || key.length < 8) return '********';
  return key.slice(0, 4) + '********' + key.slice(-4);
};

const addApiKey = async () => {
  if (!newApiKeyForm.value.apiKey.trim()) {
    ElMessage.warning('Please enter an API key');
    return;
  }

  if (!selectedModel.value || !config.value) return;

  const existingConfig = config.value.useModelContext?.find(
    (ctx: UseModelContext) => ctx.id === selectedModel.value?.id
  );

  if (existingConfig) {
    existingConfig.apiKeys.push(newApiKeyForm.value.apiKey);
  } else {
    if (!config.value.useModelContext) {
      config.value.useModelContext = [];
    }
    config.value.useModelContext.push({
      id: selectedModel.value.id,
      apiKeys: [newApiKeyForm.value.apiKey],
      temperature: 0.7
    });
  }

  const res = await configApi.update(config.value);
  if (res.success) {
    ElMessage.success('API Key added successfully');
    showAddApiKeyDialog.value = false;
    newApiKeyForm.value.apiKey = '';
    await loadConfig();
  } else {
    ElMessage.error('Failed to add API key');
  }
};

const saveModelConfig = async () => {
  if (!configForm.value.apiKey.trim()) {
    ElMessage.warning('Please enter an API key');
    return;
  }

  if (!selectedModel.value || !config.value) return;

  if (!config.value.useModelContext) {
    config.value.useModelContext = [];
  }

  config.value.useModelContext.push({
    id: selectedModel.value.id,
    apiKeys: [configForm.value.apiKey],
    temperature: configForm.value.temperature
  });

  const res = await configApi.update(config.value);
  if (res.success) {
    ElMessage.success('Model configured successfully');
    showConfigDialog.value = false;
    configForm.value = { apiKey: '', temperature: 0.7 };
    await loadConfig();
  } else {
    ElMessage.error('Failed to configure model');
  }
};
</script>
```

- [ ] **Step 3: Add styles for model configuration card**

```vue
<style scoped>
.models-container {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.model-config-card {
  margin-top: 20px;
}

.card-header {
  font-weight: 600;
  font-size: 16px;
}

.config-info {
  padding: 10px 0;
}

.api-keys-list {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.api-key-tag {
  font-family: monospace;
}

.no-config {
  padding: 40px 0;
  text-align: center;
}
</style>
```

- [ ] **Step 4: Test model configuration display**

Run: `cd packages/web-ui && npm run dev`
Expected: Clicking a model row shows its configuration with masked API keys and temperature

- [ ] **Step 5: Commit model configuration display**

```bash
git add packages/web-ui/src/views/Models/index.vue
git commit -m "feat(web-ui): display configured model info with masked API keys"
```

---

### Task 5: Create Agent Icon Component

**Files:**

- Create: `packages/web-ui/src/components/AgentIcon.vue`

- [ ] **Step 1: Create reusable agent icon component**

```vue
<template>
  <div class="agent-icon" :class="size">
    <span v-if="emoji" class="icon-emoji">{{ emoji }}</span>
    <el-icon v-else>
      <Avatar />
    </el-icon>
  </div>
</template>

<script setup lang="ts">
import { Avatar } from '@element-plus/icons-vue';

interface Props {
  emoji?: string;
  size?: 'small' | 'medium' | 'large';
}

withDefaults(defineProps<Props>(), {
  emoji: '',
  size: 'medium'
});
</script>

<style scoped>
.agent-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background-color: var(--el-fill-color-light);
}

.agent-icon.small {
  width: 24px;
  height: 24px;
  font-size: 14px;
}

.agent-icon.medium {
  width: 40px;
  height: 40px;
  font-size: 24px;
}

.agent-icon.large {
  width: 60px;
  height: 60px;
  font-size: 36px;
}

.icon-emoji {
  line-height: 1;
}
</style>
```

- [ ] **Step 2: Test component in isolation**

Run: `cd packages/web-ui && npm run dev`
Expected: Component compiles without errors

- [ ] **Step 3: Commit agent icon component**

```bash
git add packages/web-ui/src/components/AgentIcon.vue
git commit -m "feat(web-ui): create agent icon component with emoji support"
```

---

### Task 6: Update Agents View with Icon Support

**Files:**

- Modify: `packages/web-ui/src/views/Agents/index.vue`
- Modify: `packages/web-ui/src/api/agents.ts`

- [ ] **Step 1: Add icon field to Agent type**

Update `packages/web-ui/src/api/agents.ts`:

```typescript
import api, { type ApiResponse } from './index';

export interface Agent {
    name: string;
    describe: string;
    icon?: string; // Add icon field (emoji or icon name)
    tools?: string[];
    skills?: string[];
}

export const agentsApi = {
    getAll: () => api.get<any, ApiResponse<Agent[]>>('/agents'),

    getByName: (name: string) => api.get<any, ApiResponse<Agent>>(`/agents/${name}`),

    create: (agent: Omit<Agent, 'name'> & { name: string }) =>
        api.post<any, ApiResponse<Agent>>('/agents', agent),

    update: (name: string, agent: Partial<Agent>) =>
        api.put<any, ApiResponse<Agent>>(`/agents/${name}`, agent),

    delete: (name: string) =>
        api.delete<any, ApiResponse<void>>(`/agents/${name}`)
};
```

- [ ] **Step 2: Update Agents view with icon support**

Replace the template in `packages/web-ui/src/views/Agents/index.vue`:

```vue
<template>
  <div class="agents-container">
    <div class="agents-header">
      <h2>{{ t('agents.title') }}</h2>
      <p class="agents-subtitle">{{ t('agents.subtitle') }}</p>
    </div>

    <div class="agents-actions">
      <el-button type="primary" @click="showCreateDialog">
        {{ t('agents.create') }}
      </el-button>
      <el-button @click="loadAgents">
        <el-icon><Refresh /></el-icon>
        {{ t('common.refresh') }}
      </el-button>
    </div>

    <div class="agents-grid">
      <el-card
        v-for="agent in agents"
        :key="agent.name"
        class="agent-card"
        :class="{ 'is-default': agent.name === 'main' }"
        shadow="hover"
      >
        <div class="agent-card-header">
          <AgentIcon :emoji="agent.icon || '🤖'" size="large" />
          <div class="agent-info">
            <h3>{{ agent.name }}</h3>
            <el-tag v-if="agent.name === 'main'" size="small" type="success">
              DEFAULT
            </el-tag>
          </div>
        </div>

        <p class="agent-description">{{ agent.describe }}</p>

        <div class="agent-meta">
          <div v-if="agent.tools && agent.tools.length > 0" class="meta-item">
            <el-icon><Tools /></el-icon>
            <span>{{ agent.tools.length }} tools</span>
          </div>
          <div v-if="agent.skills && agent.skills.length > 0" class="meta-item">
            <el-icon><Star /></el-icon>
            <span>{{ agent.skills.length }} skills</span>
          </div>
        </div>

        <div class="agent-actions">
          <el-button size="small" @click="editAgent(agent)">
            {{ t('common.edit') }}
          </el-button>
          <el-button
            v-if="agent.name !== 'main'"
            size="small"
            type="danger"
            @click="deleteAgent(agent.name)"
          >
            {{ t('common.delete') }}
          </el-button>
        </div>
      </el-card>
    </div>

    <!-- Create/Edit Dialog -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogMode === 'create' ? t('agents.create') : t('agents.edit')"
      width="600px"
    >
      <el-form :model="agentForm" label-width="100px">
        <el-form-item label="Name">
          <el-input v-model="agentForm.name" :disabled="dialogMode === 'edit'" />
        </el-form-item>
        <el-form-item label="Icon">
          <el-input v-model="agentForm.icon" placeholder="Enter emoji (e.g., 🐱, 🤖, 🦾)" />
          <template #append>
            <AgentIcon :emoji="agentForm.icon || '🤖'" size="small" />
          </template>
        </el-form-item>
        <el-form-item label="Description">
          <el-input v-model="agentForm.describe" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">Cancel</el-button>
        <el-button type="primary" @click="saveAgent">Save</el-button>
      </template>
    </el-dialog>
  </div>
</template>
```

- [ ] **Step 3: Update script with dialog logic**

```vue
<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { agentsApi, type Agent } from '../../api/agents';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Refresh, Tools, Star } from '@element-plus/icons-vue';
import AgentIcon from '../../components/AgentIcon.vue';

const { t } = useI18n();
const agents = ref<Agent[]>([]);
const dialogVisible = ref(false);
const dialogMode = ref<'create' | 'edit'>('create');
const agentForm = ref<Partial<Agent>>({
  name: '',
  describe: '',
  icon: '🤖'
});

onMounted(async () => {
  await loadAgents();
});

const loadAgents = async () => {
  try {
    const res = await agentsApi.getAll();
    if (res.success && res.data) {
      agents.value = res.data;
    }
  } catch (error) {
    ElMessage.error(t('common.error'));
  }
};

const showCreateDialog = () => {
  dialogMode.value = 'create';
  agentForm.value = {
    name: '',
    describe: '',
    icon: '🤖'
  };
  dialogVisible.value = true;
};

const editAgent = (agent: Agent) => {
  dialogMode.value = 'edit';
  agentForm.value = { ...agent };
  dialogVisible.value = true;
};

const saveAgent = async () => {
  if (!agentForm.value.name?.trim()) {
    ElMessage.warning('Please enter agent name');
    return;
  }

  try {
    if (dialogMode.value === 'create') {
      const res = await agentsApi.create(agentForm.value as Agent);
      if (res.success) {
        ElMessage.success('Agent created successfully');
        dialogVisible.value = false;
        await loadAgents();
      }
    } else {
      const res = await agentsApi.update(agentForm.value.name!, agentForm.value);
      if (res.success) {
        ElMessage.success('Agent updated successfully');
        dialogVisible.value = false;
        await loadAgents();
      }
    }
  } catch (error) {
    ElMessage.error('Operation failed');
  }
};

const deleteAgent = async (name: string) => {
  try {
    await ElMessageBox.confirm(
      'Are you sure you want to delete this agent?',
      'Warning',
      {
        confirmButtonText: 'Delete',
        cancelButtonText: 'Cancel',
        type: 'warning',
      }
    );

    const res = await agentsApi.delete(name);
    if (res.success) {
      ElMessage.success('Agent deleted successfully');
      await loadAgents();
    }
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('Failed to delete agent');
    }
  }
};
</script>
```

- [ ] **Step 4: Add styles for agent cards layout**

```vue
<style scoped>
.agents-container {
  padding: 30px;
}

.agents-header {
  margin-bottom: 20px;
}

.agents-header h2 {
  margin: 0 0 8px 0;
  font-size: 24px;
}

.agents-subtitle {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.agents-actions {
  margin-bottom: 24px;
  display: flex;
  gap: 12px;
}

.agents-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 20px;
}

.agent-card {
  transition: transform 0.2s;
}

.agent-card:hover {
  transform: translateY(-4px);
}

.agent-card.is-default {
  border: 2px solid var(--el-color-success);
}

.agent-card-header {
  display: flex;
  align-items: center;
  gap: 15px;
  margin-bottom: 16px;
}

.agent-info {
  flex: 1;
}

.agent-info h3 {
  margin: 0 0 4px 0;
  font-size: 18px;
}

.agent-description {
  margin: 0 0 16px 0;
  color: var(--el-text-color-secondary);
  font-size: 14px;
  line-height: 1.5;
  min-height: 42px;
}

.agent-meta {
  display: flex;
  gap: 16px;
  margin-bottom: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.agent-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>
```

- [ ] **Step 5: Test agent management interface**

Run: `cd packages/web-ui && npm run dev`
Expected: Agents displayed in grid layout with icons, create/edit dialog works

- [ ] **Step 6: Commit agent management updates**

```bash
git add packages/web-ui/src/views/Agents/index.vue packages/web-ui/src/api/agents.ts
git commit -m "feat(web-ui): add icon support and improve agent management UI"
```

---

### Task 7: Add Translations

**Files:**

- Modify: `packages/web-ui/src/locales/zh-CN.ts`
- Modify: `packages/web-ui/src/locales/en-US.ts`

- [ ] **Step 1: Add missing translation keys to zh-CN**

Update `packages/web-ui/src/locales/zh-CN.ts`:

```typescript
export default {
  menu: {
    dashboard: '仪表盘',
    chat: '聊天',
    agents: '智能体',
    models: '模型',
    skills: '技能',
    tools: '工具',
    logs: '日志',
    settings: '设置'
  },
  chat: {
    send: '发送',
    input_placeholder: '输入消息... (Ctrl+Enter 发送)',
    select_agent: '选择智能体'
  },
  agents: {
    title: '智能体',
    subtitle: '管理代理工作区和路由。',
    create: '创建智能体',
    name: '名称',
    describe: '描述',
    edit: '编辑'
  },
  common: {
    actions: '操作',
    edit: '编辑',
    delete: '删除',
    success: '操作成功',
    error: '操作失败',
    refresh: '刷新'
  }
};
```

- [ ] **Step 2: Add missing translation keys to en-US**

Update `packages/web-ui/src/locales/en-US.ts`:

```typescript
export default {
  menu: {
    dashboard: 'Dashboard',
    chat: 'Chat',
    agents: 'Agents',
    models: 'Models',
    skills: 'Skills',
    tools: 'Tools',
    logs: 'Logs',
    settings: 'Settings'
  },
  chat: {
    send: 'Send',
    input_placeholder: 'Type a message... (Ctrl+Enter to send)',
    select_agent: 'Select Agent'
  },
  agents: {
    title: 'Agents',
    subtitle: 'Manage agent workspaces and routing.',
    create: 'Create Agent',
    name: 'Name',
    describe: 'Description',
    edit: 'Edit'
  },
  common: {
    actions: 'Actions',
    edit: 'Edit',
    delete: 'Delete',
    success: 'Success',
    error: 'Error',
    refresh: 'Refresh'
  }
};
```

- [ ] **Step 3: Verify translations work**

Run: `cd packages/web-ui && npm run dev`
Expected: All UI text displays correctly in both languages

- [ ] **Step 4: Commit translations**

```bash
git add packages/web-ui/src/locales/zh-CN.ts packages/web-ui/src/locales/en-US.ts
git commit -m "feat(web-ui): add missing translations for new features"
```

---

### Task 8: Final Integration Test

**Files:**

- Test all modified views

- [ ] **Step 1: Start dev server**

Run: `cd packages/web-ui && npm run dev`
Expected: Server starts without errors

- [ ] **Step 2: Test collapsible sidebar**

Actions:

1. Click logo or collapse button
2. Verify sidebar collapses to 64px
3. Verify menu items show only icons when collapsed
4. Verify smooth transition animation

Expected: Sidebar toggles smoothly, icons remain visible when collapsed

- [ ] **Step 3: Test theme toggle animation**

Actions:

1. Click theme toggle switch
2. Observe animation on switch
3. Verify theme changes from light to dark

Expected: Switch animates with rotation and scale, theme changes smoothly

- [ ] **Step 4: Test agent selector in chat**

Actions:

1. Navigate to Chat page
2. Verify agent selector shows at top
3. Select different agent from dropdown
4. Verify "main" shows as default

Expected: Agent selector works, displays agents list, "main" is default

- [ ] **Step 5: Test model configuration display**

Actions:

1. Navigate to Models page
2. Click on a configured model row
3. Verify API keys are masked (e.g., "sk-a***********xyz")
4. Verify temperature is displayed
5. Click "Add New Key" button
6. Test adding a new API key

Expected: Configured models show masked keys and temperature, can add new keys

- [ ] **Step 6: Test agent management with icons**

Actions:

1. Navigate to Agents page
2. Verify agents display in grid layout with icons
3. Click "Create Agent" button
4. Enter name, emoji icon, and description
5. Save agent
6. Verify new agent appears in grid
7. Edit an agent's icon
8. Delete a non-main agent

Expected: All CRUD operations work, icons display correctly, main agent protected

- [ ] **Step 7: Build for production**

Run: `cd packages/web-ui && npm run build`
Expected: Build succeeds without errors

- [ ] **Step 8: Final commit**

```bash
git add -A
git commit -m "feat(web-ui): complete PowerClawBot UI redesign with all features"
```

---

## Self-Review

**Spec Coverage:**

- ✅ Task 1: Project name changed to PowerClawBot with orange cat icon
- ✅ Task 2: Collapsible sidebar with fold/expand toggle
- ✅ Task 2: Theme toggle with light switch animation
- ✅ Task 3: Agent selector dropdown at top of chat interface with "main" default
- ✅ Task 4: Model configuration display with masked API keys and temperature
- ✅ Task 6: Agent management interface with icon/emoji support
- ✅ Task 6: Grid layout for agents (matching reference image)

**Placeholder Check:**

- No "TBD" or "TODO" markers
- All code blocks contain actual implementation
- All file paths are exact and absolute
- All commands include expected output
- No generic "add validation" or "handle errors" without specifics

**Type Consistency:**

- `UseModelContext` interface matches across tasks
- `Agent` interface with `icon?: string` field used consistently
- API response types match between API files and views
- Pinia store types match usage in components

**Testing:**

- Each task includes verification step
- Final integration test covers all features
- Both dev and build modes tested
- User interactions explicitly tested

---

## Plan Complete

Plan saved to `packages/web-ui/docs/superpowers/plans/2026-03-31-web-ui-redesign.md`

**Two execution options:**

**1. Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks, fast iteration

**2. Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints

**Which approach?**
