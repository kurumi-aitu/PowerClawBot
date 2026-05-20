let _handler = null;
/**
 * 设置全局通知处理器
 * @param handler 通知处理器
 */
export function setNotifyHandler(handler) {
    _handler = handler;
}
/**
 * 获取当前通知处理器
 */
export function getNotifyHandler() {
    return _handler;
}
/**
 * 发送通知
 * @param type 通知类型
 * @param message 消息内容
 */
export function notify(type, message) {
    _handler?.[type]?.(message);
}
