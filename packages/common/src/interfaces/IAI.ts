import { IWorkflowPromptContext } from '@/interfaces/IWorkflowPromptContext';


export interface IAI {

    /**
     * 发送一条消息
     * @param context 上下文
     */
    chat(context: IWorkflowPromptContext) : Promise<void>;


}

