import { ToolCallContext } from "@/datastructs/index.js";
import { ITools } from "./ITools.js";
import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext.js";

/**
 * 工具库接口
 */
export interface IToolsLibrary {
    /**
     * 工具库名称
     */
    name : string;

    /**
     * 工具库描述
     */
    describe : string;

    /**
     * 工具库工具列表
     */
    tools : ITools[];

    /**
     * 调用工具
     * @param context 工具调用上下文
     * @param args 工具参数
     */
    call(context : ToolCallContext, args : Record<string, any>): Promise<any>;
}

