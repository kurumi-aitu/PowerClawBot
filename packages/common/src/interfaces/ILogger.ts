import { LogLevel } from "../enums/logLevel";

export interface ILogger {
    /**
     * 日志级别
     */
    logLevel : LogLevel;

    /**
     * 记录调试日志
     * @param message 日志消息
     */
    debug(message : string) : void;

    /**
     * 记录信息日志
     * @param message 日志消息
     */
    info(message : string) : void;

    /**
     * 记录警告日志
     * @param message 日志消息
     */
    warn(message : string) : void;

    /**
     * 记录错误日志
     * @param message 日志消息
     */
    error(message : string) : void;


}
