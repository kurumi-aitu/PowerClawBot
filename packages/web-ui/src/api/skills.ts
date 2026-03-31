import api, { ApiResponse } from './index';

export interface Skill {
    name: string;
    describe: string;
    prompt: string;
    global: boolean;
}

export const skillsApi = {
    // 获取所有技能
    getAll: () => api.get<any, ApiResponse<Skill[]>>('/skills'),

    // 获取单个技能
    getOne: (name: string) => api.get<any, ApiResponse<Skill>>(`/skills/${name}`),

    // 创建技能
    create: (skill: Skill) => api.post<any, ApiResponse<Skill>>('/skills', skill),

    // 更新技能
    update: (name: string, skill: Partial<Skill>) =>
        api.put<any, ApiResponse<Skill>>(`/skills/${name}`, skill),

    // 删除技能
    delete: (name: string) => api.delete<any, ApiResponse>(`/skills/${name}`),

    // 上传文件
    upload: (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post<any, ApiResponse>('/skills/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    }
};
