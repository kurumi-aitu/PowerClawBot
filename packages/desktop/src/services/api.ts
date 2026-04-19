import { authService } from './auth';
import type { LoginResponse, Agent, Skill, Tool } from '@/types';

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

  // 通用请求方法
  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const token = authService.getToken();
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...options.headers,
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

  // 认证相关
  async login(username: string, password: string): Promise<LoginResponse> {
    return this.request<LoginResponse>('/users/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  }

  async tenantLogin(tenantName: string, tenantSecret: string): Promise<LoginResponse> {
    return this.request<LoginResponse>('/users/tenant-login', {
      method: 'POST',
      body: JSON.stringify({ tenantName, tenantSecret }),
    });
  }

  async getCurrentUser() {
    return this.request('/users/me');
  }

  // 智能体相关
  async getAgents(): Promise<{ success: boolean; data: Agent[] }> {
    return this.request('/agents');
  }

  async createAgent(agent: Agent): Promise<{ success: boolean; data: Agent }> {
    return this.request('/agents', {
      method: 'POST',
      body: JSON.stringify(agent),
    });
  }

  async updateAgent(id: string, agent: Partial<Agent>): Promise<{ success: boolean; data: Agent }> {
    return this.request(`/agents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(agent),
    });
  }

  // 技能相关
  async getSkills(): Promise<{ success: boolean; data: Skill[] }> {
    return this.request('/skills');
  }

  async createSkill(skill: Skill): Promise<{ success: boolean; data: Skill }> {
    return this.request('/skills', {
      method: 'POST',
      body: JSON.stringify(skill),
    });
  }

  // 工具相关
  async getTools(): Promise<{ success: boolean; data: Tool[] }> {
    return this.request('/tools');
  }

  // 消息相关
  async getMessages(sessionId?: string) {
    const endpoint = sessionId ? `/messages?sessionId=${sessionId}` : '/messages';
    return this.request(endpoint);
  }

  async sendMessage(message: string, sessionId?: string) {
    return this.request('/messages', {
      method: 'POST',
      body: JSON.stringify({ message, sessionId }),
    });
  }

  // 配置相关
  async getConfig() {
    return this.request('/config');
  }

  async updateConfig(config: Record<string, any>) {
    return this.request('/config', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
  }

  // 模型相关
  async getModels() {
    return this.request('/models');
  }

  // 日志相关
  async getLogs(limit?: number, offset?: number) {
    const params = new URLSearchParams();
    if (limit) params.append('limit', limit.toString());
    if (offset) params.append('offset', offset.toString());
    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request(`/logs${query}`);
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

  // 健康检查
  async healthCheck(): Promise<{ success: boolean; message: string }> {
    return this.request('/health');
  }
}

export const apiService = ApiService.getInstance();
