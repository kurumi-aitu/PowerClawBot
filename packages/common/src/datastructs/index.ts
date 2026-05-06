import { IAgentBuildMessageContext } from '@/interfaces/IWorkflowPromptContext.js';
import { IWorkflowStack } from '@/messages/WorkflowMessage';

export * from '@/datastructs/tables/index.js';
export * from '@/messages/ChannelMessageEventFactory.js';

/**
 * 工具参数信息
 */
export interface IParamInfo {
    /**
     * 参数名称
     */
    name: string;
    /**
     * 参数类型
     */
    type: 'string' | 'number' | 'boolean' | 'array' | 'object';
    /**
     * 参数描述
     */
    description: string;
    /**
     * 是否必填
     */
    required: boolean;
    /**
     * 默认值
     */
    default?: any;
    /**
     * 可选值
     */
    enum?: string[];
}


/**
 * 智能体使用模型信息
 */
export interface AgentUseModel {
    /**
     * 模型ID
     */
    id: string;
    /**
     * 温度
     */
    temperature?: number;
}

/**
 * 调用使用情况
 */
export class CallUsage {
    /**
     * 总调用次数
     */
    public totals: number = 0;

    /**
     * 工具调用统计
     */
    public success : Map<string, number> = new Map();

    /**
     * 工具调用失败统计
     */
    public fail : Map<string, number> = new Map();
    
    /**
     * 添加成功调用
     * @param callName 谥具名称（或技能名称）
     */
    public addSuccess(callName: string) {
        this.success.set(callName, (this.success.get(callName) || 0) + 1);
        this.totals++;
    }

    /**
     * 添加失败调用
     * @param callName 谥具名称（或技能名称）
     */
    public addFail(callName: string) {
        this.fail.set(callName, (this.fail.get(callName) || 0) + 1);
        this.totals++;
    }
}

/**
 * 工具调用上下文
 */
export interface ToolCallContext {
    /**
     * 工具名称
     */
    toolName: string;
    /**
     * 工具调用ID
     */
    toolCallId : string;
    /**
     * 调用工具的执行上下文
     */
    context : IAgentBuildMessageContext;
    /**
     * 执行堆栈
     */
    stacks: IWorkflowStack[];
}


/**
 * 工作流上下文历史记录头
 * 用于存储工作流上下文的历史记录，包括会话ID、用户名、调用工具的次数等。
 */
export interface WorkflowContextHistoryHeader {
    /**
     * 会话ID
     */
    sessionId: string;

    /**
     * 用户名
     */
    username: string;

    /**
     * 创建时间
     */
    timestamp: number;

    /**
     * 会话标题
     */
    title?: string;
}
