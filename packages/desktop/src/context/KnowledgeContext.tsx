import React, { createContext, useContext, useState, useMemo, ReactNode } from 'react';
import type { IKnowledgeMate, IKnowledgeMateSlice } from '@xyxandwxx/common';
import { knowledgeApi } from '../../../api-gateway/src/api';

// ==================== Context 类型定义 ====================

interface KnowledgeContextType {
  // State
  knowledges: IKnowledgeMate[];
  selectedKnowledge: IKnowledgeMate | null;
  loading: boolean;
  searchQuery: string;
  selectedTags: string[];

  // Computed
  allTags: string[];
  tagCounts: Record<string, number>;
  filteredKnowledges: IKnowledgeMate[];
  relatedKnowledges: (knowledgeId: string) => IKnowledgeMate[];

  // Actions
  fetchKnowledges: () => Promise<void>;
  createKnowledge: (data: {
    name: string;
    description?: string;
    tags?: string[];
    documentUrl?: string;
    documentType: 'url' | 'file' | 'text';
    content?: string;
  }) => Promise<IKnowledgeMate | undefined>;
  updateKnowledge: (id: string, data: {
    name?: string;
    description?: string;
    tags?: string[];
    documentUrl?: string;
    documentType?: 'url' | 'file' | 'text';
    content?: string;
  }) => Promise<IKnowledgeMate | undefined>;
  deleteKnowledge: (id: string) => Promise<void>;
  searchKnowledges: (query: string) => void;
  importFromUrl: (url: string, data?: {
    name?: string;
    description?: string;
    tags?: string[];
  }) => Promise<IKnowledgeMate | undefined>;
  importFromFile: (file: File, data?: {
    name?: string;
    description?: string;
    tags?: string[];
  }) => Promise<IKnowledgeMate | IKnowledgeMate[] | undefined>;
  importFromFiles: (files: File[], data?: {
    name?: string;
    description?: string;
    tags?: string[];
  }) => Promise<IKnowledgeMate | IKnowledgeMate[] | undefined>;
  exportKnowledges: (ids?: string[]) => Promise<void>;
  semanticSearch: (query: string) => Promise<IKnowledgeMateSlice[]>;
  setSelectedKnowledge: (knowledge: IKnowledgeMate | null) => void;
  setSearchQuery: (query: string) => void;
  setSelectedTags: (tags: string[]) => void;
}

const KnowledgeContext = createContext<KnowledgeContextType | undefined>(undefined);

// ==================== Notify Helper ====================

const notify = (type: 'success' | 'error', message: string) => {
  // 简单的通知实现，可以根据项目实际使用的通知库替换
  console.log(`[${type.toUpperCase()}]`, message);
  // TODO: 集成实际的通知库（如 react-toastify, antd notification 等）
};

// ==================== Provider ====================

export function KnowledgeProvider({ children }: { children: ReactNode }) {
  // State
  const [knowledges, setKnowledges] = useState<IKnowledgeMate[]>([]);
  const [selectedKnowledge, setSelectedKnowledge] = useState<IKnowledgeMate | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  // Computed - allTags
  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    knowledges.forEach(k => {
      k.tags.forEach(tag => tagSet.add(tag));
    });
    return Array.from(tagSet).sort();
  }, [knowledges]);

  // Computed - tagCounts
  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    knowledges.forEach(k => {
      k.tags.forEach(tag => {
        counts[tag] = (counts[tag] || 0) + 1;
      });
    });
    return counts;
  }, [knowledges]);

  // Computed - filteredKnowledges
  const filteredKnowledges = useMemo(() => {
    let result = knowledges;

    // 搜索过滤
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(k =>
        k.name.toLowerCase().includes(query) ||
        k.description.toLowerCase().includes(query) ||
        k.tags.some(t => t.toLowerCase().includes(query))
      );
    }

    // 标签过滤 (AND logic)
    if (selectedTags.length > 0) {
      result = result.filter(k =>
        selectedTags.every(tag => k.tags.includes(tag))
      );
    }

    return result;
  }, [knowledges, searchQuery, selectedTags]);

  // Computed - relatedKnowledges
  const relatedKnowledges = useMemo(() => {
    return (knowledgeId: string) => {
      const knowledge = knowledges.find(k => k.id === knowledgeId);
      if (!knowledge) return [];

      return knowledges.filter(k =>
        k.id !== knowledgeId &&
        k.tags.some(tag => knowledge.tags.includes(tag))
      );
    };
  }, [knowledges]);

  // Actions

  const fetchKnowledges = async () => {
    setLoading(true);
    try {
      const response = await knowledgeApi.getAll();
      if (response.success && response.data) {
        setKnowledges(response.data);
      }
    } catch (error: any) {
      notify('error', error.response?.data?.error || '获取知识库列表失败');
      throw error;
    } finally {
      setLoading(false);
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
    setLoading(true);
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
      setLoading(false);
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
    setLoading(true);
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
      setLoading(false);
    }
  };

  const deleteKnowledge = async (id: string) => {
    setLoading(true);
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
      setLoading(false);
    }
  };

  const searchKnowledges = (query: string) => {
    setSearchQuery(query);
  };

  const importFromUrl = async (url: string, data?: {
    name?: string;
    description?: string;
    tags?: string[];
  }) => {
    setLoading(true);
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
      setLoading(false);
    }
  };

  const importFromFile = async (file: File, data?: {
    name?: string;
    description?: string;
    tags?: string[];
  }) => {
    setLoading(true);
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
      setLoading(false);
    }
  };

  const importFromFiles = async (files: File[], data?: {
    name?: string;
    description?: string;
    tags?: string[];
  }) => {
    setLoading(true);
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
      setLoading(false);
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

  const value: KnowledgeContextType = {
    // State
    knowledges,
    selectedKnowledge,
    loading,
    searchQuery,
    selectedTags,

    // Computed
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
    semanticSearch,
    setSelectedKnowledge,
    setSearchQuery,
    setSelectedTags
  };

  return <KnowledgeContext.Provider value={value}>{children}</KnowledgeContext.Provider>;
}

export function useKnowledge(): KnowledgeContextType {
  const context = useContext(KnowledgeContext);
  if (context === undefined) {
    throw new Error('useKnowledge must be used within a KnowledgeProvider');
  }
  return context;
}
