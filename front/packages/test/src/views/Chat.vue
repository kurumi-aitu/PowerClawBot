<script setup lang="ts">
import { useRouter } from 'vue-router';
import { SampleChatLayout, useChatStore, getTokenStorageConfig } from '@xyxandwxx/agent-chat';
import { Plus } from '@element-plus/icons-vue';

const router = useRouter();
const chatStore = useChatStore();

// 注册 Token 过期/无效回调，跳转登录页
chatStore.setOnTokenExpired((code, message) => {
  const { accessTokenKey, userInfoKey } = getTokenStorageConfig();
  localStorage.removeItem(accessTokenKey);
  localStorage.removeItem(userInfoKey);
  console.log('Token 过期或无效，跳转登录页', code, message);
  router.push({ name: 'Login' });
});

// 新建会话
const handleNewSession = async () => {
  await chatStore.newSession();
};
</script>

<template>
  <div class="chat-page">
    <!-- 顶部工具条 -->
    <div class="toolbar">
      <div class="toolbar__left">
        <h2 class="toolbar__title">聊天</h2>
      </div>
      <div class="toolbar__right">
        <el-button type="primary" :icon="Plus" @click="handleNewSession">
          新建会话
        </el-button>
      </div>
    </div>
    <!-- 聊天布局 -->
    <div class="chat-content">
      <SampleChatLayout theme="dark" 
      :show-agent-info="false"
      :is-enable-file="false"
      :show-tokens-bar="true"
      placeholder="请输入需要查询的问题"
      :default-querys="['帮我查询爱尔相关的企业', '帮我查询马桶相关的产品', '帮我查询锤子产品']"
      />
    </div>
  </div>
</template>

<style scoped>
.chat-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background-color: #1a1a1a;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  background-color: #242424;
  border-bottom: 1px solid #333;
}

.toolbar__title {
  margin: 0;
  font-size: 18px;
  font-weight: 500;
  color: #fff;
}

.chat-content {
  flex: 1;
  overflow: hidden;
}
</style>
