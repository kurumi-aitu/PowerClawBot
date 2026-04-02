<template>
    <div class="tag-filter">
        <div class="filter-header">
            <h4>标签筛选</h4>
            <el-button
                v-if="selectedTags.length > 0"
                type="primary"
                size="small"
                text
                @click="clearFilters"
            >
                清除
            </el-button>
        </div>

        <div class="all-knowledge">
            <el-checkbox
                :model-value="selectedTags.length === 0"
                @change="clearFilters"
            >
                全部知识
                <el-tag size="small" type="info" class="count-badge">
                    {{ totalCount }}
                </el-tag>
            </el-checkbox>
        </div>

        <el-divider />

        <div class="tag-list">
            <div
                v-for="tag in sortedTags"
                :key="tag"
                class="tag-item"
            >
                <el-checkbox
                    :model-value="selectedTags.includes(tag)"
                    @change="(checked: boolean) => toggleTag(tag, checked)"
                >
                    <span class="tag-name">{{ tag }}</span>
                    <el-tag size="small" type="primary" class="count-badge">
                        {{ tagCounts[tag] || 0 }}
                    </el-tag>
                </el-checkbox>
            </div>
        </div>

        <div v-if="sortedTags.length === 0" class="empty-state">
            <el-empty description="暂无标签" :image-size="80" />
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
    selectedTags: string[];
    allTags: string[];
    tagCounts: Record<string, number>;
    totalCount: number;
}>();

const emit = defineEmits<{
    'update:selectedTags': [tags: string[]];
}>();

// 按使用频率排序标签
const sortedTags = computed(() => {
    return [...props.allTags].sort((a, b) => {
        const countA = props.tagCounts[a] || 0;
        const countB = props.tagCounts[b] || 0;
        return countB - countA; // 降序
    });
});

const toggleTag = (tag: string, checked: boolean) => {
    let newTags: string[];
    if (checked) {
        newTags = [...props.selectedTags, tag];
    } else {
        newTags = props.selectedTags.filter(t => t !== tag);
    }
    emit('update:selectedTags', newTags);
};

const clearFilters = () => {
    emit('update:selectedTags', []);
};
</script>

<style scoped>
.tag-filter {
    height: 100%;
    display: flex;
    flex-direction: column;
}

.filter-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
}

.filter-header h4 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
}

.all-knowledge {
    margin-bottom: 8px;
}

.tag-list {
    flex: 1;
    overflow-y: auto;
}

.tag-item {
    padding: 8px 0;
}

.tag-item:not(:last-child) {
    border-bottom: 1px solid #f0f0f0;
}

.tag-name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.count-badge {
    margin-left: 8px;
}

.empty-state {
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 40px 0;
}

:deep(.el-checkbox) {
    width: 100%;
    display: flex;
    align-items: center;
}

:deep(.el-checkbox__label) {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
}
</style>
