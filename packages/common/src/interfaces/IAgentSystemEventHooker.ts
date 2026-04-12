import { PreCallFunctionStatus } from "../enums/index.js";
import { IAgent } from "./IAgent.js";
import { IAgentBuildMessageContext } from "./IWorkflowPromptContext.js";





/**
 * 智能体系统事件钩子接口
 */
export interface IAgentSystemEventHooker {

    /**
     * 注册开始运行智能体事件监听器
     * @param handler 事件处理函数
     * @returns 取消注册的函数
     */
    onStartRunAgent: (handler: (userMessage: string, toAgent: IAgentBuildMessageContext, fromAuthor: 'user' | 'agent') => Promise<void>) => () => void;

    /**
     * 发送运行智能体事件
     * @param userMessage 用户消息
     * @param toAgent 智能体上下文
     * @param fromAuthor  消息来源
     * @returns
     */
    sendStartRunAgentEvent: (userMessage: string, toAgent : IAgentBuildMessageContext, fromAuthor : 'user' | 'agent') => Promise<void>;

    /**
     * 注册结束运行智能体事件监听器
     * @param handler 事件处理函数
     * @returns 取消注册的函数
     */
    onEndRunAgent: (handler: (assistantMessage: string, toAgent: IAgentBuildMessageContext, fromAuthor: 'user' | 'agent') => Promise<void>) => () => void;

    /**
     * 发送运行智能体事件
     * @param assistantMessage 智能体消息
     * @param toAgent 智能体上下文
     * @param fromAuthor  消息来源
     * @returns 事件
     */
    sendEndRunAgentEvent: (assistantMessage: string, toAgent : IAgentBuildMessageContext, fromAuthor : 'user' | 'agent') => Promise<void>;

    /**
     * 注册开始调用函数事件监听器
     * @param handler 事件处理函数
     * @returns 取消注册的函数
     */
    onStartCallFunction: (handler: (agentContext: IAgentBuildMessageContext, functionParam: Map<string, any>, functionName: string, callId: string) => Promise<PreCallFunctionStatus>) => () => void;

    /**
     * 发送预处理函数调用事件
     * @param agentContext 智能体上下文
     * @param functionParam 函数参数
     * @param functionName 函数名
     * @returns 事件
     */
    sendStartCallFunctionEvent: (agentContext : IAgentBuildMessageContext, functionParam: Map<string, any>, functionName: string, callId: string) => Promise<PreCallFunctionStatus>;

    /**
     * 注册结束调用函数事件监听器
     * @param handler 事件处理函数
     * @returns 取消注册的函数
     */
    onEndCallFunction: (handler: (callResult: string, agentContext: IAgentBuildMessageContext, functionName: string, callId: string) => Promise<void>) => () => void;

    /**
     * 发送调用函数事件
     * @param functionMessage 函数消息
     * @param toAgent 智能体上下文
     * @param fromAuthor  消息来源
     * @returns 事件
     */
    sendEndCallFunctionEvent: (callResult: string, agentContext : IAgentBuildMessageContext, functionName: string, callId: string) => Promise<void>;

}