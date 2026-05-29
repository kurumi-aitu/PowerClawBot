<template>
    <div class="knowledge-container">
        <div class="knowledge-header">
            <div>
                <h2>{{ t('knowledge.title') }}</h2>
                <p class="subtitle">{{ t('knowledge.subtitle') }}</p>
            </div>
            <el-button @click="loadGroups" :loading="loading">
                <el-icon><Refresh /></el-icon>
                {{ t('common.refresh') }}
            </el-button>
        </div>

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

        <!-- 错误提示 -->
        <el-empty
            v-else-if="error"
            :description="error"
        >
            <template #image>
                <el-icon :size="60" class="error-icon"><CircleCloseFilled /></el-icon>
            </template>
            <el-button @click="loadGroups">{{ t('common.retry') }}</el-button>
        </el-empty>

        <!-- 空数据 -->
        <el-empty
            v-else-if="groups.length === 0"
            :description="t('knowledge.noGroups')"
        >
            <template #image>
                <el-icon :size="60" class="empty-icon"><FolderOpened /></el-icon>
            </template>
        </el-empty>

        <!-- 知识库组列表 -->
        <div v-else class="knowledge-grid">
            <el-card
                v-for="group in groups"
                :key="group.id"
                class="knowledge-card"
                shadow="hover"
            >
                <template #header>
                    <div class="card-header">
                        <div class="card-title">
                            <el-icon><Collection /></el-icon>
                            <span>{{ group.name }}</span>
                        </div>
                        <el-tag size="small" type="info">
                            <el-icon><Document /></el-icon>
                            {{ group.doc_count }}
                        </el-tag>
                    </div>
                </template>

                <div class="card-content">
                    <p v-if="group.description" class="description">
                        {{ group.description }}
                    </p>
                    <p v-else class="no-description">
                        {{ t('knowledge.noDescription') }}
                    </p>
                </div>

                <div class="card-footer">
                    <div class="time-info">
                        <el-icon><Clock /></el-icon>
                        <span>{{ formatDate(group.created_at) }}</span>
                    </div>
                </div>
            </el-card>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import {
    Refresh,
    Warning,
    CircleCloseFilled,
    FolderOpened,
    Collection,
    Document,
    Clock,
} from '@element-plus/icons-vue';
import { useUserStore } from '../../stores/index.js';
import { knowledgeApi, type KnowledgeGroup } from '@xyxandwxx/api-gateway';

const { t } = useI18n();
const userStore = useUserStore();

// 状态
const groups = ref<KnowledgeGroup[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const isConfigured = ref(false);

// 加载知识库组列表
const loadGroups = async () => {
    if (!userStore.user?.username) return;

    loading.value = true;
    error.value = null;

    try {
        // 检查 RAG 服务器是否配置
        const configured = await knowledgeApi.isRagServerConfigured();
        isConfigured.value = configured;

        if (!configured) {
            error.value = t('knowledge.notConfigured');
            loading.value = false;
            return;
        }

        // 确保用户存在并获取 token
        const userResult = await knowledgeApi.ensureRagUser(userStore.user.username);
        if (!userResult.success || !userResult.token) {
            error.value = userResult.error || t('knowledge.userError');
            loading.value = false;
            return;
        }

        // 获取知识库组列表
        const result = await knowledgeApi.listKnowledgeGroups(userResult.token);
        if (result.success && result.groups) {
            groups.value = result.groups;
        } else {
            error.value = result.error || t('knowledge.loadFailed');
        }
    } catch (err: any) {
        error.value = err.message || t('knowledge.loadFailed');
    } finally {
        loading.value = false;
    }
};

// 格式化日期
const formatDate = (dateStr: string) => {
    try {
        const date = new Date(dateStr);
        return date.toLocaleDateString('zh-CN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return dateStr;
    }
};

onMounted(() => {
    loadGroups();
});
</script>

<style scoped lang="scss">
.knowledge-container {
    padding: 20px;
    height: 100%;
    display: flex;
    flex-direction: column;
}

.knowledge-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 24px;

    h2 {
        margin: 0 0 4px 0;
        font-size: 20px;
        font-weight: 600;
        color: #303133;
    }

    .subtitle {
        margin: 0;
        font-size: 14px;
        color: #909399;
    }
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

.error-icon {
    color: #f56c6c;
}

.configure-hint {
    color: #909399;
    font-size: 14px;
    margin-top: 8px;
}

.knowledge-grid {
    flex: 1;
    overflow: auto;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 16px;
    padding-bottom: 20px;
}

.knowledge-card {
    cursor: pointer;
    transition: all 0.3s;

    &:hover {
        transform: translateY(-2px);
    }

    :deep(.el-card__header) {
        padding: 16px;
        border-bottom: 1px solid #ebeef5;
    }

    :deep(.el-card__body) {
        padding: 16px;
    }
}

.card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
}

.card-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 500;
    color: #303133;

    .el-icon {
        color: #409eff;
    }
}

.card-content {
    min-height: 40px;

    .description {
        color: #606266;
        font-size: 14px;
        line-height: 1.6;
        margin: 0;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }

    .no-description {
        color: #c0c4cc;
        font-size: 14px;
        font-style: italic;
        margin: 0;
    }
}

.card-footer {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid #ebeef5;
}

.time-info {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: #909399;
}
</style>
