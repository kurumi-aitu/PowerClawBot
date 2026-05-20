<template>
    <div class="knowledge-page">
        <!-- 顶部操作栏 -->
        <div class="page-header">
            <h2 class="page-title">知识库管理</h2>

            <div class="header-actions">
                <el-input
                    v-model="localSearchQuery"
                    placeholder="搜索知识..."
                    class="search-input"
                    clearable
                    @input="handleSearch"
                >
                    <template #prefix>
                        <el-icon><Search /></el-icon>
                    </template>
                </el-input>

                <el-button type="primary" @click="handleCreate">
                    <el-icon><Plus /></el-icon>
                    新建知识
                </el-button>

                <el-dropdown @command="handleImportCommand">
                    <el-button>
                        导入
                        <el-icon class="el-icon--right"><ArrowDown /></el-icon>
                    </el-button>
                    <template #dropdown>
                        <el-dropdown-menu>
                            <el-dropdown-item command="url">从 URL 导入</el-dropdown-item>
                            <el-dropdown-item command="file">从文件导入</el-dropdown-item>
                        </el-dropdown-menu>
                    </template>
                </el-dropdown>

                <el-button @click="handleExport">
                    <el-icon><Download /></el-icon>
                    导出
                </el-button>
            </div>
        </div>

        <!-- 主内容区 -->
        <div class="page-content">
            <!-- 左侧标签过滤 -->
            <div class="sidebar">
                <TagFilter
                    v-model:selected-tags="localSelectedTags"
                    :all-tags="store.allTags"
                    :tag-counts="store.tagCounts"
                    :total-count="store.knowledges.length"
                />
            </div>

            <!-- 右侧知识列表 -->
            <div class="main-content">
                <!-- 加载状态 -->
                <div v-if="store.loading" class="loading-container">
                    <el-skeleton :rows="6" animated />
                </div>

                <!-- 知识卡片网格和分页 -->
                <template v-else-if="store.filteredKnowledges.length > 0">
                    <div class="knowledge-grid">
                        <KnowledgeCard
                            v-for="knowledge in paginatedKnowledges"
                            :key="knowledge.id"
                            :knowledge="knowledge"
                            @view="handleView"
                            @edit="handleEdit"
                            @delete="handleDelete"
                        />
                    </div>

                    <!-- 分页 -->
                    <div v-if="store.filteredKnowledges.length > pageSize" class="pagination-container">
                        <el-pagination
                            v-model:current-page="currentPage"
                            :page-size="pageSize"
                            :total="store.filteredKnowledges.length"
                            layout="prev, pager, next, total"
                            background
                        />
                    </div>
                </template>

                <!-- 空状态 -->
                <div v-else class="empty-container">
                    <el-empty description="暂无知识">
                        <el-button type="primary" @click="handleCreate">
                            创建第一个知识
                        </el-button>
                    </el-empty>
                </div>
            </div>
        </div>

        <!-- 知识编辑器 -->
        <KnowledgeEditor
            v-model="editorVisible"
            :knowledge="currentKnowledge"
            :all-tags="store.allTags"
            :related-knowledges="relatedKnowledges"
            @save="handleSave"
            @navigate="handleNavigate"
        />

        <!-- 导入对话框 -->
        <ImportDialog
            ref="importDialogRef"
            v-model="importDialogVisible"
            :existing-tags="store.allTags"
            @import="handleImportSubmit"
        />
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { ElMessageBox } from 'element-plus';
import { Search, Plus, ArrowDown, Download } from '@element-plus/icons-vue';
import type { IKnowledgeMate } from '@xyxandwxx/api-gateway';
import { useKnowledgeStore } from '../../stores/index.js';
import KnowledgeCard from './components/KnowledgeCard.vue';
import TagFilter from './components/TagFilter.vue';
import KnowledgeEditor from './components/KnowledgeEditor.vue';
import ImportDialog from './components/ImportDialog.vue';

const store = useKnowledgeStore();
const editorVisible = ref(false);
const importDialogVisible = ref(false);
const importDialogRef = ref();
const currentKnowledge = ref<IKnowledgeMate | null>(null);
const localSearchQuery = ref('');
const localSelectedTags = ref<string[]>([]);
const currentPage = ref(1);
const pageSize = ref(12);

// 相关知识列表
const relatedKnowledges = computed(() => {
    if (!currentKnowledge.value) return [];
    return store.relatedKnowledges(currentKnowledge.value.id);
});

// 分页知识列表
const paginatedKnowledges = computed(() => {
    const start = (currentPage.value - 1) * pageSize.value;
    const end = start + pageSize.value;
    return store.filteredKnowledges.slice(start, end);
});

// 防抖搜索
let searchTimeout: ReturnType<typeof setTimeout>;
const handleSearch = () => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
        store.searchKnowledges(localSearchQuery.value);
    }, 300);
};

// 监听标签变化
const handleTagsChange = () => {
    store.selectedTags = localSelectedTags.value;
};

// 新建知识
const handleCreate = () => {
    currentKnowledge.value = null;
    editorVisible.value = true;
};

// 查看知识
const handleView = (knowledge: IKnowledgeMate) => {
    currentKnowledge.value = knowledge;
    editorVisible.value = true;
};

// 编辑知识
const handleEdit = (knowledge: IKnowledgeMate) => {
    currentKnowledge.value = knowledge;
    editorVisible.value = true;
};

// 删除知识
const handleDelete = async (id: string) => {
    try {
        await store.deleteKnowledge(id);
    } catch (error) {
        console.error('Delete failed:', error);
    }
};

// 保存知识
const handleSave = async (data: any) => {
    try {
        if (data.id) {
            // 更新
            await store.updateKnowledge(data.id, data);
        } else {
            // 新建
            await store.createKnowledge(data);
        }
        editorVisible.value = false;
    } catch (error) {
        console.error('Save failed:', error);
    }
};

// 导入命令
const handleImportCommand = (command: string) => {
    importDialogVisible.value = true;
};

// 导入提交（支持多文件）
const handleImportSubmit = async (data: any) => {
    try {
        importDialogRef.value?.setLoading(true);

        if (data.type === 'url') {
            await store.importFromUrl(data.url, {
                name: data.name,
                description: data.description,
                tags: data.tags
            });
        } else if (data.type === 'file') {
            // 支持多文件导入
            await store.importFromFiles(data.files, {
                name: data.name,
                description: data.description,
                tags: data.tags
            });
        }

        importDialogVisible.value = false;
    } catch (error) {
        console.error('Import failed:', error);
    } finally {
        importDialogRef.value?.setLoading(false);
    }
};

// 导出知识
const handleExport = async () => {
    try {
        await store.exportKnowledges();
    } catch (error) {
        console.error('Export failed:', error);
    }
};

// 导航到相关知识
const handleNavigate = async (id: string) => {
    const knowledge = store.knowledges.find(k => k.id === id);
    if (knowledge) {
        currentKnowledge.value = knowledge;
    }
};

// 初始化
onMounted(async () => {
    await store.fetchKnowledges();
});

// 监听标签选择变化
import { watch } from 'vue';
watch(localSelectedTags, () => {
    store.selectedTags = localSelectedTags.value;
});
</script>

<style scoped>
.knowledge-page {
    height: 100%;
    display: flex;
    flex-direction: column;
    padding: 24px;
}

.page-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 24px;
}

.page-title {
    margin: 0;
    font-size: 24px;
    font-weight: 600;
}

.header-actions {
    display: flex;
    gap: 12px;
    align-items: center;
}

.search-input {
    width: 300px;
}

.page-content {
    flex: 1;
    display: flex;
    gap: 24px;
    overflow: hidden;
}

.sidebar {
    width: 250px;
    flex-shrink: 0;
    background: #fff;
    border-radius: 8px;
    padding: 20px;
    overflow-y: auto;
    box-shadow: 0 2px 12px 0 rgba(0, 0, 0, 0.1);
}

.main-content {
    flex: 1;
    overflow-y: auto;
}

.loading-container {
    background: #fff;
    border-radius: 8px;
    padding: 24px;
}

.knowledge-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 20px;
}

.empty-container {
    display: flex;
    justify-content: center;
    align-items: center;
    height: 100%;
    background: #fff;
    border-radius: 8px;
}

.pagination-container {
    display: flex;
    justify-content: center;
    padding: 24px 0;
}
</style>
