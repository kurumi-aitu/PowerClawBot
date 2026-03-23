import { IToolsManager } from "@/common/src/interfaces/IToolsManager";
import { ITools } from "@/common/src/interfaces/ITools";
import fs from "node:fs/promises";
import path from "node:path";
import { Config } from "@/config";
import { autoWired } from "@dfjs/auto-ioc";
import { configId } from "@/serviceId";
import { ToolMessage } from "@/messages/message";

export class ToolsManager implements IToolsManager {
    
    /**
     * 已具目录
     */
    public tools: ITools[] = [];

    /**
     * 配置文件
     */
    @autoWired(configId)
    private config: Config | undefined;

    async loadToolsToMemory(): Promise<void> {
        try {
            const dirExists = await fs.access(this.config!.toolsDir).then(() => true).catch(() => false);
            if (!dirExists) {
                console.warn(`Tools directory does not exist: ${this.config!.toolsDir}`);
                return;
            }
            
            
            
        } catch (error) {
            console.error('Failed to load tools:', error);
        }
    }

    async getTool(toolName: string): Promise<ITools> {
        const tool = this.tools.find(t => t.name === toolName);
        if (!tool) {
            throw new Error(`Tool not found: ${toolName}`);
        }
        return tool;
    }

    /**
     * 执行工具
     * @param toolName 工具名称
     * @param args 工具参数
     * @returns 工具执行结果
     */
    public async executeTool(toolName: string, args: Map<string, any>): Promise<string> {
        const tool = await this.getTool(toolName);
        return tool.execute(args);
    }


}
