import {
  agentsApi,
  skillsApi,
  toolsApi,
  messagesApi,
  configApi,
  modelsApi,
} from '@xyxandwxx/api-gateway/api';
import { authService } from './auth';
import type { Agent, Skill, Tool } from '@/types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

export class ApiService {
  private static instance: ApiService;

  private constructor() {}

  static getInstance(): ApiService {
    if (!ApiService.instance) {
      ApiService.instance = new ApiService();
    }
    return ApiService.instance;
  }

  // 通用请求方法（用于 api-gateway 未覆盖的接口）
  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const token = authService.getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({
        message: `HTTP error! status: ${response.status}`,
      }));
      throw new Error(error.message || 'Request failed');
    }

    return response.json();
  }

  // 智能体相关
  async getAgents(): Promise<{ success: boolean; data: Agent[] }> {
    return agentsApi.getAll() as unknown as Promise<{ success: boolean; data: Agent[] }>;
  }

  async createAgent(agent: Agent): Promise<{ success: boolean; data: Agent }> {
    return agentsApi.create(agent as any) as unknown as Promise<{ success: boolean; data: Agent }>;
  }

  async updateAgent(id: string, agent: Partial<Agent>): Promise<{ success: boolean; data: Agent }> {
    return agentsApi.update(id, agent as any) as unknown as Promise<{ success: boolean; data: Agent }>;
  }

  // 技能相关
  async getSkills(): Promise<{ success: boolean; data: Skill[] }> {
    return skillsApi.getAll() as unknown as Promise<{ success: boolean; data: Skill[] }>;
  }

  async createSkill(skill: Skill): Promise<{ success: boolean; data: Skill }> {
    return skillsApi.create(skill as any) as unknown as Promise<{ success: boolean; data: Skill }>;
  }

  // 工具相关
  async getTools(): Promise<{ success: boolean; data: Tool[] }> {
    return toolsApi.getAll() as unknown as Promise<{ success: boolean; data: Tool[] }>;
  }

  // 消息相关（api-gateway 中 getMessages 需要 sessionId）
  async getMessages(sessionId?: string) {
    if (sessionId) {
      return messagesApi.getMessages(sessionId);
    }
    // 无 sessionId 时走通用请求
    return this.request('/messages');
  }

  async sendMessage(message: string, sessionId?: string) {
    return this.request('/messages', {
      method: 'POST',
      body: JSON.stringify({ message, sessionId }),
    });
  }

  // 配置相关
  async getConfig() {
    return configApi.get();
  }

  async updateConfig(config: Record<string, any>) {
    return configApi.update(config as any);
  }

  // 模型相关
  async getModels() {
    return modelsApi.getAll();
  }

  // 会话相关
  async getSessions() {
    return this.request('/session');
  }

  async createSession(name?: string) {
    return this.request('/session', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  }

  // 日志相关
  async getLogs(limit?: number, offset?: number) {
    const params = new URLSearchParams();
    if (limit) params.append('limit', limit.toString());
    if (offset) params.append('offset', offset.toString());
    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request(`/logs${query}`);
  }

  // 健康检查
  async healthCheck(): Promise<{ success: boolean; message: string }> {
    return this.request('/health');
  }
}

export const apiService = ApiService.getInstance();
