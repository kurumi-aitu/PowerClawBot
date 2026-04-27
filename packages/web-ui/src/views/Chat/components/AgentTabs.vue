<template>
  <div class="agent-tabs">
    <!-- 群聊按钮 -->
    <button
      class="tab-btn group-chat-btn"
      :class="{ active: currentAgent === 'group-chat' }"
      @click="$emit('select-agent', 'group-chat')"
      :title="t('chat.group_chat')"
    >
      <div class="tab-avatar group-chat-avatar">
        <el-icon><UserFilled /></el-icon>
      </div>
    </button>

    <!-- 分隔线 -->
    <div v-if="hasAgents" class="divider" />

    <!-- 独立智能体 -->
    <button
      v-for="agent in standaloneAgents"
      :key="agent.name"
      class="tab-btn"
      :class="{ active: currentAgent === agent.name }"
      @click="$emit('select-agent', agent.name)"
      :title="agent.name"
    >
      <div class="tab-avatar-wrapper"
        :class="{ 'is-active': currentAgent === agent.name }"
      >
        <AgentAvatar
          :agent-name="agent.name"
          size="medium"
        />
      </div>
    </button>

    <!-- 智能体组 -->
    <div
      v-for="group in activeGroups"
      :key="group.name"
      class="group-wrapper"
      :class="{ expanded: isGroupExpanded(group) }"
    >
      <!-- 组头像 -->
      <button
        class="tab-btn"
        :class="{ active: currentAgent === group.name }"
        @click="handleGroupClick(group)"
        :title="group.name"
      >
        <div class="tab-avatar-wrapper"
          :class="{ 'is-active': currentAgent === group.name }"
        >
          <AgentAvatar
            :agent-name="group.name"
            size="medium"
            is-group
          />
        </div>
      </button>

      <!-- 组成员 -->
      <template v-if="isGroupExpanded(group)">
        <button
          v-for="memberName in group.members"
          :key="memberName"
          class="tab-btn member-btn"
          :class="{ active: currentAgent === memberName }"
          @click="$emit('select-agent', memberName)"
          :title="memberName"
        >
          <div class="tab-avatar-wrapper"
            :class="{ 'is-active': currentAgent === memberName }"
          >
            <AgentAvatar
              :agent-name="memberName"
              size="medium"
            />
          </div>
        </button>
      </template>
    </div>

    <!-- 邀请按钮 -->
    <button
      class="tab-btn invite-btn"
      @click="$emit('invite-agent')"
      :title="t('chat.invite_agent')"
    >
      <div class="tab-avatar invite-avatar">
        <el-icon><Plus /></el-icon>
      </div>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { UserFilled, Plus } from '@element-plus/icons-vue';
import type { AgentGroup } from '@xyxandwxx/common';
import AgentAvatar from './AgentAvatar.vue';
import type { Agent } from '@xyxandwxx/api-gateway';

interface Props {
  agents: Agent[];
  groups: AgentGroup[];
  currentAgent: string;
  entryAgentName?: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  (e: 'select-agent', agentName: string): void;
  (e: 'invite-agent'): void;
}>();

const { t } = useI18n();

// 所有组名和组成员
const allGroupNames = computed(() => {
  const set = new Set<string>();
  for (const g of props.groups) {
    set.add(g.name);
  }
  return set;
});

const allGroupMembers = computed(() => {
  const set = new Set<string>();
  for (const g of props.groups) {
    for (const m of g.members) {
      set.add(m);
    }
  }
  return set;
});

// 独立智能体（既不是组名也不是组成员）
const standaloneAgents = computed(() => {
  return props.agents.filter(
    (a) => !allGroupNames.value.has(a.name) && !allGroupMembers.value.has(a.name)
  );
});

// 活跃组（有成员参与当前会话，或该组本身在 agents 中）
const activeGroups = computed(() => {
  return props.groups.filter((g) => {
    const hasMember = g.members.some((m) => props.agents.find((a) => a.name === m));
    const groupInAgents = props.agents.find((a) => a.name === g.name);
    return hasMember || groupInAgents;
  });
});

// 是否有智能体显示
const hasAgents = computed(() => {
  return standaloneAgents.value.length > 0 || activeGroups.value.length > 0;
});

// 判断组是否展开
const isGroupExpanded = (group: AgentGroup): boolean => {
  const isGroupActive = props.currentAgent === group.name;
  const isAnyMemberActive = group.members.includes(props.currentAgent);
  return isGroupActive || isAnyMemberActive;
};

// 处理组头像点击
const handleGroupClick = (group: AgentGroup) => {
  if (isGroupExpanded(group)) {
    // 已展开，点击收起
    emit('select-agent', 'group-chat');
  } else {
    // 未展开，点击展开并选中该组
    emit('select-agent', group.name);
  }
};

</script>

<style scoped>
.agent-tabs {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 8px 16px;
  flex-wrap: wrap;
}

.tab-btn {
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.tab-btn:hover {
  transform: scale(1.05);
}

.tab-avatar-wrapper {
  transition: all 0.2s ease;
  border-radius: 10px;
  padding: 2px;
}

.tab-avatar-wrapper.is-active {
  box-shadow: 0 0 0 2px var(--el-color-primary);
  transform: scale(1.1);
}

/* 群聊按钮 */
.group-chat-avatar {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background-color: var(--el-fill-color-dark);
  color: var(--el-text-color-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  transition: all 0.2s ease;
}

.group-chat-btn.active .group-chat-avatar,
.group-chat-btn:hover .group-chat-avatar {
  background-color: var(--el-color-primary);
  color: #fff;
}

.group-chat-btn.active .group-chat-avatar {
  transform: scale(1.1);
  box-shadow: 0 0 0 2px var(--el-color-primary-light-5);
}

/* 分隔线 */
.divider {
  width: 1px;
  height: 32px;
  background-color: var(--el-border-color);
}

/* 智能体组容器 */
.group-wrapper {
  display: flex;
  align-items: center;
  gap: 6px;
  transition: all 0.2s ease;
}

.group-wrapper.expanded {
  padding: 4px 8px;
  border: 2px solid #f59e0b;
  border-radius: 14px;
  background-color: rgba(245, 158, 11, 0.05);
}

/* 成员按钮 */
.member-btn {
  margin-left: 2px;
}

/* 邀请按钮 */
.invite-avatar {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background-color: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  border: 2px dashed var(--el-border-color);
  transition: all 0.2s ease;
}

.invite-btn:hover .invite-avatar {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
}
</style>
