import { MessageRole } from "@/enums";

export class BaseMessage {
    /**
     * 消息角色
     */
    public role: MessageRole;
    /**
     * 消息内容
     */
    public content: string;

    /**
     * 消息构造函数
     * @param role 消息角色
     * @param content 消息内容
     */
    constructor(role: MessageRole, content: string) {
        this.role = role;
        this.content = content;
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

export class AssistantMessage extends BaseMessage {
    /**
     * 助手消息函数调用
     */
    public toolCall: CallFunction | undefined = undefined;

    constructor(content: string, functionCall?: CallFunction) {
        super(MessageRole.Assistant, content);
        this.toolCall = functionCall;
    }
}

export class UserMessage extends BaseMessage {
    constructor(content: string) {
        super(MessageRole.User, content);
    }
}

export class ToolMessage extends BaseMessage {
    /**
     * 工具消息函数调用
     */
    public functionCall: CallFunction | undefined = undefined;


    constructor(content: string, functionCall?: CallFunction) {
        super(MessageRole.Tool, content);
        this.functionCall = functionCall;
    }
}

