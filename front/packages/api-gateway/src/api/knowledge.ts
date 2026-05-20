import type { IKnowledgeMate, IKnowledgeMateSlice } from '../types/common-interfaces.js';
import { getApiInstance } from '../client.js';
import type { ApiResponse } from '../client.js';

export const knowledgeApi = {
    // 获取所有知识库
    getAll: (search?: string) => {
        const params = search ? { search } : {};
        return getApiInstance().get<any, ApiResponse<IKnowledgeMate[]>>('/knowledge', { params });
    },

    // 获取单个知识库
    getOne: (id: string) =>
        getApiInstance().get<any, ApiResponse<IKnowledgeMate>>(`/knowledge/${id}`),

    // 创建知识库
    create: (knowledge: {
        name: string;
        description?: string;
        tags?: string[];
        documentUrl?: string;
        documentType: 'url' | 'file' | 'text';
        content?: string;
    }) => getApiInstance().post<any, ApiResponse<IKnowledgeMate>>('/knowledge', knowledge),

    // 更新知识库
    update: (id: string, knowledge: {
        name?: string;
        description?: string;
        tags?: string[];
        documentUrl?: string;
        documentType?: 'url' | 'file' | 'text';
        content?: string;
    }) => getApiInstance().put<any, ApiResponse<IKnowledgeMate>>(`/knowledge/${id}`, knowledge),

    // 删除知识库
    delete: (id: string) => getApiInstance().delete<any, ApiResponse>(`/knowledge/${id}`),

    // 从 URL 导入
    importFromUrl: (data: {
        type: 'url';
        url: string;
        name?: string;
        description?: string;
        tags?: string[];
    }) => getApiInstance().post<any, ApiResponse<IKnowledgeMate>>('/knowledge/import', data),

    // 从文件导入
    importFromFile: (file: File, data?: {
        name?: string;
        description?: string;
        tags?: string[];
    }) => {
        const formData = new FormData();
        formData.append('type', 'file');
        formData.append('file', file);
        if (data?.name) formData.append('name', data.name);
        if (data?.description) formData.append('description', data.description);
        if (data?.tags) formData.append('tags', JSON.stringify(data.tags));

        return getApiInstance().post<any, ApiResponse<IKnowledgeMate | IKnowledgeMate[]>>(
            '/knowledge/import',
            formData,
            {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            }
        );
    },

    // 从多个文件导入
    importFromFiles: (files: File[], data?: {
        name?: string;
        description?: string;
        tags?: string[];
    }) => {
        const formData = new FormData();
        formData.append('type', 'file');

        // 添加多个文件
        files.forEach(file => {
            formData.append('files', file);
        });

        if (data?.name) formData.append('name', data.name);
        if (data?.description) formData.append('description', data.description);
        if (data?.tags) formData.append('tags', JSON.stringify(data.tags));

        return getApiInstance().post<any, ApiResponse<IKnowledgeMate | IKnowledgeMate[]>>(
            '/knowledge/import',
            formData,
            {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            }
        );
    },

    // 导出知识库
    export: (ids?: string[]) => {
        const params = ids && ids.length > 0 ? { ids: ids.join(',') } : {};
        return getApiInstance().get<any, Blob>('/knowledge/export', {
            params,
            responseType: 'blob'
        });
    },

    // 语义搜索
    search: (query: string) =>
        getApiInstance().get<any, ApiResponse<IKnowledgeMateSlice[]>>('/knowledge/search', {
            params: { q: query }
        }),

    // 下载知识库文件
    downloadFile: (url: string) =>
        getApiInstance().get<any, Blob>(url, {
            responseType: 'blob'
        })
};
