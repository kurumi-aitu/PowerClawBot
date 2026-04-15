import { IAgentBuildMessageContext, ITools, IWorkflowPromptContext, ToolCallContext } from "@xyxandwxx/common";
import path from "path";
import fs from 'node:fs/promises';
import { InputScheme, IParamInfo, IToolsLibrary } from "@xyxandwxx/common";
import Safeify from 'safeify';

export class Tool implements ITools {

    /**
     * 工具参数
     */
    public params: IParamInfo[] | InputScheme = [];

    /**
     * 工具库
     */
    public toolLibrary: IToolsLibrary;

    /**
     * 工具名称
     */
    public name: string = '';

    /**
     * 工具描述
     */
    public describe: string = '';

    /**
     * 工具脚本路径
     */
    public scriptPath : string = '';

    /**
     * 工具类型
     */
    public type: string = 'js';

    /**
     * 是否启用
     */
    public isEnabled: boolean = true;

    constructor(toolLibrary: IToolsLibrary) {
        this.toolLibrary = toolLibrary;
    }

    /**
     * 创建工具
     * @param toolConfig 工具配置
     * @returns 工具实例
     */
    public static async create(toolConfig: any, toolLibrary: IToolsLibrary): Promise<Tool> {
        const tool = new Tool(toolLibrary);
        tool.name = toolConfig.name;
        tool.describe = toolConfig.describe;
        tool.type = toolConfig.type;
        tool.scriptPath = toolConfig.path;
        tool.params = toolConfig.params || [];
        tool.toolLibrary = toolLibrary;
        return tool;
    }
    
    /**
     * 工具执行方法
     * @param args 工具参数
     * @returns 工具执行结果
     */
    public async execute(context: ToolCallContext, args: Map<string, any>): Promise<any> {
        try {
            // 读取脚本文件内容
            const scriptContent = await fs.readFile(this.scriptPath, 'utf-8');
            
            // 创建 Safeify 实例
            const safeify = new Safeify({
                timeout: 5000, // 5秒超时
                asyncTimeout: 10000, // 10秒异步超时
                memoryQuota: 100 * 1024 * 1024, // 100MB内存限制
                unsafe: {
                    modules: {
                        path: 'path',
                        fs: 'fs/promises'
                    }
                }
            });
            
            // 准备参数对象
            const argsObj: Record<string, any> = {};
            args.forEach((value, key) => {
                argsObj[key] = value;
            });
            
            // 执行脚本
            const result = await safeify.run(scriptContent, {
                args: argsObj
            });
            
            // 销毁 Safeify 实例
            await safeify.destroy();
            
            // 返回结果
            return result;
        } catch (error) {
            return `Error executing tool: ${JSON.stringify(error)}`;
        }
    }

}

