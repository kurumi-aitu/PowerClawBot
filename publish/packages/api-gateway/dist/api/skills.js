import { getApiInstance } from '../client.js';
export const skillsApi = {
    // 获取所有技能
    getAll: () => getApiInstance().get('/skills'),
    // 获取单个技能
    getOne: (name) => getApiInstance().get(`/skills/${name}`),
    // 创建技能
    create: (skill) => getApiInstance().post('/skills', skill),
    // 更新技能
    update: (name, skill) => getApiInstance().put(`/skills/${name}`, skill),
    // 删除技能
    delete: (name) => getApiInstance().delete(`/skills/${name}`),
    // 禁用/启用技能
    disable: (name, disabled) => getApiInstance().post(`/skills/${name}/disable`, { disabled }),
    // 导入技能（上传 zip 压缩包）
    upload: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return getApiInstance().post('/skills/upload', formData);
    }
};
