import { MessageRole } from "../enums/index.js";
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
    id = uuidv4();
    /**
     * 消息角色
     */
    role;
    /**
     * 消息内容
     */
    content;
    /**
     * 推理的消息内容
     */
    reasonContent;
    /**
     * 消息时间戳
     */
    timestamp = Date.now();
    /**
     * 构造函数
     * @param role 消息角色
     * @param content 消息内容
     * @param reasonContent 推理的消息内容
     */
    constructor(role, content, reasonContent) {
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
export class AssistantMessage extends BaseMessage {
    /**
     * 助手消息函数调用列表
     */
    toolCalls;
    /**
     * Token 使用统计
     */
    usage;
    /**
     * 使用的模型ID
     */
    useModelId;
    /**
     * 构造函数
     * @param content 消息内容
     * @param reasonContent 推理的消息内容
     */
    constructor(content, reasonContent) {
        super(MessageRole.Assistant, content, reasonContent);
    }
}
/**
 * 用户输入的消息
 */
export class UserMessage extends BaseMessage {
    /**
     * 智能体名称
     */
    agent;
    /**
     * 文档列表
     */
    documents;
    /**
     * 构造函数
     * @param content 消息内容
     * @param agent 智能体名称
     * @param documents 文档列表
     */
    constructor(content, agent, documents) {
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
    fromAgent;
    /**
     * 目标智能体名称
     */
    toAgent;
    /**
     * 构造函数
     * @param content 消息内容
     * @param fromAgent 来源智能体名称
     * @param toAgent 目标智能体名称
     */
    constructor(content, fromAgent, toAgent) {
        super(MessageRole.AskAgent, content);
        this.fromAgent = fromAgent;
        this.toAgent = toAgent;
    }
}
export class ToolResultMessage extends BaseMessage {
    /**
     * 工具消息函数调用ID
     */
    callId;
    /**
     * 是否成功
     */
    success;
    /**
     * 构造函数
     * @param callId 工具消息函数调用ID
     * @param content 消息内容
     * @param success 是否成功
     */
    constructor(callId, content, success) {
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
    agent;
    /**
     * 构造函数
     * @param content 消息内容
     * @param reasonContent 推理的消息内容
     */
    constructor(content, agent) {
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
    constructor(content) {
        super(MessageRole.UserAnswer, content);
    }
}
/**
 * 命令消息
 */
export class CommandMessage extends BaseMessage {
    constructor(content, reasonContent) {
        super(MessageRole.Command, content, reasonContent);
    }
}
export class ErrorMessage extends BaseMessage {
    /**
     * 构造函数
     * @param content 消息内容
     */
    constructor(content) {
        super(MessageRole.Error, content);
    }
}
export class OptionMessage extends BaseMessage {
    /**
     * 构造函数
     * @param content 消息内容
     */
    constructor(content) {
        super(MessageRole.Option, content);
    }
}
