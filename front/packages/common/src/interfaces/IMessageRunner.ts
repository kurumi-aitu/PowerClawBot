import { MessageSession } from "@/messages/MessageSession";
import { ISessionRuntime } from "./IAgentRuntime";


/**
 * 消息引擎运行器接口
 */
export interface IMessageRunner {

    /**
     * 启动一个 常驻的会话 服务
     * @param username 用户名
     * @param sessionId 会话 ID
     */
    startSessionService(username: string, sessionId: string) : Promise<void>;

    /**
     * 停止一个 常驻的会话 服务
     * @param username 用户名
     * @param sessionId 会话 ID
     */
    stopSessionService(username: string, sessionId: string) : Promise<void>;

    /** 
     * 获取会话运行时实例
     * @param username 用户名
     * @param sessionId 会话 ID
     * @returns 会话运行时实例
     */
    getSessionRuntime(username: string, sessionId: string) : Promise<ISessionRuntime | undefined>;

    /**
     * 运行一个消息会话
     * @param message 消息会话
     */
    runSessionMessage(message : MessageSession) : Promise<void>;

    
}

