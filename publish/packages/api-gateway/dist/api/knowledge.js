import { getApiInstance } from '../client.js';
export const knowledgeApi = {
    // 获取所有知识库
    getAll: (search) => {
        const params = search ? { search } : {};
        return getApiInstance().get('/knowledge', { params });
    },
    // 获取单个知识库
    getOne: (id) => getApiInstance().get(`/knowledge/${id}`),
    // 创建知识库
    create: (knowledge) => getApiInstance().post('/knowledge', knowledge),
    // 更新知识库
    update: (id, knowledge) => getApiInstance().put(`/knowledge/${id}`, knowledge),
    // 删除知识库
    delete: (id) => getApiInstance().delete(`/knowledge/${id}`),
    // 从 URL 导入
    importFromUrl: (data) => getApiInstance().post('/knowledge/import', data),
    // 从文件导入
    importFromFile: (file, data) => {
        const formData = new FormData();
        formData.append('type', 'file');
        formData.append('file', file);
        if (data?.name)
            formData.append('name', data.name);
        if (data?.description)
            formData.append('description', data.description);
        if (data?.tags)
            formData.append('tags', JSON.stringify(data.tags));
        return getApiInstance().post('/knowledge/import', formData, {
            headers: {
                'Content-Type': 'multipart/form-data'
            }
        });
    },
    // 从多个文件导入
    importFromFiles: (files, data) => {
        const formData = new FormData();
        formData.append('type', 'file');
        // 添加多个文件
        files.forEach(file => {
            formData.append('files', file);
        });
        if (data?.name)
            formData.append('name', data.name);
        if (data?.description)
            formData.append('description', data.description);
        if (data?.tags)
            formData.append('tags', JSON.stringify(data.tags));
        return getApiInstance().post('/knowledge/import', formData, {
            headers: {
                'Content-Type': 'multipart/form-data'
            }
        });
    },
    // 导出知识库
    export: (ids) => {
        const params = ids && ids.length > 0 ? { ids: ids.join(',') } : {};
        return getApiInstance().get('/knowledge/export', {
            params,
            responseType: 'blob'
        });
    },
    // 语义搜索
    search: (query) => getApiInstance().get('/knowledge/search', {
        params: { q: query }
    }),
    // 下载知识库文件
    downloadFile: (url) => getApiInstance().get(url, {
        responseType: 'blob'
    })
};
