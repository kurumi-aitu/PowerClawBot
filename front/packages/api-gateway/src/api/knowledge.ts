/**
 * 知识库 API - 与 LightRAG 服务器交互
 */
import { configApi } from './config.js';

// 知识库组接口
export interface KnowledgeGroup {
    id: string;
    name: string;
    description: string;
    username: string;
    workspace_id: string;
    created_at: string;
    updated_at: string;
    doc_count: number;
}

// 列出知识库组响应
export interface ListKnowledgeGroupsResponse {
    groups: KnowledgeGroup[];
    total: number;
}

// 用户信息接口
export interface RagUserInfo {
    username: string;
    role: string;
    api_key: string;
    created_at: string;
}

/**
 * 获取 RAG 服务器配置
 */
async function getRagServerConfig(): Promise<{ url: string; adminApiKey?: string; adminUsername?: string; adminPassword?: string; adminToken?: string } | null> {
    try {
        const res = await configApi.get();
        if (res.success && res.data?.knowledgeRagConfig?.powerClawRagServer) {
            const server = res.data.knowledgeRagConfig.powerClawRagServer;
            if (server.ragServerUrl) {
                return {
                    url: server.ragServerUrl.replace(/\/$/, ''), // 移除末尾斜杠
                    adminApiKey: server.adminApiKey,
                    adminUsername: server.adminUsername,
                    adminPassword: server.adminPassword,
                    adminToken: server.adminToken,
                };
            }
        }
        return null;
    } catch (error) {
        console.error('获取 RAG 服务器配置失败:', error);
        return null;
    }
}

/**
 * 构建认证头
 */
function buildAuthHeaders(config: { adminApiKey?: string; adminToken?: string }): Record<string, string> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
    };

    if (config.adminApiKey) {
        headers['X-API-Key'] = config.adminApiKey;
    } else if (config.adminToken) {
        headers['Authorization'] = `Bearer ${config.adminToken}`;
    }

    return headers;
}

/**
 * 管理员创建用户
 */
async function createUserByAdmin(config: { url: string; adminApiKey?: string; adminUsername?: string; adminPassword?: string; adminToken?: string }, username: string): Promise<{ success: boolean; error?: string }> {
    try {
        const body: any = {
            username,
            password: '123456',
            role: 'user',
        };

        // 如果使用账号密码认证
        if (config.adminUsername && config.adminPassword) {
            body.admin_username = config.adminUsername;
            body.admin_password = config.adminPassword;
        }

        const headers = buildAuthHeaders(config);

        const response = await fetch(`${config.url}/admin/create_user`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
        });

        if (response.ok) {
            return { success: true };
        }

        const errorData = await response.json().catch(() => ({}));
        // 如果用户已存在，也算成功
        if (response.status === 409) {
            return { success: true };
        }

        return { success: false, error: errorData.detail || '创建用户失败' };
    } catch (error: any) {
        return { success: false, error: error.message || '创建用户失败' };
    }
}

/**
 * 使用管理员代理登录用户获取 token
 */
async function loginAsUser(config: { url: string; adminApiKey?: string; adminUsername?: string; adminPassword?: string; adminToken?: string }, username: string): Promise<{ success: boolean; token?: string; apiKey?: string; error?: string }> {
    try {
        const body: any = {
            target_username: username,
        };

        // 如果使用账号密码认证
        if (config.adminUsername && config.adminPassword) {
            body.admin_username = config.adminUsername;
            body.admin_password = config.adminPassword;
        }

        const headers = buildAuthHeaders(config);

        const response = await fetch(`${config.url}/admin/login_as`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
        });

        if (response.ok) {
            const data = await response.json();
            return {
                success: true,
                token: data.access_token,
                apiKey: data.api_key,
            };
        }

        const errorData = await response.json().catch(() => ({}));
        return { success: false, error: errorData.detail || '代理登录失败' };
    } catch (error: any) {
        return { success: false, error: error.message || '代理登录失败' };
    }
}

/**
 * 获取或创建 RAG 用户并获取 token
 */
export async function ensureRagUser(username: string): Promise<{ success: boolean; token?: string; apiKey?: string; error?: string }> {
    const config = await getRagServerConfig();
    if (!config) {
        return { success: false, error: 'RAG 服务器未配置' };
    }

    // 尝试直接代理登录
    let result = await loginAsUser(config, username);

    if (result.success) {
        return result;
    }

    // 如果用户不存在，先创建用户
    const createResult = await createUserByAdmin(config, username);
    if (!createResult.success) {
        return { success: false, error: createResult.error };
    }

    // 再次尝试代理登录
    result = await loginAsUser(config, username);
    return result;
}

/**
 * 列出知识库组
 */
export async function listKnowledgeGroups(token: string): Promise<{ success: boolean; groups?: KnowledgeGroup[]; error?: string }> {
    const config = await getRagServerConfig();
    if (!config) {
        return { success: false, error: 'RAG 服务器未配置' };
    }

    try {
        const response = await fetch(`${config.url}/kb/groups`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
        });

        if (response.ok) {
            const data: ListKnowledgeGroupsResponse = await response.json();
            return {
                success: true,
                groups: data.groups || [],
            };
        }

        const errorData = await response.json().catch(() => ({}));
        return { success: false, error: errorData.detail || '获取知识库组失败' };
    } catch (error: any) {
        return { success: false, error: error.message || '获取知识库组失败' };
    }
}

/**
 * 检查 RAG 服务器是否已配置
 */
export async function isRagServerConfigured(): Promise<boolean> {
    const config = await getRagServerConfig();
    return config !== null;
}

/**
 * 知识库 API 对象
 */
export const knowledgeApi = {
    ensureRagUser,
    listKnowledgeGroups,
    isRagServerConfigured,
};
