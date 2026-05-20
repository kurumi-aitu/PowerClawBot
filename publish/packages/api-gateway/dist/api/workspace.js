import { getApiInstance } from '../client.js';
export const workspaceApi = {
    /**
     * 获取当前 session 的工作目录路径
     * @param sessionId 会话ID（可选，不传则尝试获取最近活跃会话）
     */
    getWorkspaceDir: (sessionId) => getApiInstance().get('/workspace/dir', {
        params: { sessionId }
    }),
    /**
     * 列出工作目录下的文件/目录
     * @param relativePath 相对路径
     * @param sessionId 会话ID（可选）
     */
    listFiles: (relativePath, sessionId) => getApiInstance().get('/workspace/files', {
        params: { relativePath, sessionId }
    }),
    /**
     * 读取文本文件内容
     * @param relativePath 相对路径
     * @param sessionId 会话ID（可选）
     */
    readFile: (relativePath, sessionId) => getApiInstance().get('/workspace/file-content', {
        params: { relativePath, sessionId }
    }),
    /**
     * 下载文件
     * @param relativePath 相对路径
     * @param sessionId 会话ID（可选）
     */
    downloadFile: (relativePath, sessionId) => getApiInstance().get('/workspace/download', {
        params: { relativePath, sessionId },
        responseType: 'blob'
    })
};
