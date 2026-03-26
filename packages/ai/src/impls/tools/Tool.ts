import { IParamInfo } from "@/datastructs/param";
import { ITools } from "@/common/src/interfaces/ITools";
import path from "path";
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { InputScheme } from "@/common/src";
import { IToolsLibrary } from "@/common/src/interfaces/IToolsLibrary";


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
     * 创建工具
     * @param toolDir 工具目录
     * @returns 工具实例
     */
    public static async create(toolDir : string) : Promise<Tool> {
        const tool = new Tool();
        const toolConfig = path.join(toolDir, 'tool.json');
        if(await fs.access(toolConfig).then(() => true).catch(() => false)){    
            const config = await fs.readFile(toolConfig, 'utf-8');
            const configJson = JSON.parse(config);
            tool.name = configJson.name;
            tool.describe = configJson.describe;
            tool.args = configJson.args;
        }
        tool.scriptPath = path.join(toolDir, 'tool.js');
        return tool;
    }
    
    /**
     * 工具执行方法
     * @param args 工具参数
     * @returns 工具执行结果
     */
    public async execute(args: Map<string, any>): Promise<string> {
        // 创建沙盒对象
        const sandbox = {
            console,
            setTimeout
        };
        const context : vm.Context = vm.createContext(sandbox);
        context.runInContext('console.log("Hello, World!");');
        return context.result;
    }

}

