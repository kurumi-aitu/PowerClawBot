import { ChannelMessageEvent } from "@/messages/ChannelMessageEventFactory.js";
import { UserMessage } from "@/messages/message.js";

/**
 * 消息通道接口
 */
export interface IMessageChannel {
    /**
     * 消息通道唯一标识
     */
    id: string;

    /**
     * 启动消息通道
     */
    startChannel() : Promise<void>;

    /**
     * 注册消息事件回调
     * @param event 消息事件
     */
    onEvent(event: ChannelMessageEvent) : Promise<void>;

}

