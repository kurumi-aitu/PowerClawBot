<template>
    <el-card class="knowledge-card" shadow="hover">
        <div class="card-header">
            <h3 class="card-title" :title="knowledge.name">{{ knowledge.name }}</h3>
            <div class="card-actions">
                <el-button
                    type="primary"
                    size="small"
                    link
                    @click="$emit('view', knowledge)"
                >
                    查看
                </el-button>
                <el-button
                    type="primary"
                    size="small"
                    link
                    @click="$emit('edit', knowledge)"
                >
                    编辑
                </el-button>
                <el-popconfirm
                    title="确定删除该知识？"
                    @confirm="$emit('delete', knowledge.id)"
                >
                    <template #reference>
                        <el-button type="danger" size="small" link>
                            删除
                        </el-button>
                    </template>
                </el-popconfirm>
            </div>
        </div>

        <p class="card-description">
            {{ knowledge.description || '暂无描述' }}
        </p>

        <div class="card-tags">
            <el-tag
                v-for="(tag, index) in visibleTags"
                :key="tag"
                :type="getTagType(index)"
                size="small"
                class="tag-item"
            >
                {{ tag }}
            </el-tag>
            <el-tag v-if="extraTagsCount > 0" size="small" type="info">
                +{{ extraTagsCount }}
            </el-tag>
        </div>

        <div class="card-footer">
            <span class="time-info">
                <el-icon><Clock /></el-icon>
                {{ formatTime(knowledge.updatedAt) }}
            </span>
            <el-tag :type="documentTypeTag(knowledge.documentType as any).type" size="small">
                {{ documentTypeTag(knowledge.documentType as any).text }}
            </el-tag>
        </div>
    </el-card>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { IKnowledgeMate } from '@xyxandwxx/api-gateway';
import { Clock } from '@element-plus/icons-vue';

const props = defineProps<{
    knowledge: IKnowledgeMate;
}>();

const emit = defineEmits<{
    view: [knowledge: IKnowledgeMate];
    edit: [knowledge: IKnowledgeMate];
    delete: [id: string];
}>();

// 最多显示 5 个标签
const MAX_VISIBLE_TAGS = 5;

const visibleTags = computed(() => {
    return props.knowledge.tags.slice(0, MAX_VISIBLE_TAGS);
});

const extraTagsCount = computed(() => {
    return Math.max(0, props.knowledge.tags.length - MAX_VISIBLE_TAGS);
});

// 获取标签颜色
const getTagType = (index: number): 'primary' | 'success' | 'info' | 'warning' | 'danger' => {
    const types: Array<'primary' | 'success' | 'info' | 'warning' | 'danger'> = ['primary', 'success', 'info', 'warning', 'danger'];
    return types[index % types.length];
};

// 获取文档类型标签
const documentTypeTag = (type: 'url' | 'file' | 'text') => {
    const map = {
        url: { text: 'URL', type: 'primary' },
        file: { text: '文件', type: 'success' },
        text: { text: '文本', type: 'info' }
    };
    return map[type] || { text: '未知', type: 'info' };
};

// 格式化时间
const formatTime = (timestamp: number): string => {
    const now = Date.now();
    const diff = now - timestamp;

    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;
    const week = 7 * day;
    const month = 30 * day;

    if (diff < minute) {
        return '刚刚';
    } else if (diff < hour) {
        return `${Math.floor(diff / minute)} 分钟前`;
    } else if (diff < day) {
        return `${Math.floor(diff / hour)} 小时前`;
    } else if (diff < week) {
        return `${Math.floor(diff / day)} 天前`;
    } else if (diff < month) {
        return `${Math.floor(diff / week)} 周前`;
    } else {
        return new Date(timestamp).toLocaleDateString();
    }
};
</script>

<style scoped>
.knowledge-card {
    height: 100%;
    display: flex;
    flex-direction: column;
    cursor: pointer;
    transition: transform 0.2s;
}

.knowledge-card:hover {
    transform: translateY(-2px);
}

.card-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 12px;
}

.card-title {
    font-size: 16px;
    font-weight: 600;
    margin: 0;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.card-actions {
    display: flex;
    gap: 4px;
    flex-shrink: 0;
}

.card-description {
    color: #606266;
    font-size: 14px;
    line-height: 1.6;
    margin: 0 0 12px 0;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-overflow: ellipsis;
    min-height: 44px;
}

.card-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
    min-height: 32px;
}

.tag-item {
    max-width: 120px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.card-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: auto;
    padding-top: 12px;
    border-top: 1px solid #ebeef5;
}

.time-info {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    color: #909399;
}
</style>
