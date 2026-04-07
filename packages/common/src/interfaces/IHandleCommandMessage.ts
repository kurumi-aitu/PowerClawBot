import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext.js";

/**
 * 处理命令消息的接口
 */
export interface IHandleCommandMessage {

    /**
     * 尝试处理命令消息
     * @param message 命令消息内容
     * @param context 工作流上下文
     * @return 是否成功处理命令消息
     */
    onInputCommandMessage(message : String, context : IAgentBuildMessageContext) : Promise<boolean>;


}

