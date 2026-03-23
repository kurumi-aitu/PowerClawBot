import { IMessageChannel } from "./IMessageChannel";
import { IMessageHandle } from "./IMessageHandle";


export interface IAI {

    /**
     * 新建一个聊天会话
     */
    newChat(): void;

    /**
     * 发送一条消息
     * @param message 消息内容
     */
    chat(message : String) : Promise<void>;

    /**
     * 设置消息通道
     * @param channel 消息通道
     */
    setMessageChannel(channel : IMessageChannel) : void;

    /**
     * 添加消息处理回调
     * @param handle 消息处理回调
     */
    addMessageHandle(handle : IMessageHandle) : void;

    /**
     * 移除消息处理回调
     * @param handle 消息处理回调
     */
    removeMessageHandle(handle : IMessageHandle) : void;
}

