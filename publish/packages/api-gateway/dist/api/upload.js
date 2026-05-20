import { getApiInstance } from '../client.js';
/**
 * 文件上传 API
 */
export const uploadApi = {
    /**
     * 上传单个文件
     * @param file 文件对象
     * @returns 上传结果
     */
    async uploadFile(file) {
        const api = getApiInstance();
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post('/upload', formData, {
            headers: {
                'Content-Type': 'multipart/form-data'
            }
        });
        return response;
    },
    /**
     * 上传多个文件
     * @param files 文件对象数组
     * @returns 上传结果
     */
    async uploadFiles(files) {
        const api = getApiInstance();
        const formData = new FormData();
        files.forEach(file => {
            formData.append('files', file);
        });
        const response = await api.post('/upload/multiple', formData, {
            headers: {
                'Content-Type': 'multipart/form-data'
            }
        });
        return response;
    }
};
