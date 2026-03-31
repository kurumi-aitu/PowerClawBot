import { LogLevel } from "../enums";

export interface ILogger {
    /**
     * 日志级别
     */
    logLevel : LogLevel;

    /**
     * 记录调试日志
     * @param message 日志消息
     */
    debug(...message: any[]) : void;

    /**
     * 记录信息日志
     * @param message 日志消息
     */
    info(...message: any[]) : void;

    /**
     * 记录警告日志
     * @param message 日志消息
     */
    warn(...message: any[]) : void;

    /**
     * 记录错误日志
     * @param message 日志消息
     */
    error(...message: any[]) : void;
    
    /**
     * 注册日志回调函数
     * @param callback 回调函数
     */
    registerCallback(callback : (message: string) => void) : void;

    /**
     * 注销日志回调函数
     * @param callback 回调函数
     */
    unregisterCallback(callback : (message: string) => void) : void;
}
