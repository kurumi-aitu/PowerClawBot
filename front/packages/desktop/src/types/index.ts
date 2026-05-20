// 用户相关类型
export interface User {
  id: string;
  username: string;
  role: 'admin' | 'user' | 'tenant';
  agent?: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  data: {
    user: User;
    accessToken: string;
    refreshToken: string;
    tokenId: string;
    expiresIn: number;
  };
}

// 消息相关类型
export interface Message {
  id: string | number;
  role: 'user' | 'assistant' | 'system';
  text: string;
  time: string;
}

// 工作流相关类型
export type JobStatus = 'completed' | 'in-progress' | 'pending' | 'failed';
export type StepStatus = 'done' | 'in-progress' | 'pending' | 'failed';

export interface JobStep {
  id: string;
  desc: string;
  status: StepStatus;
  log: string;
}

export interface Job {
  id: string;
  agent: string;
  iconName: string;
  title: string;
  status: JobStatus;
  time?: string;
  color: string;
  bgColor: string;
  borderColor: string;
  steps: JobStep[];
}

// 智能体相关类型
export interface Agent {
  id?: string;
  isFake?: boolean;
  isEnabled?: boolean;
  icon?: string;
  name: string;
  describe: string;
  systemPrompt: string;
  tools?: string[];
  skills?: string[];
  models?: string[];
  subAgents?: string[];
  temperature?: number;
  allowAllAgents?: boolean;
  allowAllTools?: boolean;
  allowAllSkills?: boolean;
  knowledgeIds?: string[];
}

// 技能相关类型
export interface Skill {
  id: string;
  name: string;
  describe: string;
  type: string;
  isEnabled: boolean;
  agentCount?: number;
}

// 工具相关类型
export interface Tool {
  id: string;
  name: string;
  describe: string;
  type: string;
  url?: string;
  status?: 'connected' | 'disconnected' | 'error';
}

// 团队相关类型
export interface Team {
  id: string;
  name: string;
  status: 'active' | 'idle';
  desc: string;
  orchestrator: {
    name: string;
    role: string;
    color: string;
    bg: string;
  };
  members: string[];
}

// 配置相关类型
export interface AppConfig {
  apiBaseUrl: string;
  wsBaseUrl: string;
  theme: 'dark' | 'light';
  language: 'zh-CN' | 'en-US';
}

// 视图类型
export type ViewType = 'chat' | 'jobs' | 'dashboard' | 'logs' | 'settings' |
                       'teams' | 'agents' | 'skills' | 'mcp' | 'models' | 'workspace' | 'issueBoards' | 'character';
