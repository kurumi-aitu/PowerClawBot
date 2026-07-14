<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { A2UIChatLayout, useChatStore } from '@xyxandwxx/agent-chat';
import Sidebar from '../components/Sidebar.vue';

const router = useRouter();
const chatStore = useChatStore();
const sidebarRef = ref<InstanceType<typeof Sidebar> | null>(null);

// 布局配置参数
const horizontalAlignment = ref<'Left' | 'Center' | 'Right' | 'Full'>('Full');
const margin = ref('10px 10px');
const inputWidth = ref('');

// 注册 Token 过期/无效回调，跳转登录页
chatStore.setOnTokenExpired((code, message) => {
  console.log('Token 过期或无效，跳转登录页', code, message);
  router.push({ name: 'Login' });
});

// 新建会话
const handleNewSession = async () => {
  await chatStore.newSession();
  sidebarRef.value?.loadSessions();
};

// 切换会话
const handleSwitchSession = async (sessionId: string) => {
  await chatStore.changeSession(sessionId);
};
</script>

<template>
  <div class="chat-page">
    <!-- 侧边栏 -->
    <Sidebar
      ref="sidebarRef"
      v-model:horizontal-alignment="horizontalAlignment"
      v-model:margin="margin"
      v-model:input-width="inputWidth"
      @new-session="handleNewSession"
      @switch-session="handleSwitchSession"
    />

    <!-- 主内容区 -->
    <div class="main-content">
      <!-- 聊天布局 -->
      <div class="chat-content">
        <A2UIChatLayout theme="dark"
        :show-agent-info="true"
        :is-enable-file="true"
        :show-tokens-bar="true"
        :input_is-enable-knowledge="false"
        placeholder="请输入需要查询的问题"
        :input-area-horizontal-alignment="horizontalAlignment"
        :input-area-margin="margin"
        :input-width="inputWidth"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.chat-page {
  display: flex;
  height: 100vh;
  background-color: #1a1a1a;
}

.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.chat-content {
  flex: 1;
  overflow: hidden;
}
</style>
