
/**
 * 消息通道接口
 */
export interface IMessageChannel {
    // /**
    //  * 注册消息接收回调
    //  * @param callback 消息接收回调
    //  */
    // onMessage : ((message : String) => Promise<void>) | undefined;

    /**
     * 发送一条消息
     * @param message 消息内容
     */
    message(message : String) : Promise<void>;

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

