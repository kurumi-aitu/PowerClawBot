import { ITools } from "./ITools";
import { IToolsLibrary } from "./IToolsLibrary";

/**
 * 工具管理器
 */
export interface IToolsManager {
    /**
     * 已加载的工具
     */
    tools: ITools[];

    /**
     * 工具库
     */
    toolLibrarys: IToolsLibrary[];
    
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

