# 基于Go语言的，power-claw-bot 架构搭建

## 需要的技术
- 基于 `ore` 的 DI 框架

## 基础项目
1. gateway  (网关项目, 作为服务启动)
2. common   (公共接口的定义，和公共的数据结构定义)
3. logger   (日志项目, 用于记录服务运行时的日志)

## 几个主要接口的定义
1. ILogger (目前只有ts的定义)
``` typescript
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

```
需要在 `common` 项目中定义 `ILogger` 接口,在 `logger` 项目中实现 `ILogger` 接口.并且在 `gateway` 项目中注入 `ILogger` 接口.

