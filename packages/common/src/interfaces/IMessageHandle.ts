import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext";


export interface IMessageHandle {

    /**
     * 处理用户消息
     * @param message 用户消息内容
     * @param context 工作流上下文
     */
    onUserMessage(message : String, context : IAgentBuildMessageContext) : Promise<boolean>;
    

}

