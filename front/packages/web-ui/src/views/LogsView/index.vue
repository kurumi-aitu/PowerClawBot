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

const logs = ref<string[]>([]);
let abortController: AbortController | null = null;

const clearLogs = () => {
  logs.value = [];
};

/**
 * 连接到日志流
 * 使用 fetch + ReadableStream 替代 EventSource
 */
const connectLogStream = async () => {
  abortController = new AbortController();
  const url = `/api/logs/stream`;

  // 从本地存储获取 token
  const token = localStorage.getItem('power_claw_access_token');

  try {
    const response = await fetch(url, {
      signal: abortController.signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });

    if (!response.ok) {
      console.error('[Logs] Failed to connect to log stream:', response.statusText);
      return;
    }

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();

    if (!reader) {
      console.error('[Logs] Response body is not readable');
      return;
    }

    // 读取 stream 数据
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        console.log('[Logs] Stream ended');
        break;
      }

      // 解码数据块
      buffer += decoder.decode(value, { stream: true });

      // 按行处理
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // 保留不完整的行

      for (const line of lines) {
        const message = line.trimEnd();
        if (message) {
          logs.value.push(message);
          if (logs.value.length > 1000) {
            logs.value.shift();
          }
        }
      }
    }
  } catch (error: any) {
    if (error.name === 'AbortError') {
      console.log('[Logs] Stream aborted');
    } else {
      console.error('[Logs] Stream error:', error);
    }
  }
};

onMounted(() => {
  connectLogStream();
});

onUnmounted(() => {
  abortController?.abort();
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
