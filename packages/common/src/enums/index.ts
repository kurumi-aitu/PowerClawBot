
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
    /**
     * AI 询问用户的消息
     */
    AskUser = "AskUser",
    /**
     * 用户回答的消息
     */
    UserAnswer = "UserAnswer",

    /**
     * `智能体` 询问 `智能体` 的消息
     */
    AskAgent = "AskAgent",

    /**
     * 定时器消息
     */
    Timer = "timer",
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


/**
 * 工作流状态
 */
export enum WorkflowState {
    /**
     * 运行中, 正在处理用户消息
     */
    Running = 0,
    /**
     * 本次完整对话结束
     */
    Terminated = 1,

    /**
     * 已完成, 无法继续处理
     */
    Finished = 3,
}


/**
 * 消息通道事件类型
 */
export enum ChannelMessageType {
    /**
     * 通道启动
     */
    ChannelStart = "channel_start",
    /**
     * AI 回答完成
     */
    OnceDone = "once_done",
    /**
     * 用户消息
     */
    UserMessage = "user_message",
    /**
     * 助手消息
     */
    AssistantMessage = "assistant_message",
    /**
     * 错误消息
     */
    Error = "error",
    /**
     * 完成消息
     */
    Done = "done",
    /**
     * 工具调用前事件
     */
    ToolCallBefore = "tool_call_before",
    /**
     * 工具调用成功事件
     */
    ToolCallSuccess = "tool_call_success",
    /**
     * 工具调用失败事件
     */
    ToolCallFailed = "tool_call_failed",
    /**
     * `智能体` 给 `智能体` 发送信息的消息
     */
    AskAgentMessage = "ask_agent_message",

    /**
     * `智能体` 询问 `用户` 的消息
     */
    AskUserMessage = "ask_user_message",

    /**
     * `用户` 回答 `智能体` 的消息
     */
    UserAnswer = "user_answer",
    /**
     * 问题看板回答消息
     */
    IssueBoardReplyMessage = "issue_board_reply_message",
}


/**
 * 工作流堆栈动作类型
 */
export enum WorkflowAction {
    /**
     * 执行用户消息的动作
     */
    runUser = "run_user",
    /**
     * 运行智能体动作
     */
    runAgent = "run_agent",
    /**
     * 运行询问用户动作
     */
    runAskUser = "run_ask_user",
}
