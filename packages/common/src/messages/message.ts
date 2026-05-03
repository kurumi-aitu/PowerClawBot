import { MessageRole } from "@/enums/index.js";
import { v4 as uuidv4 } from 'uuid';

/**
 * 格式化日期
 * @param date 日期对象
 * @returns 格式化后的日期字符串
 */
function formatDate(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}


export class BaseMessage {
    /**
     * 消息ID
     */
    public id: string = uuidv4();
    /**
     * 消息角色
     */
    public role: MessageRole;
    /**
     * 消息内容
     */
    public content: string;
    /**
     * 推理的消息内容
     */
    public reasonContent: string;
    /**
     * 消息时间戳
     */
    public timestamp: number = Date.now();

    /**
     * 构造函数
     * @param role 消息角色
     * @param content 消息内容
     * @param reasonContent 推理的消息内容
     */
    constructor(role: MessageRole, content: string, reasonContent?: string) {
        this.role = role;
        this.content = content;
        this.reasonContent = reasonContent || "";
    }
}

/**
 * 时间戳
 */
export class TimerMessage extends BaseMessage {
    
    constructor() {
        // todo 转换到 yyyy-MM-dd HH:mm:ss
        super(MessageRole.Timer, `当前最新时间: ${formatDate()}`);
    }
}

export interface CallFunction {
    /**
     * 函数ID
     */
    id: string;
    /**
     * 函数名称
     */
    name: string;
    /**
     * 函数参数
     */
    arguments: string;

}

export interface TokensUsage {
    /**
     * 提示词使用的 token 数量
     */
    promptTokens: number;
    /**
     * 完成消息使用的 token 数量
     */
    completionTokens: number;
    /**
     * 总 token 数量
     */
    totalTokens: number;

    /**
     * 缓存命中的 token 数量
     */
    cacheTokens: number;
}

export class AssistantMessage extends BaseMessage {

    /**
     * 助手消息函数调用列表
     */
    toolCalls: CallFunction[] | undefined;

    /**
     * Token 使用统计
     */
    usage?: TokensUsage;
    
    /**
     * 使用的模型ID
     */
    useModelId? : string

    /**
     * 构造函数
     * @param content 消息内容
     * @param reasonContent 推理的消息内容
     */
    constructor(content: string, reasonContent?: string) {
        super(MessageRole.Assistant, content, reasonContent);
    }
}

/**
 * 文件附件信息
 */
export interface DocumentInfo {
    /**
     * 文件名称
     */
    fileName : string;

    /**
     * 本地路径
     */
    localPath : string;

    /**
     * 网络请求地址
     */
    url: string;
}

/**
 * 用户输入的消息
 */
export class UserMessage extends BaseMessage {

    /**
     * 智能体名称
     */
    public agent: string;
    /**
     * 文档列表
     */
    public documents?: DocumentInfo[];

    /**
     * 构造函数
     * @param content 消息内容
     * @param agent 智能体名称
     * @param documents 文档列表
     */
    constructor(content: string, agent: string, documents?: DocumentInfo[]) {
        super(MessageRole.User, content);
        this.agent = agent;
        this.documents = documents;
    }
}
/**
 * 记录 `fromAgent` 询问 `toAgent` 的消息
 */
export class AskAgentMessage extends BaseMessage {
    /**
     * 来源智能体名称
     */
    public fromAgent: string;
    /**
     * 目标智能体名称
     */
    public toAgent: string;
    /**
     * 构造函数
     * @param content 消息内容
     * @param fromAgent 来源智能体名称
     * @param toAgent 目标智能体名称
     */
    constructor(content: string, fromAgent : string, toAgent : string) {
        super(MessageRole.AskAgent, content);
        this.fromAgent = fromAgent;
        this.toAgent = toAgent;
    }
}

export class ToolResultMessage extends BaseMessage {
    /**
     * 工具消息函数调用ID
     */
    public callId: string;

    /**
     * 是否成功
     */
    public success: boolean;
    /**
     * 构造函数
     * @param callId 工具消息函数调用ID
     * @param content 消息内容
     * @param success 是否成功
     */
    constructor(callId: string, content: string, success : boolean) {
        super(MessageRole.ToolResult, content);
        this.callId = callId;
        this.success = success;
    }
}

/**
 * AI 询问用户的消息结构
 */
export class AskUserMessage extends BaseMessage {
    /**
     * 智能体名称
     */
    agent: string;
    /**
     * 构造函数
     * @param content 消息内容
     * @param reasonContent 推理的消息内容
     */
    constructor(content: string, agent: string) {
        super(MessageRole.AskUser, content);
        this.agent = agent;
    }
}
/**
 * 用户回答的消息结构
 */
export class UserAnswer extends BaseMessage {
    /**
     * 构造函数
     * @param content 消息内容
     * @param reasonContent 推理的消息内容
     */
    constructor(content: string) {
        super(MessageRole.UserAnswer, content);
    }
}

/**
 * 命令消息
 */
export class CommandMessage extends BaseMessage {
    
    constructor(content : string, reasonContent?: string) {
        super(MessageRole.Command, content, reasonContent);
    }
}

export class ErrorMessage extends BaseMessage {
    /**
     * 构造函数
     * @param content 消息内容
     */
    constructor(content: string) {
        super(MessageRole.Error, content);
    }
}

export class OptionMessage extends BaseMessage {
    /**
     * 构造函数
     * @param content 消息内容
     */
    constructor(content: string) {
        super(MessageRole.Option, content);
    }
}






