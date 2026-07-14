<template>
  <div :class="['input-area', theme === 'light' ? 'input-area--light' : 'input-area--dark']">
    <div v-if="connectionError" class="error-banner">
      <el-alert :title="connectionError" type="error" :closable="false" show-icon />
    </div>

    <!-- 已选知识库 Tags（独立行） -->
    <div v-if="props.input_isEnableKnowledge && selectedKnowledgeIds.length > 0" class="knowledge-tag-wrapper">
      <span
        v-for="kid in selectedKnowledgeIds"
        :key="kid"
        class="knowledge-tag"
      >
        <BookOpen :size="14" class="knowledge-tag__icon" />
        <span>{{ knowledgeGroups.find(g => g.group_id === kid)?.group_name || kid }}</span>
        <button class="knowledge-tag__close" @click="removeKnowledge(kid)">
          <XCircle :size="14" />
        </button>
      </span>
    </div>

    <!-- 默认智能体标签（未 @ 时显示） - 已移至底部工具栏 -->

    <!-- 文件列表 -->
    <div v-if="uploadedFiles.length > 0" class="uploaded-files">
      <el-tag
        v-for="(file, index) in uploadedFiles"
        :key="index"
        closable
        @close="removeFile(index)"
        class="file-tag"
      >
        <FileText :size="14" />
        <span>{{ file.name }}</span>
        <span class="file-size">({{ formatFileSize(file.size) }})</span>
      </el-tag>
    </div>

    <!-- 知识库选择面板已移至输入框容器内 -->

    <!-- Mention 面板已移至底部工具栏内 -->

    <!-- @ 指定的聊天目标（@ 时显示） - 已移至底部工具栏 -->

    <!-- 输入框容器：文本区域 + 底部图标行 -->
    <div class="input-container" :style="containerStyle">
      <textarea
        ref="textareaRef"
        v-model="inputMessage"
        class="input-textarea"
        :placeholder="inputPlaceholder"
        @input="handleAutoResize"
        @keydown="handleKeyDown"
        :disabled="!isConnected"
      />
      <!-- 底部图标行 -->
      <div class="input-toolbar" ref="toolbarRef">
        <!-- 1. 智能体选择器 -->
        <div v-if="showAgentInfo" class="toolbar-agent-selector" ref="toolbarAgentRef">
          <!-- 单智能体模式：直接显示，不可选择 -->
          <button
            v-if="isSingleAgent"
            class="toolbar-agent-btn toolbar-agent-btn--single"
          >
            <User v-if="mentionItems[0]?.agentType === 'agent'" :size="12" />
            <Users v-else :size="12" />
            <span class="toolbar-agent-name">{{ mentionItems[0]?.agent }}</span>
          </button>
          <!-- 多智能体模式：可选择 -->
          <template v-else>
            <!-- 已选择的智能体 -->
            <button
              v-if="selectedMention"
              class="toolbar-agent-btn toolbar-agent-btn--selected"
              @click="toggleMentionPanel"
            >
              <User v-if="selectedMention.type === 'agent'" :size="12" />
              <Users v-else :size="12" />
              <span class="toolbar-agent-name">{{ selectedMention.name }}</span>
              <button class="toolbar-agent-remove" @click.stop="removeMention" title="移除">
                <XCircle :size="10" />
              </button>
            </button>
            <!-- 默认绑定的智能体 -->
            <button
              v-else-if="boundAgent"
              class="toolbar-agent-btn toolbar-agent-btn--bound"
              @click="toggleMentionPanel"
            >
              <User v-if="boundAgentType === 'agent'" :size="12" />
              <Users v-else :size="12" />
              <span class="toolbar-agent-name">{{ boundAgent }}</span>
            </button>
            <!-- 无智能体时 -->
            <button
              v-else
              class="toolbar-agent-btn toolbar-agent-btn--empty"
              @click="toggleMentionPanel"
            >
              <Users :size="12" />
              <span class="toolbar-agent-name">选择智能体</span>
            </button>
          </template>
        </div>

        <!-- 正常模式：空间充足时显示所有工具 -->
        <template v-if="!isCollapsed">
          <!-- 2. 文件选择 -->
          <el-upload
            v-if="isEnableFile"
            ref="uploadRef"
            :auto-upload="false"
            :show-file-list="false"
            :on-change="handleFileChange"
            :before-upload="beforeUpload"
            multiple
            class="upload-trigger"
          >
            <button class="toolbar-btn toolbar-btn--attach" :disabled="!isConnected || uploading" title="添加附件">
              <Plus :size="16" />
            </button>
          </el-upload>

          <!-- 3. 知识库选择器 -->
          <div v-if="props.input_isEnableKnowledge" class="toolbar-knowledge-selector" ref="toolbarKnowledgeRef">
            <button
              v-if="selectedKnowledgeIds.length > 0"
              class="toolbar-knowledge-btn toolbar-knowledge-btn--selected"
              @click="toggleKnowledgePanel"
            >
              <BookOpen :size="12" />
              <span class="toolbar-knowledge-count">{{ selectedKnowledgeIds.length }}</span>
            </button>
            <button
              v-else
              class="toolbar-knowledge-btn toolbar-knowledge-btn--empty"
              @click="toggleKnowledgePanel"
            >
              <BookOpen :size="12" />
            </button>
          </div>
        </template>

        <!-- 折叠模式：空间不足时显示更多按钮 -->
        <template v-else>
          <div class="toolbar-more-selector" ref="toolbarMoreRef">
            <button
              class="toolbar-btn toolbar-btn--more"
              @click="toggleMorePanel"
              title="更多工具"
            >
              <MoreHorizontal :size="16" />
            </button>
            <!-- 更多工具面板 -->
            <div v-show="showMorePanel" class="more-panel">
              <!-- 文件上传 -->
              <el-upload
                v-if="isEnableFile"
                :auto-upload="false"
                :show-file-list="false"
                :on-change="handleFileChange"
                :before-upload="beforeUpload"
                multiple
                class="more-panel__item"
              >
                <button class="more-panel__btn" :disabled="!isConnected || uploading">
                  <Plus :size="14" />
                  <span>添加附件</span>
                </button>
              </el-upload>
              <!-- 知识库 -->
              <button
                v-if="props.input_isEnableKnowledge"
                class="more-panel__btn"
                @click="showMorePanel = false; toggleKnowledgePanel()"
              >
                <BookOpen :size="14" />
                <span>知识库{{ selectedKnowledgeIds.length > 0 ? ` (${selectedKnowledgeIds.length})` : '' }}</span>
              </button>
            </div>
          </div>
        </template>

        <!-- 发送/终止按钮（右侧） -->
        <button
          v-if="!isLoading"
          class="toolbar-btn toolbar-btn--send"
          :disabled="!isConnected || (!inputMessage.trim() && uploadedFiles.length === 0) || uploading"
          @click="handleSend"
          title="发送"
        >
          <ArrowUp :size="14" />
        </button>
        <button
          v-else
          class="toolbar-btn toolbar-btn--stop"
          @click="handleTerminate"
          title="终止对话"
        >
          <X :size="16" />
        </button>
      </div>

      <!-- Mention 面板（从工具栏弹出） -->
      <div v-show="showMentionPanel" ref="mentionPanelRef" class="mention-panel mention-panel--toolbar">
        <div v-if="filteredItems.length === 0" class="mention-empty">
          搜索...
        </div>
        <div v-else class="mention-list">
          <div
            v-for="(item, index) in filteredItems"
            :key="`${item.type}-${item.name}`"
            :class="['mention-item', { 'mention-item--active': index === selectedMentionIndex }]"
            @click="selectMention(item, mentionStartIndex === -1)"
            @mouseenter="selectedMentionIndex = index"
          >
            <User v-if="item.type === 'agent'" :size="18" class="mention-item__icon" />
            <Users v-else :size="18" class="mention-item__icon" />
            <div class="mention-item__info">
              <div class="mention-item__name">{{ item.name }}</div>
              <div v-if="item.describe" class="mention-item__desc">{{ item.describe }}</div>
            </div>
            <span
              class="mention-type-badge"
              :class="item.type === 'agent' ? 'mention-type-badge--agent' : 'mention-type-badge--group'"
            >
              {{ item.type === 'agent' ? 'Agent' : 'Group' }}
            </span>
          </div>
        </div>
      </div>

      <!-- 知识库选择面板（从工具栏弹出） -->
      <div v-show="showKnowledgePanel" ref="knowledgePanelRef" class="knowledge-panel knowledge-panel--toolbar">
        <div class="knowledge-panel__header">
          <span>选择知识库</span>
          <span v-if="selectedKnowledgeIds.length > 0" class="knowledge-panel__count">
            已选择 {{ selectedKnowledgeIds.length }} 个知识库
          </span>
        </div>
        <div v-if="filteredKnowledgeGroups.length === 0" class="knowledge-panel__empty">
          暂无可用知识库
        </div>
        <div v-else class="knowledge-panel__list">
          <div
            v-for="(group, index) in filteredKnowledgeGroups"
            :key="group.group_id"
            :class="['knowledge-panel__item', {
              'knowledge-panel__item--active': index === selectedKnowledgeIndex
            }]"
            @click="selectKnowledge(group)"
            @mouseenter="selectedKnowledgeIndex = index"
          >
            <BookOpen :size="18" class="knowledge-panel__item-icon" />
            <div class="knowledge-panel__item-info">
              <div class="knowledge-panel__item-name">{{ group.group_name }}</div>
              <div v-if="group.description" class="knowledge-panel__item-desc">{{ group.description }}</div>
            </div>
            <span class="knowledge-panel__item-count">{{ group.doc_count }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 上下文窗口能量条 -->
    <TokensBar
      v-if="showTokensBar && tokensBarAgentName"
      :agent-name="tokensBarAgentName"
      :tokens="tokensBarValue"
    />
    <!-- 无智能体配置时的提示 -->
    <div v-else-if="showTokensBar" class="ia-no-agent-tip">
      <span>暂无配置智能体</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';
import {
  ArrowUp,
  Plus,
  X,
  XCircle,
  FileText,
  User,
  Users,
  BookOpen,
  MoreHorizontal,
} from '@lucide/vue';
import { ElMessage, type UploadFile } from 'element-plus';
import { uploadApi, agentsApi, agentGroupsApi, knowledgeApi } from '@xyxandwxx/api-gateway/api';
import { type KnowledgeGroup } from '@xyxandwxx/api-gateway';
import { useUserStore } from '../../stores/user.js';
import type { DocumentInfo } from '@xyxandwxx/api-gateway';
import type { ExtraAgentData } from '../../datastructs/index.js';
import TokensBar from '../common/TokensBar.vue';

interface Props {
  isConnected: boolean;
  isLoading: boolean;
  connectionError?: string | null;
  /** 主题：dark（默认）/ light */
  theme?: 'dark' | 'light';
  /** 是否显示当前聊天智能体/组信息 */
  showAgentInfo?: boolean;
  /** 是否启用文件上传功能 */
  isEnableFile?: boolean;
  /** 是否启用知识库选择功能 */
  input_isEnableKnowledge?: boolean;
  /** 自定义占位符文本 */
  placeholder?: string;
  /** 是否显示上下文窗口能量条 */
  showTokensBar?: boolean;
  /** 当前智能体名称（用于能量条显示） */
  currentAgentName?: string;
  /** 各智能体的 token 数量映射 */
  agentTokens?: Record<string, number>;
  /** 水平对齐方式：Left（左对齐）、Center（居中）、Right（右对齐）、Full（填充） */
  horizontalAlignment?: 'Left' | 'Center' | 'Right' | 'Full';
  /** 边距，格式 '左 右'，如 '10px 10px'，分别表示距离左边和右边的距离 */
  margin?: string;
  /** 输入框宽度，如 '600px'、'80%' */
  inputWidth?: string;
  /** 外部传入的智能体数据，有值时跳过后端请求直接使用 */
  inputAgentsData?: ExtraAgentData[];
}

const props = withDefaults(defineProps<Props>(), {
  theme: 'dark',
  showAgentInfo: false,
  isEnableFile: true,
  input_isEnableKnowledge: true,
  placeholder: '',
  showTokensBar: false,
  currentAgentName: '',
  agentTokens: () => ({}),
  horizontalAlignment: 'Full',
  margin: '',
  inputWidth: '',
  inputAgentsData: () => []
});

const emit = defineEmits<{
  send: [message: string, documents: DocumentInfo[], mention?: { type: 'agent' | 'group'; name: string }, knowledgeIds?: string[]];
  terminate: [];
}>();

const userStore = useUserStore();
const inputMessage = ref('');
const uploadedFiles = ref<Array<{ name: string; size: number; file: File }>>([]);
const uploading = ref(false);

/** 能量条显示的智能体名称（优先：输入框选择 > 单智能体 > 当前智能体 > 默认绑定） */
const tokensBarAgentName = computed(() => {
  // 优先使用用户在输入框中通过 @ 选择的智能体
  if (selectedMention.value) {
    return selectedMention.value.name;
  }
  // 单智能体模式下直接使用该智能体
  if (isSingleAgent.value && mentionItems.value.length > 0) {
    return mentionItems.value[0].agent;
  }
  // 其次使用父组件传入的当前智能体
  if (props.currentAgentName) {
    return props.currentAgentName;
  }
  // 最后使用默认绑定的智能体
  return boundAgent.value || '';
});

/** 能量条显示的 token 数量 */
const tokensBarValue = computed(() => {
  const name = tokensBarAgentName.value;
  return name ? (props.agentTokens[name] ?? 0) : 0;
});
const uploadRef = ref();
const textareaRef = ref<HTMLTextAreaElement>();

/**
 * 解析 margin 属性，返回 [左边距, 右边距]
 * 格式：'左 右'，如 '10px 20px'；只写一个值时左右相同
 */
const marginParts = computed(() => {
  if (!props.margin) return ['', ''];
  const parts = props.margin.trim().split(/\s+/);
  return [parts[0] || '', parts[1] || parts[0] || ''];
});

/**
 * 输入框容器的布局样式，根据 horizontalAlignment / margin / inputWidth 计算
 * 仅作用于带边框的 .input-container 区域
 */
const containerStyle = computed(() => {
  const [marginLeft, marginRight] = marginParts.value;
  const width = props.inputWidth;

  switch (props.horizontalAlignment) {
    case 'Left':
      // 左对齐：锚定左边距离，设置输入框宽度
      return {
        alignSelf: 'flex-start',
        ...(marginLeft ? { marginLeft } : {}),
        ...(width ? { width } : {}),
      };
    case 'Center':
      // 居中：仅根据 inputWidth 锚定输入框宽度，不考虑 margin
      return {
        alignSelf: 'center',
        ...(width ? { width } : {}),
      };
    case 'Right':
      // 右对齐：锚定右边距离，设置输入框宽度
      return {
        alignSelf: 'flex-end',
        ...(marginRight ? { marginRight } : {}),
        ...(width ? { width } : {}),
      };
    case 'Full':
    default:
      // 填充：仅根据 margin 进行布局
      return {
        ...(marginLeft ? { marginLeft } : {}),
        ...(marginRight ? { marginRight } : {}),
      };
  }
});

// 当前用户绑定的智能体
const boundAgent = computed(() => userStore.user?.agent || null);

// 当前用户绑定的类型（agent 或 group）
const boundAgentType = computed(() => userStore.user?.agentType || 'agent');

// 获取完整的 placeholder 文本
const fullPlaceholderText = computed(() => {
  if (props.placeholder) {
    return props.placeholder;
  }
  if (boundAgent.value) {
    const typeLabel = boundAgentType.value === 'group' ? '智能体组' : '智能体';
    return `输入消息... (默认发送给${typeLabel}: ${boundAgent.value})`;
  }
  return '输入消息... (请使用 @ 指定智能体)';
});

// 输入框占位符提示
const inputPlaceholder = computed(() => {
  return fullPlaceholderText.value;
});

// Mention 相关状态（统一使用 ExtraAgentData 数据结构）
const mentionItems = ref<ExtraAgentData[]>([]);
const showMentionPanel = ref(false);
const mentionQuery = ref('');
const mentionStartIndex = ref(-1);
const selectedMentionIndex = ref(0);
const selectedMention = ref<{ type: 'agent' | 'group'; name: string } | null>(null);
const mentionPanelRef = ref<HTMLElement>();
const toolbarAgentRef = ref<HTMLElement>();
const toolbarKnowledgeRef = ref<HTMLElement>();
const toolbarMoreRef = ref<HTMLElement>();

// 知识库相关状态
const knowledgeGroups = ref<KnowledgeGroup[]>([]);
const selectedKnowledgeIds = ref<string[]>([]);
const showKnowledgePanel = ref(false);
const knowledgeQuery = ref('');
const knowledgeStartIndex = ref(-1);
const selectedKnowledgeIndex = ref(0);
const knowledgePanelRef = ref<HTMLElement>();

// 动态工具栏相关状态
const toolbarRef = ref<HTMLElement>();
const isCollapsed = ref(false);
const showMorePanel = ref(false);
let resizeObserver: ResizeObserver | null = null;

/** 智能体列表是否只有一个（用于判断是否启用选择功能） */
const isSingleAgent = computed(() => {
  return mentionItems.value.length === 1;
});

// 数据加载状态标记
/** 是否已从后端获取过智能体列表 */
const agentsFetched = ref(false);
/** 是否已从后端获取过知识库列表 */
const knowledgeFetched = ref(false);

// 最大文件大小：10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/**
 * 从后端加载智能体和智能体组列表
 * 条件：用户已登录、没有外部传入 inputAgentsData、且未获取过
 */
const fetchAgents = async () => {
  // 如果已有外部数据或已获取过，跳过
  if ((props.inputAgentsData && props.inputAgentsData.length > 0) || agentsFetched.value) {
    return;
  }
  // 检查用户是否已登录
  if (!userStore.isLoggedIn) {
    return;
  }

  agentsFetched.value = true;
  try {
    const [agentsRes, groupsRes] = await Promise.all([
      agentsApi.getAll(),
      agentGroupsApi.getAll(),
    ]);
    const items: ExtraAgentData[] = [];
    if (agentsRes.success && agentsRes.data) {
      items.push(...agentsRes.data.map(a => ({
        agent: a.name,
        agentType: 'agent' as const,
        describe: a.describe
      })));
    }
    if (groupsRes.success && groupsRes.data) {
      items.push(...groupsRes.data.map(g => ({
        agent: g.name,
        agentType: 'group' as const,
        describe: g.describe
      })));
    }
    mentionItems.value = items;
  } catch (error) {
    console.error('[InputArea] Failed to load agents/groups:', error);
  }
};

/**
 * 从后端加载知识库组列表
 * 条件：用户已登录、数据为空、且未获取过、且知识库功能已启用
 */
const fetchKnowledgeGroups = async () => {
  // 如果知识库功能被禁用，直接返回
  if (!props.input_isEnableKnowledge) {
    return;
  }
  // 如果已获取过或数据不为空，跳过
  if (knowledgeFetched.value || knowledgeGroups.value.length > 0) {
    return;
  }
  // 检查用户是否已登录
  if (!userStore.isLoggedIn) {
    return;
  }

  knowledgeFetched.value = true;
  try {
    const result = await knowledgeApi.listGroups();
    if (result.success && result.data?.groups) {
      knowledgeGroups.value = result.data.groups;
    }
  } catch (error) {
    console.error('[InputArea] Failed to load knowledge groups:', error);
  }
};

/**
 * 组件挂载时初始化
 * 如果用户已登录，直接预加载智能体列表和知识库组列表
 */
onMounted(async () => {
  // 如果有外部传入的智能体数据，直接使用
  if (props.inputAgentsData && props.inputAgentsData.length > 0) {
    mentionItems.value = [...props.inputAgentsData];
    agentsFetched.value = true;
  }

  // 用户已登录时，预加载数据
  if (userStore.isLoggedIn) {
    // 如果没有外部传入智能体数据，预加载智能体列表
    if (!props.inputAgentsData)
      fetchAgents();
    fetchKnowledgeGroups();
  }

  document.addEventListener('mousedown', handleClickOutside);

  // 初始化宽度检测
  initResizeObserver();
});

onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside);
  // 清理 ResizeObserver
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
});

/**
 * 初始化宽度检测
 * 使用 ResizeObserver 监测输入框容器宽度变化
 */
const initResizeObserver = () => {
  // 获取输入框容器（.input-container）
  const container = toolbarRef.value?.parentElement;
  if (!container) return;

  resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      checkToolbarWidth(entry.target as HTMLElement);
    }
  });

  resizeObserver.observe(container);
};

/**
 * 检测工具栏是否需要折叠
 * 比较工具栏实际宽度与容器宽度
 */
const checkToolbarWidth = (container: HTMLElement) => {
  if (!toolbarRef.value) return;

  const containerWidth = container.clientWidth;
  const toolbarChildren = toolbarRef.value.children;

  // 计算所有子元素的总宽度
  let totalWidth = 0;
  for (let i = 0; i < toolbarChildren.length; i++) {
    const child = toolbarChildren[i] as HTMLElement;
    totalWidth += child.offsetWidth;
  }

  // 如果总宽度超过容器宽度的 80%，则折叠
  const threshold = containerWidth * 0.8;
  const needCollapse = totalWidth > threshold;

  // 状态变化时重置更多面板
  if (isCollapsed.value !== needCollapse) {
    isCollapsed.value = needCollapse;
    showMorePanel.value = false;
  }
};

/**
 * 切换更多工具面板显示状态
 */
const toggleMorePanel = () => {
  showMorePanel.value = !showMorePanel.value;
  if (showMorePanel.value) {
    // 打开更多面板时关闭其他面板
    showMentionPanel.value = false;
    showKnowledgePanel.value = false;
  }
};

/**
 * 点击外部关闭 mention 面板、知识库面板和更多面板
 */
const handleClickOutside = (e: MouseEvent) => {
  // 点击区域是否在 mention 面板或工具栏智能体选择器内
  const isInMentionArea =
    (mentionPanelRef.value && mentionPanelRef.value.contains(e.target as Node)) ||
    (toolbarAgentRef.value && toolbarAgentRef.value.contains(e.target as Node));

  if (!isInMentionArea && textareaRef.value !== e.target) {
    showMentionPanel.value = false;
  }

  // 点击区域是否在知识库面板或工具栏知识库选择器内
  const isInKnowledgeArea =
    (knowledgePanelRef.value && knowledgePanelRef.value.contains(e.target as Node)) ||
    (toolbarKnowledgeRef.value && toolbarKnowledgeRef.value.contains(e.target as Node));

  if (!isInKnowledgeArea && textareaRef.value !== e.target) {
    showKnowledgePanel.value = false;
  }

  // 点击区域是否在更多面板或更多按钮内
  const isInMoreArea =
    (toolbarMoreRef.value && toolbarMoreRef.value.contains(e.target as Node));

  if (!isInMoreArea && textareaRef.value !== e.target) {
    showMorePanel.value = false;
  }
};

/**
 * 过滤 mention 列表
 */
const filteredItems = computed(() => {
  const query = mentionQuery.value.toLowerCase();
  return mentionItems.value
    .filter(
      (item) =>
        item.agent.toLowerCase().includes(query) ||
        (item.describe && item.describe.toLowerCase().includes(query))
    )
    .map((item) => ({ type: item.agentType, name: item.agent, describe: item.describe }));
});

/**
 * 过滤知识库列表
 */
const filteredKnowledgeGroups = computed(() => {
  const query = knowledgeQuery.value.toLowerCase();
  return knowledgeGroups.value.filter(
    (g) =>
      g.group_name.toLowerCase().includes(query) ||
      (g.description && g.description.toLowerCase().includes(query))
  );
});

/**
 * 自动调整 textarea 高度（纯 CSS 驱动，无需 JS 计算）
 * textarea 的 height: auto + fieldSizing: content 让浏览器自动撑高
 * max-height 限制上限，overflow-y: auto 负责到达上限后滚动
 */
const handleAutoResize = () => {
  handleInput();
};

/**
 * 处理输入变化，检测 @ 和 # 触发
 */
const handleInput = () => {
  nextTick(() => {
    const textarea = textareaRef.value;
    if (!textarea) return;

    const cursorPos = textarea.selectionStart || 0;
    const value = inputMessage.value;

    const textBeforeCursor = value.slice(0, cursorPos);

    // 检测 # 触发知识库选择（仅在启用知识库功能时）
    if (props.input_isEnableKnowledge) {
      const lastHashIndex = textBeforeCursor.lastIndexOf('#');
      if (lastHashIndex !== -1) {
        const textAfterHash = textBeforeCursor.slice(lastHashIndex + 1);
        if (!textAfterHash.includes(' ') && !textAfterHash.includes('\n')) {
          knowledgeQuery.value = textAfterHash;
          knowledgeStartIndex.value = lastHashIndex;
          showKnowledgePanel.value = true;
          selectedKnowledgeIndex.value = 0;
          showMentionPanel.value = false;
          // 按需加载知识库列表（仅首次，数据为空时）
          fetchKnowledgeGroups();
          return;
        }
      }
    }

    // 检测 @ 触发智能体选择（仅在多智能体模式下）
    if (!isSingleAgent.value) {
      const lastAtIndex = textBeforeCursor.lastIndexOf('@');
      if (lastAtIndex !== -1) {
        const textAfterAt = textBeforeCursor.slice(lastAtIndex + 1);
        if (!textAfterAt.includes(' ') && !textAfterAt.includes('\n')) {
          // 不要清除已选择的智能体，只显示面板供用户重新选择
          mentionQuery.value = textAfterAt;
          mentionStartIndex.value = lastAtIndex;
          showMentionPanel.value = true;
          selectedMentionIndex.value = 0;
          showKnowledgePanel.value = false;
          // 按需加载智能体列表（仅首次，无外部数据时）
          fetchAgents();
          return;
        }
      }
    }

    showMentionPanel.value = false;
    mentionQuery.value = '';
    mentionStartIndex.value = -1;
    showKnowledgePanel.value = false;
    knowledgeQuery.value = '';
    knowledgeStartIndex.value = -1;
  });
};

/**
 * 选择 mention
 * @param item 选择的智能体/组
 * @param fromToolbar 是否从工具栏点击（非 @ 触发）
 */
const selectMention = (item: { type: 'agent' | 'group'; name: string }, fromToolbar = false) => {
  // 从工具栏点击时，直接设置选择，不需要处理输入框内容
  if (fromToolbar) {
    selectedMention.value = { type: item.type, name: item.name };
    showMentionPanel.value = false;
    mentionQuery.value = '';
    mentionStartIndex.value = -1;
    textareaRef.value?.focus();
    return;
  }

  // 从 @ 触发的选择
  if (mentionStartIndex.value === -1) return;
  const before = inputMessage.value.slice(0, mentionStartIndex.value);
  const after = inputMessage.value.slice(mentionStartIndex.value + 1 + mentionQuery.value.length);
  inputMessage.value = before + after;
  selectedMention.value = { type: item.type, name: item.name };
  showMentionPanel.value = false;
  mentionQuery.value = '';
  mentionStartIndex.value = -1;

  nextTick(() => {
    const textarea = textareaRef.value;
    if (textarea) {
      const newCursorPos = before.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
      textarea.focus();
    }
  });
};

/**
 * 移除 mention
 */
const removeMention = () => {
  selectedMention.value = null;
};

/**
 * 切换智能体面板显示状态
 * 点击工具栏按钮时调用，同时触发数据加载
 */
const toggleMentionPanel = () => {
  showMentionPanel.value = !showMentionPanel.value;
  if (showMentionPanel.value) {
    // 打开面板时确保数据已加载
    fetchAgents();
  }
};

/**
 * 切换知识库面板显示状态
 * 点击工具栏按钮时调用，同时触发数据加载
 */
const toggleKnowledgePanel = () => {
  showKnowledgePanel.value = !showKnowledgePanel.value;
  if (showKnowledgePanel.value) {
    // 打开面板时确保数据已加载
    fetchKnowledgeGroups();
  }
};

/**
 * 选择知识库（单选，选中后立即关闭面板）
 */
const selectKnowledge = (group: KnowledgeGroup) => {
  // 避免重复选择
  if (!selectedKnowledgeIds.value.includes(group.group_id)) {
    selectedKnowledgeIds.value.push(group.group_id);
  }

  // 移除输入中的 #query
  if (knowledgeStartIndex.value !== -1) {
    const before = inputMessage.value.slice(0, knowledgeStartIndex.value);
    const after = inputMessage.value.slice(knowledgeStartIndex.value + 1 + knowledgeQuery.value.length);
    inputMessage.value = before + after;
  }
  showKnowledgePanel.value = false;
  knowledgeQuery.value = '';
  knowledgeStartIndex.value = -1;

  nextTick(() => {
    const textarea = textareaRef.value;
    if (textarea) {
      textarea.focus();
    }
  });
};

/**
 * 移除已选知识库
 */
const removeKnowledge = (id: string) => {
  const index = selectedKnowledgeIds.value.indexOf(id);
  if (index !== -1) {
    selectedKnowledgeIds.value.splice(index, 1);
  }
};

/**
 * 键盘导航 mention 面板和知识库面板
 */
const handleKeyDown = (e: KeyboardEvent) => {
  // 知识库面板键盘导航
  if (showKnowledgePanel.value && filteredKnowledgeGroups.value.length > 0) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedKnowledgeIndex.value = (selectedKnowledgeIndex.value + 1) % filteredKnowledgeGroups.value.length;
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedKnowledgeIndex.value = (selectedKnowledgeIndex.value - 1 + filteredKnowledgeGroups.value.length) % filteredKnowledgeGroups.value.length;
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      selectKnowledge(filteredKnowledgeGroups.value[selectedKnowledgeIndex.value]);
      return;
    }
    if (e.key === 'Escape') {
      showKnowledgePanel.value = false;
      return;
    }
  }

  // mention 面板键盘导航
  if (showMentionPanel.value && filteredItems.value.length > 0) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedMentionIndex.value = (selectedMentionIndex.value + 1) % filteredItems.value.length;
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedMentionIndex.value = (selectedMentionIndex.value - 1 + filteredItems.value.length) % filteredItems.value.length;
      return;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      selectMention(filteredItems.value[selectedMentionIndex.value]);
      return;
    }
    if (e.key === 'Escape') {
      showMentionPanel.value = false;
      return;
    }
  }

  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    handleSend();
  }
};

/**
 * 格式化文件大小
 */
const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
};

/**
 * 文件上传前的校验
 */
const beforeUpload = (file: File): boolean => {
  if (file.size > MAX_FILE_SIZE) {
    ElMessage.error(`文件 ${file.name} 大小超过 10MB 限制`);
    return false;
  }
  return true;
};

/**
 * 处理文件选择
 */
const handleFileChange = (file: UploadFile) => {
  if (!file.raw) return;

  // 检查文件大小
  if (file.raw.size > MAX_FILE_SIZE) {
    ElMessage.error(`文件 ${file.name} 大小超过 10MB 限制`);
    return;
  }

  // 添加到上传列表
  uploadedFiles.value.push({
    name: file.name,
    size: file.raw.size,
    file: file.raw
  });
};

/**
 * 移除文件
 */
const removeFile = (index: number) => {
  uploadedFiles.value.splice(index, 1);
};

/**
 * 发送消息
 */
const handleSend = async () => {
  if (!inputMessage.value.trim() && uploadedFiles.value.length === 0) return;

  // 检查是否指定了智能体（通过 @ 或用户绑定）
  const mention = selectedMention.value;
  
  // 单智能体模式下自动使用该智能体
  let targetMention: { type: 'agent' | 'group'; name: string } | undefined;
  if (mention) {
    targetMention = { type: mention.type, name: mention.name };
  } else if (isSingleAgent.value && mentionItems.value.length > 0) {
    // 单智能体模式自动使用
    const singleAgent = mentionItems.value[0];
    targetMention = { type: singleAgent.agentType, name: singleAgent.agent };
  } else if (boundAgent.value) {
    targetMention = { type: 'agent' as const, name: boundAgent.value };
  } else {
    ElMessage.warning('请先 @ 指定智能体，或在设置中绑定默认智能体');
    return;
  }

  let documents: DocumentInfo[] = [];

  // 如果有文件，先上传
  if (uploadedFiles.value.length > 0) {
    uploading.value = true;
    try {
      const files = uploadedFiles.value.map(item => item.file);
      const result = await uploadApi.uploadFiles(files);

      if (result.success && result.data) {
        // 直接使用返回的 DocumentInfo 数组
        documents = result.data;
      } else {
        ElMessage.error('文件上传失败: ' + (result.message || '操作失败'));
        uploading.value = false;
        return;
      }
    } catch (error) {
      console.error('[InputArea] 文件上传失败:', error);
      ElMessage.error('文件上传失败: ' + (error instanceof Error ? error.message : String(error)));
      uploading.value = false;
      return;
    } finally {
      uploading.value = false;
    }
  }

  // 发送消息
  emit('send', inputMessage.value, documents, targetMention, selectedKnowledgeIds.value.length > 0 ? [...selectedKnowledgeIds.value] : undefined);

  // 清空输入框和文件列表，保留 mention（和 desktop 一致）
  inputMessage.value = '';
  uploadedFiles.value = [];
  // selectedMention.value = null; // 不清除 mention，保持选中状态
};

const handleTerminate = () => {
  emit('terminate');
};

// 暴露属性给父组件
defineExpose({
  placeholder: fullPlaceholderText
});
</script>

<style scoped>
/* ==================== 暗色主题 ==================== */
.input-area.input-area--dark {
  --ia-bg: #0E1117;
  --ia-border: rgba(255, 255, 255, 0.1);
  --ia-text: #c9d1d9;
  --ia-text-secondary: #8b949e;
  --ia-panel-bg: #1a1a2e;
  --ia-panel-border: #2d2d44;
  --ia-panel-text: #e2e2f0;
  --ia-panel-text-secondary: #6b6b8a;
  --ia-panel-hover: rgba(99, 102, 241, 0.15);
  --ia-input-bg: linear-gradient(135deg, #1a1a2e 0%, #0E1117 100%);
}

/* ==================== 亮色主题 ==================== */
.input-area.input-area--light {
  --ia-bg: #ffffff;
  --ia-border: #e5e7eb;
  --ia-text: #1f2937;
  --ia-text-secondary: #6b7280;
  --ia-panel-bg: #ffffff;
  --ia-panel-border: #e5e7eb;
  --ia-panel-text: #1f2937;
  --ia-panel-text-secondary: #9ca3af;
  --ia-panel-hover: rgba(99, 102, 241, 0.1);
  --ia-input-bg: linear-gradient(135deg, #f9fafb 0%, #ffffff 100%);
}

.input-area {
  padding: 20px 10px 20px 20px;
  display: flex;
  gap: 12px;
  flex-direction: column;
  background-color: var(--ia-bg);
  position: relative;
}

.error-banner {
  margin-bottom: 8px;
}

.mention-tag-wrapper {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 4px;
}

.knowledge-tag-wrapper {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 4px;
}

.knowledge-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 4px 12px;
  border-radius: 9999px;
  border: 1px solid;
  font-weight: 500;
  background-color: rgba(16, 185, 129, 0.1);
  color: #10b981;
  border-color: rgba(16, 185, 129, 0.2);
}

.knowledge-tag__icon {
  font-size: 14px;
}

.knowledge-tag__close {
  background: none;
  border: none;
  padding: 0;
  margin: 0;
  cursor: pointer;
  color: inherit;
  opacity: 0.7;
  display: flex;
  align-items: center;
  font-size: 14px;
  transition: opacity 0.2s;
}

.knowledge-tag__close:hover {
  opacity: 1;
}

.knowledge-panel {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 20px;
  width: 320px;
  max-height: 320px;
  background-color: var(--ia-panel-bg);
  border: 1px solid var(--ia-panel-border);
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  z-index: 50;
  display: flex;
  flex-direction: column;
}

.knowledge-panel__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  border-bottom: 1px solid var(--ia-panel-border);
  font-size: 13px;
  font-weight: 500;
  color: var(--ia-panel-text);
}

.knowledge-panel__count {
  font-size: 11px;
  color: #10b981;
}

.knowledge-panel__empty {
  padding: 16px;
  color: var(--ia-panel-text-secondary);
  font-size: 13px;
  text-align: center;
}

.knowledge-panel__list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 0;
}

.knowledge-panel__item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  cursor: pointer;
  transition: background-color 0.15s;
}

.knowledge-panel__item:hover,
.knowledge-panel__item--active {
  background-color: rgba(16, 185, 129, 0.1);
}

.knowledge-panel__item-icon {
  font-size: 18px;
  color: #34d399;
  flex-shrink: 0;
}

.knowledge-panel__item-info {
  flex: 1;
  min-width: 0;
}

.knowledge-panel__item-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--ia-panel-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.knowledge-panel__item-desc {
  font-size: 11px;
  color: var(--ia-panel-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.knowledge-panel__item-count {
  font-size: 11px;
  color: var(--ia-panel-text-secondary);
  flex-shrink: 0;
}

.mention-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 4px 12px;
  border-radius: 9999px;
  border: 1px solid;
  font-weight: 500;
}

.mention-tag--agent {
  background-color: rgba(99, 102, 241, 0.1);
  color: #6366f1;
  border-color: rgba(99, 102, 241, 0.2);
}

.mention-tag--group {
  background-color: rgba(16, 185, 129, 0.1);
  color: #10b981;
  border-color: rgba(16, 185, 129, 0.2);
}

.mention-tag--bound {
  background-color: rgba(245, 158, 11, 0.1);
  color: #f59e0b;
  border-color: rgba(245, 158, 11, 0.2);
}

.mention-tag__label {
  font-size: 10px;
  opacity: 0.7;
  margin-left: 2px;
}

.mention-tag__icon {
  font-size: 14px;
}

.mention-tag__close {
  background: none;
  border: none;
  padding: 0;
  margin: 0;
  cursor: pointer;
  color: inherit;
  opacity: 0.7;
  display: flex;
  align-items: center;
  font-size: 14px;
  transition: opacity 0.2s;
}

.mention-tag__close:hover {
  opacity: 1;
}

.uploaded-files {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px;
  background-color: var(--ia-panel-bg);
  border-radius: 8px;
}

.file-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  line-height: 1;
  vertical-align: middle;
}

/* 确保 el-tag 内部元素对齐 */
.file-tag :deep(.el-tag__content) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.file-tag :deep(.el-tag__close) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: 2px;
}

.file-size {
  color: var(--ia-text-secondary);
  font-size: 12px;
  margin-left: 4px;
}

.mention-panel {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 20px;
  width: 288px;
  max-height: 260px;
  overflow-y: auto;
  background-color: var(--ia-panel-bg);
  border: 1px solid var(--ia-panel-border);
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  z-index: 50;
}

.mention-empty {
  padding: 12px 16px;
  color: var(--ia-panel-text-secondary);
  font-size: 13px;
}

.mention-list {
  padding: 6px 0;
}

.mention-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  cursor: pointer;
  transition: background-color 0.15s;
}

.mention-item:hover,
.mention-item--active {
  background-color: rgba(99, 102, 241, 0.15);
}

.mention-item__icon {
  font-size: 18px;
  color: #818cf8;
  flex-shrink: 0;
}

.mention-item__info {
  flex: 1;
  min-width: 0;
}

.mention-item__name {
  font-size: 13px;
  font-weight: 500;
  color: var(--ia-panel-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mention-item__desc {
  font-size: 11px;
  color: var(--ia-panel-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mention-type-badge {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: 500;
  flex-shrink: 0;
}

.mention-type-badge--agent {
  background-color: rgba(99, 102, 241, 0.15);
  color: #818cf8;
}

.mention-type-badge--group {
  background-color: rgba(16, 185, 129, 0.15);
  color: #34d399;
}

/* ==================== 聊天目标信息栏 ==================== */
.agent-info-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
  font-size: 13px;
  color: var(--ia-text-secondary);
}

.agent-info-bar__icon {
  color: #818cf8;
  flex-shrink: 0;
}

.agent-info-bar__name {
  font-weight: 500;
  color: var(--ia-text);
}

.agent-info-bar__type {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 4px;
  background-color: rgba(99, 102, 241, 0.12);
  color: #818cf8;
}

.agent-info-bar__close {
  background: none;
  border: none;
  padding: 0;
  margin: 0;
  cursor: pointer;
  color: var(--ia-text-secondary);
  opacity: 0.6;
  display: flex;
  align-items: center;
  transition: opacity 0.2s;
  margin-left: 4px;
}

.agent-info-bar__close:hover {
  opacity: 1;
}

/* ==================== 输入框容器 ==================== */
.input-container {
  display: flex;
  flex-direction: column;
  min-height: 50px;
  max-height: 200px;
  border-radius: 16px;
  border: 2px solid var(--ia-panel-border);
  background: var(--ia-input-bg);
  box-shadow:
    0 4px 6px rgba(0, 0, 0, 0.08),
    0 2px 4px rgba(0, 0, 0, 0.04),
    inset 0 1px 0 rgba(255, 255, 255, 0.15);
  transition: all 0.3s ease;
  overflow: hidden;
}

.input-container:hover {
  border-color: var(--el-color-primary-light-5);
  box-shadow:
    0 8px 12px rgba(0, 0, 0, 0.12),
    0 4px 6px rgba(0, 0, 0, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

.input-container:focus-within {
  border-color: var(--el-color-primary);
  box-shadow:
    0 0 0 3px var(--el-color-primary-light-8),
    0 8px 16px rgba(64, 158, 255, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

/* ==================== 文本输入区域 ==================== */
.input-textarea {
  flex: 1;
  width: 100%;
  min-height: 30px;
  max-height: 170px;
  padding: 10px 16px 2px;
  border: none;
  outline: none;
  background: transparent;
  resize: none;
  font-size: 15px;
  line-height: 1.5;
  color: var(--ia-text);
  font-family: inherit;
  overflow-y: auto;
  field-sizing: content;
}

.input-textarea::placeholder {
  color: var(--ia-text-secondary);
  font-size: 14px;
}

.input-textarea:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* ==================== 底部图标行 ==================== */
.input-toolbar {
  display: flex;
  align-items: center;
  height: 28px;
  margin: 3px;
  flex-shrink: 0;
  position: relative;
}

/* ==================== 工具栏智能体选择器 ==================== */
.toolbar-agent-selector {
  position: relative;
  margin-right: 4px;
}

.toolbar-agent-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 12px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 11px;
  background: transparent;
  color: var(--ia-text-secondary);
  height: 24px;
}

.toolbar-agent-btn:hover {
  background: rgba(99, 102, 241, 0.1);
  border-color: rgba(99, 102, 241, 0.2);
}

.toolbar-agent-btn--selected {
  background: rgba(99, 102, 241, 0.1);
  border-color: rgba(99, 102, 241, 0.2);
  color: #818cf8;
}

.toolbar-agent-btn--bound {
  background: rgba(245, 158, 11, 0.1);
  border-color: rgba(245, 158, 11, 0.2);
  color: #f59e0b;
}

.toolbar-agent-btn--empty {
  background: var(--ia-panel-bg);
  border-color: var(--ia-panel-border);
  color: var(--ia-text-secondary);
}

.toolbar-agent-btn--single {
  background: transparent;
  border-color: transparent;
  color: var(--ia-text-secondary);
  cursor: default;
}

.toolbar-agent-name {
  max-width: 80px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.toolbar-agent-type {
  font-size: 9px;
  opacity: 0.7;
  padding: 0 4px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.1);
}

.toolbar-agent-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: none;
  padding: 0;
  margin-left: 2px;
  cursor: pointer;
  color: inherit;
  opacity: 0.6;
  transition: opacity 0.2s;
}

.toolbar-agent-remove:hover {
  opacity: 1;
}

/* Mention 面板（工具栏模式） */
.mention-panel--toolbar {
  position: absolute;
  bottom: calc(100% + 4px);
  left: 0;
  width: 288px;
}

/* ==================== 工具栏知识库选择器 ==================== */
.toolbar-knowledge-selector {
  position: relative;
  margin-left: 2px;
}

.toolbar-knowledge-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
  padding: 0;
  background: transparent;
  color: var(--ia-text-secondary);
}

.toolbar-knowledge-btn:hover {
  background: rgba(16, 185, 129, 0.15);
  color: #10b981;
}

.toolbar-knowledge-btn--selected {
  background: rgba(16, 185, 129, 0.1);
  color: #10b981;
}

.toolbar-knowledge-count {
  font-size: 10px;
  font-weight: 600;
  margin-left: 2px;
}

/* 知识库面板（工具栏模式） */
.knowledge-panel--toolbar {
  position: absolute;
  bottom: calc(100% + 4px);
  left: 0;
  width: 320px;
}

/* ==================== 更多工具面板 ==================== */
.toolbar-more-selector {
  position: relative;
}

.toolbar-btn--more {
  width: 28px;
  height: 28px;
}

.more-panel {
  position: absolute;
  bottom: calc(100% + 4px);
  left: 50%;
  transform: translateX(-50%);
  min-width: 140px;
  background-color: var(--ia-panel-bg);
  border: 1px solid var(--ia-panel-border);
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  z-index: 50;
  padding: 4px 0;
  display: flex;
  flex-direction: column;
}

.more-panel__item {
  display: block;
}

.more-panel__btn {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 14px;
  border: none;
  background: transparent;
  color: var(--ia-panel-text);
  font-size: 13px;
  cursor: pointer;
  transition: background-color 0.15s;
  text-align: left;
}

.more-panel__btn:hover:not(:disabled) {
  background-color: var(--ia-panel-hover);
}

.more-panel__btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.upload-trigger {
  display: inline-flex;
}

.toolbar-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
  padding: 0;
  background: transparent;
  color: var(--ia-text-secondary);
}

.toolbar-btn--send,
.toolbar-btn--stop {
  margin-left: auto;
}

.toolbar-btn:hover:not(:disabled) {
  background: rgba(99, 102, 241, 0.15);
  color: #818cf8;
}

.toolbar-btn:active:not(:disabled) {
  transform: scale(0.92);
}

.toolbar-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.toolbar-btn--send {
  width: 24px;
  height: 24px;
  background: var(--el-color-primary);
  color: #fff;
}

.toolbar-btn--send:hover:not(:disabled) {
  background: var(--el-color-primary-light-3);
  color: #fff;
  box-shadow: 0 2px 8px rgba(64, 158, 255, 0.4);
}

.toolbar-btn--stop {
  background: var(--el-color-danger);
  color: #fff;
}

.toolbar-btn--stop:hover:not(:disabled) {
  background: var(--el-color-danger-light-3);
  color: #fff;
  box-shadow: 0 2px 8px rgba(245, 108, 108, 0.4);
}

/* 无智能体配置提示 */
.ia-no-agent-tip {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 0;
  font-size: 12px;
  color: var(--ia-text-muted, #656d76);
}
</style>
