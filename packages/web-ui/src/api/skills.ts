import type { ISkill } from '@xyxandwxx/common';
import api, { type ApiResponse } from './index.js';


export const skillsApi = {
    // 获取所有技能
    getAll: () => api.get<any, ApiResponse<ISkill[]>>('/skills'),

    // 获取单个技能
    getOne: (name: string) => api.get<any, ApiResponse<ISkill>>(`/skills/${name}`),

    // 创建技能
    create: (skill: ISkill) => api.post<any, ApiResponse<ISkill>>('/skills', skill),

    // 更新技能
    update: (name: string, skill: Partial<ISkill>) =>
        api.put<any, ApiResponse<ISkill>>(`/skills/${name}`, skill),

    // 删除技能
    delete: (name: string) => api.delete<any, ApiResponse>(`/skills/${name}`),

    // 禁用/启用技能
    disable: (name: string, disabled: boolean) =>
        api.post<any, ApiResponse>(`/skills/${name}/disable`, { disabled }),

    // 上传文件
    upload: (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post<any, ApiResponse>('/skills/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    }
};
