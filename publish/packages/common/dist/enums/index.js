/**
 * 消息角色
 */
export var MessageRole;
(function (MessageRole) {
    /**
     * 系统消息
     */
    MessageRole["System"] = "system";
    /**
     * 用户消息
     */
    MessageRole["User"] = "user";
    /**
     * 助手消息
     */
    MessageRole["Assistant"] = "assistant";
    /**
     * 工具消息结果
     */
    MessageRole["ToolResult"] = "tool_result";
    /**
     * 命令消息
     */
    MessageRole["Command"] = "command";
    /**
     * 错误消息
     */
    MessageRole["Error"] = "error";
    /**
     * 操作消息
     */
    MessageRole["Option"] = "option";
    /**
     * AI 询问用户的消息
     */
    MessageRole["AskUser"] = "AskUser";
    /**
     * 用户回答的消息
     */
    MessageRole["UserAnswer"] = "UserAnswer";
    /**
     * `智能体` 询问 `智能体` 的消息
     */
    MessageRole["AskAgent"] = "AskAgent";
    /**
     * 定时器消息
     */
    MessageRole["Timer"] = "timer";
})(MessageRole || (MessageRole = {}));
/**
 * 日志级别枚举
 */
export var LogLevel;
(function (LogLevel) {
    /**
     * 调试级别
     */
    LogLevel[LogLevel["Debug"] = 0] = "Debug";
    /**
     * 信息级别
     */
    LogLevel[LogLevel["Info"] = 1] = "Info";
    /**
     * 警告级别
     */
    LogLevel[LogLevel["Warn"] = 2] = "Warn";
    /**
     * 错误级别
     */
    LogLevel[LogLevel["Error"] = 3] = "Error";
})(LogLevel || (LogLevel = {}));
/**
 * 预处理函数调用状态
 */
export var PreCallFunctionStatus;
(function (PreCallFunctionStatus) {
    /**
     * 允许调用
     */
    PreCallFunctionStatus[PreCallFunctionStatus["Allow"] = 0] = "Allow";
    /**
     * 拒绝调用
     */
    PreCallFunctionStatus[PreCallFunctionStatus["Deny"] = 1] = "Deny";
})(PreCallFunctionStatus || (PreCallFunctionStatus = {}));
/**
 * 工作流状态
 */
export var WorkflowState;
(function (WorkflowState) {
    /**
     * 运行中, 正在处理用户消息
     */
    WorkflowState[WorkflowState["Running"] = 0] = "Running";
    /**
     * 本次完整对话结束
     */
    WorkflowState[WorkflowState["Terminated"] = 1] = "Terminated";
    /**
     * 已完成, 无法继续处理
     */
    WorkflowState[WorkflowState["Finished"] = 3] = "Finished";
})(WorkflowState || (WorkflowState = {}));
/**
 * 消息通道事件类型
 */
export var ChannelMessageType;
(function (ChannelMessageType) {
    /**
     * 通道启动
     */
    ChannelMessageType["ChannelStart"] = "channel_start";
    /**
     * AI 回答完成
     */
    ChannelMessageType["OnceDone"] = "once_done";
    /**
     * 用户消息
     */
    ChannelMessageType["UserMessage"] = "user_message";
    /**
     * 助手消息
     */
    ChannelMessageType["AssistantMessage"] = "assistant_message";
    /**
     * 错误消息
     */
    ChannelMessageType["Error"] = "error";
    /**
     * 完成消息
     */
    ChannelMessageType["Done"] = "done";
    /**
     * 工具调用前事件
     */
    ChannelMessageType["ToolCallBefore"] = "tool_call_before";
    /**
     * 工具调用成功事件
     */
    ChannelMessageType["ToolCallSuccess"] = "tool_call_success";
    /**
     * 工具调用失败事件
     */
    ChannelMessageType["ToolCallFailed"] = "tool_call_failed";
    /**
     * `智能体` 给 `智能体` 发送信息的消息
     */
    ChannelMessageType["AskAgentMessage"] = "ask_agent_message";
    /**
     * `智能体` 询问 `用户` 的消息
     */
    ChannelMessageType["AskUserMessage"] = "ask_user_message";
    /**
     * `用户` 回答 `智能体` 的消息
     */
    ChannelMessageType["UserAnswer"] = "user_answer";
})(ChannelMessageType || (ChannelMessageType = {}));
/**
 * 工作流堆栈动作类型
 */
export var WorkflowAction;
(function (WorkflowAction) {
    /**
     * 执行用户消息的动作
     */
    WorkflowAction["runUser"] = "run_user";
    /**
     * 运行智能体动作
     */
    WorkflowAction["runAgent"] = "run_agent";
    /**
     * 运行询问用户动作
     */
    WorkflowAction["runAskUser"] = "run_ask_user";
})(WorkflowAction || (WorkflowAction = {}));
