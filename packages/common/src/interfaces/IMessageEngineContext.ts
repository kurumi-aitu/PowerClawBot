import { MessageSession } from "@/messages/MessageSession";
import { IMessageChannel } from "./IMessageChannel";

/**
 * 消息引擎上下文
 */
export interface IMessageEngineContext {
    
    /**
     * 运行消息引擎
     */
    run(session : MessageSession, messageChannel : IMessageChannel) : Promise<void>;
}

