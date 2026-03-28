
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
     */
    onceDone() : Promise<void>;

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

