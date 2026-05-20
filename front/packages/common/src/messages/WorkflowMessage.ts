import { ChannelMessageDataType } from './ChannelMessageEventFactory';
import { WorkflowAction } from "@/enums";


export interface WorkflowStackMessage {
    /**
     * 操作智能体
     */
    agent : string;
    /**
     * 是从哪个执行堆栈延生的
     */
    fromStackIndex : number;
}

/**
 * 工作流堆栈用户消息
 */
export interface WorkflowActionRunUserMessage extends WorkflowStackMessage {
    /**
     * 用户消息内容
     */
    message : string;
}


/**
 * 工作流的堆栈动作
 */
export interface WorkflowActionRunAgentMessage extends WorkflowStackMessage {
    /**
     * 被哪个智能体调用的，如果是用户调用则为 undefined
     */
    fromAgent : string;
    /**
     * 如果是被智能体调用更多情况下，需要记住调用智能体使用的哪个工具id来调用的，当被调用智能体运行结束后需要把结果作为工具的结果赋值
     */
    functionCallId : string;
    /**
     * 发送给智能体的消息内容
     */
    message : string;
}

export interface WorkflowActionRunAskUserMessage extends WorkflowStackMessage {
    /**
     * 询问用户的消息内容
     */
    askMessage : string;
    /**
     * 提供给用户选择的方案/选项列表，或者给用户提供信息列表
     */
    items? : string[];
    /**
     * 当前智能体使用哪个工具进行询问的用户信息
     */
    functionCallId : string;
}

/**
 * 工作流堆栈消息数据类型
 */
export interface WorkflowActionMessageDataType {
   [WorkflowAction.runAgent] : WorkflowActionRunAgentMessage;
    [WorkflowAction.runAskUser] : WorkflowActionRunAskUserMessage;
    [WorkflowAction.runUser] : WorkflowActionRunUserMessage;
}




/**
 * 当前工作流堆栈,记录在这个执行堆栈中，是哪个智能体正在哪个消息中执行哪个工具函数
 */
export interface IWorkflowStack {
    /**
     * 堆栈序号
     */
    index : number;

    /**
     * 堆栈动作
     */
    action : WorkflowAction;

    /**
     * 动作消息
     */
    message : WorkflowActionRunAgentMessage
    | WorkflowActionRunAskUserMessage
    | WorkflowActionRunUserMessage;

    /**
     * 是否开始运行了当前堆栈动作
     */
    isStart: boolean;
}

/**
 * 创建工作流堆栈消息
 * @param index 堆栈序号
 * @param action 动作
 * @param message 消息
 * @returns 
 */
export function createWorkflowStackMessage<T extends WorkflowAction>(index : number, action: T, message: WorkflowActionMessageDataType[T]) {
    return {
        index,
        action,
        message,
        isStart: false
    }
}

/**
 * 添加工作流堆栈消息
 * @param stacks 工作流堆栈数组
 * @param action 动作
 * @param message 消息
 */
export function pushToWorkflowStackMessage<T extends WorkflowAction>(stacks : IWorkflowStack[], 
    action: T, message: WorkflowActionMessageDataType[T]) {
    stacks.push(createWorkflowStackMessage(stacks.length, action, message));
}   



