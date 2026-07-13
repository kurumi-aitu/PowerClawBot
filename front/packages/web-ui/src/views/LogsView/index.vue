<template>
  <div class="logs-container">
    <div class="logs-header">
      <el-button type="danger" :icon="Delete" @click="clearLogs">
        清空日志
      </el-button>
    </div>
    <div class="logs-content">
      <pre>{{ logs.join('\n') }}</pre>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { Delete } from '@element-plus/icons-vue';
import { logsApi } from '../../api/index.js';

const logs = ref<string[]>([]);
let streamController: { abort: () => void } | null = null;

const clearLogs = () => {
  logs.value = [];
};

/**
 * 连接到日志流
 * 使用 api-gateway 封装的 logsApi
 */
const connectLogStream = () => {
  streamController = logsApi.stream({
    onMessage: (message: string) => {
      logs.value.push(message);
      if (logs.value.length > 1000) {
        logs.value.shift();
      }
    },
    onError: (error: Error) => {
      console.error('[Logs] Stream error:', error);
    },
    onClose: () => {
      console.log('[Logs] Stream closed');
    }
  });
};

onMounted(() => {
  connectLogStream();
});

onUnmounted(() => {
  streamController?.abort();
});
</script>

<style scoped>
.logs-container {
  padding: 20px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.logs-header {
  margin-bottom: 16px;
  display: flex;
  justify-content: flex-end;
}

.logs-content {
  flex: 1;
  min-height: 0;
  background-color: var(--el-fill-color-dark);
  color: var(--el-text-color-primary);
  padding: 15px;
  border-radius: 4px;
  height: 100%;
  overflow-y: auto;
  font-family: 'Courier New', monospace;
}

pre {
  margin: 0;
  white-space: pre-wrap;
}
</style>
