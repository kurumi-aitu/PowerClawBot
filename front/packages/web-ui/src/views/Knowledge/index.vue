<template>
    <div class="knowledge-container">
        <!-- 未配置提示 -->
        <el-empty
            v-if="!isConfigured && !loading"
            :description="t('knowledge.notConfigured')"
        >
            <template #image>
                <el-icon :size="60" class="empty-icon"><Warning /></el-icon>
            </template>
            <p class="configure-hint">{{ t('knowledge.configureHint') }}</p>
        </el-empty>

        <!-- 加载中 -->
        <div v-else-if="loading" class="loading-container">
            <el-skeleton :rows="3" animated />
        </div>

        <!-- iframe 嵌入 RAG 服务器 -->
        <iframe
            v-else-if="iframeUrl"
            :src="iframeUrl"
            class="knowledge-iframe"
            frameborder="0"
        />
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { Warning } from '@element-plus/icons-vue';
import { useUserStore } from '../../stores/index.js';
import { knowledgeApi } from '@xyxandwxx/agent-chat';

const { t } = useI18n();
const userStore = useUserStore();

// 状态
const loading = ref(false);
const isConfigured = ref(false);
const ragServerUrl = ref('');

// iframe URL
const iframeUrl = computed(() => {
    const token = userStore.token;
    if (!ragServerUrl.value || !token) return '';

    // 从配置的 RAG URL 中提取端口，使用当前同域的 IP
    try {
        const url = new URL(ragServerUrl.value);
        const port = url.port;
        const currentHost = window.location.hostname;
        const protocol = window.location.protocol;
        // 使用当前域名/IP + RAG 服务端口
        const baseUrl = port
            ? `${protocol}//${currentHost}:${port}`
            : `${protocol}//${currentHost}`;
        return `${baseUrl}?token=${token}`;
    } catch {
        // 如果解析失败，直接使用原 URL
        return `${ragServerUrl.value}?token=${token}`;
    }
});

// 加载配置
const loadConfig = async () => {
    loading.value = true;
    try {
        const configured = await knowledgeApi.isConfigured();
        isConfigured.value = configured;

        if (configured) {
            ragServerUrl.value = await knowledgeApi.getRagServerUrl();
        }
    } catch (err: any) {
        console.error('加载知识库配置失败:', err);
    } finally {
        loading.value = false;
    }
};

onMounted(() => {
    loadConfig();
});
</script>

<style scoped lang="scss">
.knowledge-container {
    padding: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
}

.loading-container {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 40px;
}

.empty-icon {
    color: #c0c4cc;
}

.configure-hint {
    color: #909399;
    font-size: 14px;
    margin-top: 8px;
}

.knowledge-iframe {
    flex: 1;
    width: 100%;
    border: none;
}
</style>
