import { ModelInfo } from "@/config/ModelInfo.js";
import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext.js";
import { AssistantMessage } from "@/messages/message.js";


/**
 * 模型接口
 */
export interface IModel {

    /**
     * 发送一条消息
     * @param context 上下文
     * @returns 模型回复的消息
     */
    chat(context: IAgentBuildMessageContext) : Promise<AssistantMessage>;
}

