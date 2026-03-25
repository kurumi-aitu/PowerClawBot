import { MessageRole } from "@/enums";

export interface BaseMessage {
    /**
     * 消息角色
     */
    role: MessageRole;
    /**
     * 消息内容
     */
    content: string;
    /**
     * 推理的消息内容
     */
    reasonContent: string;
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

export interface AssistantMessage extends BaseMessage {

    /**
     * 助手消息函数调用列表
     */
    toolCalls: CallFunction[] | undefined;
}

export interface UserMessage extends BaseMessage {
  
}

export interface ToolResultMessage extends BaseMessage {
    /**
     * 工具消息函数调用ID
     */
    callId: string;
}

