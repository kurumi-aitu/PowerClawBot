<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { SampleChatLayout, useChatStore, getTokenStorageConfig } from '@xyxandwxx/agent-chat';
import { Plus } from '@element-plus/icons-vue';

const router = useRouter();
const chatStore = useChatStore();

// 布局配置参数
const horizontalAlignment = ref<'Left' | 'Center' | 'Right' | 'Full'>('Full');
const margin = ref('10px 10px');
const inputWidth = ref('');

const alignmentOptions = [
  { label: 'Full（填充）', value: 'Full' },
  { label: 'Left（左对齐）', value: 'Left' },
  { label: 'Center（居中）', value: 'Center' },
  { label: 'Right（右对齐）', value: 'Right' },
];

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
        <!-- 布局配置 -->
        <div class="toolbar__config">
          <span class="config-label">对齐方式</span>
          <el-select v-model="horizontalAlignment" style="width: 140px;">
            <el-option
              v-for="opt in alignmentOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
          <span class="config-label">Margin</span>
          <el-input v-model="margin" placeholder="如 10px 20px" style="width: 150px;" clearable />
          <span class="config-label">InputWidth</span>
          <el-input v-model="inputWidth" placeholder="如 600px / 80%" style="width: 140px;" clearable />
        </div>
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
      :input-area-horizontal-alignment="horizontalAlignment"
      :input-area-margin="margin"
      :input-width="inputWidth"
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

.toolbar__left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.toolbar__config {
  display: flex;
  align-items: center;
  gap: 8px;
}

.config-label {
  font-size: 12px;
  color: #aaa;
  white-space: nowrap;
}

.chat-content {
  flex: 1;
  overflow: hidden;
}
</style>
