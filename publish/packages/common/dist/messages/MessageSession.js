/**
 * 运行的智能体类型
 */
export var RunAgentType;
(function (RunAgentType) {
    /**
     * 普能体
     */
    RunAgentType["Agent"] = "agent";
    /**
     * 群智能体
     */
    RunAgentType["Group"] = "group";
})(RunAgentType || (RunAgentType = {}));
/**
 * 消息运行类型
 */
export var MessageRunType;
(function (MessageRunType) {
    /**
     * 智能体或群智能体
     */
    MessageRunType["ToAgentOrGroup"] = "toAgentOrGroup";
    /**
     * 消息总线
     */
    MessageRunType["MessageBus"] = "messageBus";
})(MessageRunType || (MessageRunType = {}));
