
/**
 * 消息角色
 */
export enum MessageRole {
    /**
     * 系统消息
     */
    System = "system",
    /**
     * 用户消息
     */
    User = "user",
    /**
     * 助手消息
     */
    Assistant = "assistant",
    /**
     * 工具消息结果
     */
    ToolResult = "tool_result",
    /**
     * 命令消息
     */
    Command = "command",
    /**
     * 错误消息
     */
    Error = "error",
    /**
     * 操作消息
     */
    Option = "option",
}


/**
 * 日志级别枚举
 */
export enum LogLevel {
    /**
     * 调试级别
     */
    Debug = 0,
    /**
     * 信息级别
     */
    Info = 1,
    /**
     * 警告级别
     */
    Warn = 2,
    /**
     * 错误级别
     */
    Error = 3,
}



/**
 * 预处理函数调用状态
 */
export enum PreCallFunctionStatus {

    /**
     * 允许调用
     */
    Allow = 0,
    /**
     * 拒绝调用
     */
    Deny = 1,
}

