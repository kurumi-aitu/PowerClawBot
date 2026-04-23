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

    /**
     * 终止当前正在进行的流式回复
     * 调用此方法会立即中断正在进行的 API 调用，不会继续尝试其他模型或 API Key
     */
    abort(): void;
}

