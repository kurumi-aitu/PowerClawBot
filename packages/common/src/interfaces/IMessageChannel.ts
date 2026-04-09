import { IAgent } from "./IAgent.js";

/**
 * 消息通道接口
 */
export interface IMessageChannel {
    /**
     * 启动消息通道
     */
    startChannel() : Promise<void>;

    /**
     * ai 一次回答结束
     * @param agent 智能体
     */
    onceDone(agent : IAgent) : Promise<void>;
    
    /**
     * 发送一条用户消息
     * @param from 消息来源(用户 | 智能体)
     * @param fromAgent 消息来源的智能体 假如 from 为 agent, 则 fromAgent 为 agent 的名称, 否则这个字段为unde
     * @param message 消息内容
     * @param agent 智能体
     */
    userMessage(from : 'user' | 'agent', message : String, agent : IAgent, fromAgent? : IAgent) : Promise<void>;

    /**
     * 发送一条消息
     * @param message 消息内容
     * @param agent 智能体
     */
    assistantMessage(message : String, agent : IAgent) : Promise<void>;

    /**
     * 发送一条错误消息
     * @param error 错误内容
     */
    error(error : String) : Promise<void>;

    /**
     * 发送一条完成消息
     */
    done() : Promise<void>;

}

