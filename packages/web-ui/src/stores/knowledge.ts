import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { IKnowledgeMate, IKnowledgeMateSlice } from '@xyxandwxx/common';
import { knowledgeApi } from '../../../api-gateway/src/api/index.js';
import { notify } from '../../../api-gateway/src/utils/notify.js';

export const useKnowledgeStore = defineStore('knowledge', () => {
    // State
    const knowledges = ref<IKnowledgeMate[]>([]);
    const selectedKnowledge = ref<IKnowledgeMate | null>(null);
    const loading = ref(false);
    const searchQuery = ref('');
    const selectedTags = ref<string[]>([]);

    // Getters
    const allTags = computed(() => {
        const tagSet = new Set<string>();
        knowledges.value.forEach(k => {
            k.tags.forEach(tag => tagSet.add(tag));
        });
        return Array.from(tagSet).sort();
    });

    const tagCounts = computed(() => {
        const counts: Record<string, number> = {};
        knowledges.value.forEach(k => {
            k.tags.forEach(tag => {
                counts[tag] = (counts[tag] || 0) + 1;
            });
        });
        return counts;
    });

    const filteredKnowledges = computed(() => {
        let result = knowledges.value;

        // 搜索过滤
        if (searchQuery.value) {
            const query = searchQuery.value.toLowerCase();
            result = result.filter(k =>
                k.name.toLowerCase().includes(query) ||
                k.description.toLowerCase().includes(query) ||
                k.tags.some(t => t.toLowerCase().includes(query))
            );
        }

        // 标签过滤 (AND logic)
        if (selectedTags.value.length > 0) {
            result = result.filter(k =>
                selectedTags.value.every(tag => k.tags.includes(tag))
            );
        }

        return result;
    });

    const relatedKnowledges = computed(() => {
        return (knowledgeId: string) => {
            const knowledge = knowledges.value.find(k => k.id === knowledgeId);
            if (!knowledge) return [];

            return knowledges.value.filter(k =>
                k.id !== knowledgeId &&
                k.tags.some(tag => knowledge.tags.includes(tag))
            );
        };
    });

    // Actions
    const fetchKnowledges = async () => {
        loading.value = true;
        try {
            const response = await knowledgeApi.getAll();
            if (response.success && response.data) {
                knowledges.value = response.data;
            }
        } catch (error: any) {
            notify('error', error.response?.data?.error || '获取知识库列表失败');
            throw error;
        } finally {
            loading.value = false;
        }
    };

    const createKnowledge = async (data: {
        name: string;
        description?: string;
        tags?: string[];
        documentUrl?: string;
        documentType: 'url' | 'file' | 'text';
        content?: string;
    }) => {
        loading.value = true;
        try {
            const response = await knowledgeApi.create(data);
            if (response.success && response.data) {
                await fetchKnowledges(); // 刷新列表
                notify('success', '知识创建成功');
                return response.data;
            }
        } catch (error: any) {
            notify('error', error.response?.data?.error || '创建知识失败');
            throw error;
        } finally {
            loading.value = false;
        }
    };

    const updateKnowledge = async (id: string, data: {
        name?: string;
        description?: string;
        tags?: string[];
        documentUrl?: string;
        documentType?: 'url' | 'file' | 'text';
        content?: string;
    }) => {
        loading.value = true;
        try {
            const response = await knowledgeApi.update(id, data);
            if (response.success && response.data) {
                await fetchKnowledges(); // 刷新列表
                notify('success', '知识更新成功');
                return response.data;
            }
        } catch (error: any) {
            notify('error', error.response?.data?.error || '更新知识失败');
            throw error;
        } finally {
            loading.value = false;
        }
    };

    const deleteKnowledge = async (id: string) => {
        loading.value = true;
        try {
            const response = await knowledgeApi.delete(id);
            if (response.success) {
                await fetchKnowledges(); // 刷新列表
                notify('success', '知识删除成功');
            }
        } catch (error: any) {
            notify('error', error.response?.data?.error || '删除知识失败');
            throw error;
        } finally {
            loading.value = false;
        }
    };

    const searchKnowledges = (query: string) => {
        searchQuery.value = query;
    };

    const importFromUrl = async (url: string, data?: {
        name?: string;
        description?: string;
        tags?: string[];
    }) => {
        loading.value = true;
        try {
            const response = await knowledgeApi.importFromUrl({
                type: 'url',
                url,
                ...data
            });
            if (response.success && response.data) {
                await fetchKnowledges(); // 刷新列表
                notify('success', '从 URL 导入成功');
                return response.data;
            }
        } catch (error: any) {
            notify('error', error.response?.data?.error || '导入失败');
            throw error;
        } finally {
            loading.value = false;
        }
    };

    const importFromFile = async (file: File, data?: {
        name?: string;
        description?: string;
        tags?: string[];
    }) => {
        loading.value = true;
        try {
            const response = await knowledgeApi.importFromFile(file, data);
            if (response.success && response.data) {
                await fetchKnowledges(); // 刷新列表
                const count = Array.isArray(response.data) ? response.data.length : 1;
                notify('success', `成功导入 ${count} 条知识`);
                return response.data;
            }
        } catch (error: any) {
            notify('error', error.response?.data?.error || '导入失败');
            throw error;
        } finally {
            loading.value = false;
        }
    };

    const importFromFiles = async (files: File[], data?: {
        name?: string;
        description?: string;
        tags?: string[];
    }) => {
        loading.value = true;
        try {
            const response = await knowledgeApi.importFromFiles(files, data);
            if (response.success && response.data) {
                await fetchKnowledges(); // 刷新列表
                const count = Array.isArray(response.data) ? response.data.length : 1;
                notify('success', `成功导入 ${count} 条知识，共 ${files.length} 个文件`);
                return response.data;
            }
        } catch (error: any) {
            notify('error', error.response?.data?.error || '导入失败');
            throw error;
        } finally {
            loading.value = false;
        }
    };

    const exportKnowledges = async (ids?: string[]) => {
        try {
            const blob = await knowledgeApi.export(ids);
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `knowledge-export-${Date.now()}.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
            notify('success', '导出成功');
        } catch (error: any) {
            notify('error', error.response?.data?.error || '导出失败');
            throw error;
        }
    };

    const semanticSearch = async (query: string): Promise<IKnowledgeMateSlice[]> => {
        try {
            const response = await knowledgeApi.search(query);
            if (response.success && response.data) {
                return response.data;
            }
            return [];
        } catch (error: any) {
            notify('error', error.response?.data?.error || '搜索失败');
            throw error;
        }
    };

    return {
        // State
        knowledges,
        selectedKnowledge,
        loading,
        searchQuery,
        selectedTags,

        // Getters
        allTags,
        tagCounts,
        filteredKnowledges,
        relatedKnowledges,

        // Actions
        fetchKnowledges,
        createKnowledge,
        updateKnowledge,
        deleteKnowledge,
        searchKnowledges,
        importFromUrl,
        importFromFile,
        importFromFiles,
        exportKnowledges,
        semanticSearch
    };
});
