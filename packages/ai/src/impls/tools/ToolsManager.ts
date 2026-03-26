import { IToolsManager } from "@/common/src/interfaces/IToolsManager";
import { ITools } from "@/common/src/interfaces/ITools";
import fs from "node:fs/promises";
import path from "node:path";
import { ILogger, loggerId, PowerClawConfig, powerClawConfigId } from "@/common/src";
import { autoWired } from "@xyxandwxx/autofac";
import { Tool } from "./Tool";
import { IToolsLibrary } from "@/common/src/interfaces/IToolsLibrary";

export class ToolsManager implements IToolsManager {
    
    /**
     * 工具列表
     */
    public tools: ITools[] = [];

    /**
     * 工具库
     */
    public toolLibrarys: IToolsLibrary[] = [];

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger: ILogger | undefined;

    /**
     * 配置文件
     */
    @autoWired(powerClawConfigId)
    private config: PowerClawConfig | undefined;

    async loadToolsToMemory(): Promise<void> {
        try {
            const toolsDir = path.join(this.config!.rootDir, 'tools');
            const dirExists = await fs.access(toolsDir).then(() => true).catch(() => false);
            if (!dirExists) {
                this.logger?.warn(`Tools directory does not exist: ${toolsDir}`);
                return;
            }
            
            // 读取工具库目录
            const toolLibraryDirs = await fs.readdir(toolsDir, { withFileTypes: true });
            this.logger?.info(`Found ${toolLibraryDirs.length} tool libraries in ${toolsDir}`);
            
            for (const dir of toolLibraryDirs) {
                if (dir.isDirectory()) {
                    const toolLibraryPath = path.join(toolsDir, dir.name);
                    const toolsJsonPath = path.join(toolLibraryPath, 'tools.json');
                    
                    // 检查 tools.json 文件是否存在
                    const toolsJsonExists = await fs.access(toolsJsonPath).then(() => true).catch(() => false);
                    if (!toolsJsonExists) {
                        console.warn(`tools.json not found in ${toolLibraryPath}`);
                        continue;
                    }
                    
                    // 读取 tools.json 文件
                    const toolsJsonContent = await fs.readFile(toolsJsonPath, 'utf-8');
                    const toolsConfig = JSON.parse(toolsJsonContent);
                    
                    // 加载工具
                    if (toolsConfig.tools && Array.isArray(toolsConfig.tools)) {
                        for (const toolConfig of toolsConfig.tools) {
                            // 构建完整的脚本路径
                            const scriptPath = path.join(toolLibraryPath, toolConfig.path);
                            const scriptExists = await fs.access(scriptPath).then(() => true).catch(() => false);
                            if (!scriptExists) {
                                this.logger?.warn(`Tool script not found: ${scriptPath}`);
                                continue;
                            }
                            
                            // 创建工具实例
                            const tool = await Tool.create({
                                ...toolConfig,
                                path: scriptPath
                            });
                            
                            // 添加到工具列表
                            this.tools.push(tool);
                        }
                    }
                }
            }
            
            console.log(`Loaded ${this.tools.length} tools`);
            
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
