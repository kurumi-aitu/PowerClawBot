import { ToolMessage } from "@/messages/message";
import { ITools } from "./ITools";


export interface IToolsManager {
    /**
     * 已加载的工具
     */
    tools: ITools[];
    
    /**
     * 加载工具到内存
     */
    loadToolsToMemory(): Promise<void>;

    /**
     * 加载工具
     */
    getTool(toolName : string): Promise<ITools>;

    /**
     * 执行工具
     */
    executeTool(toolName: string, args: Map<string, any>): Promise<string>;

}

