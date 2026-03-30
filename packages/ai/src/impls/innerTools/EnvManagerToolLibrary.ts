import { IAgentBuildMessageContext, IParamInfo, IProcessEnvManager, ITools, IToolsLibrary } from "@xyxandwxx/common";

/**
 * 环境管理工具
 */
class EnvManagerTool implements ITools {
    public name: string;
    public describe: string;
    public params: IParamInfo[];
    public toolLibrary: IToolsLibrary;
    private handler: (context: IAgentBuildMessageContext, args: Map<string, any>) => Promise<any>;

    constructor(
        name: string,
        describe: string,
        params: IParamInfo[],
        toolLibrary: IToolsLibrary,
        handler: (context: IAgentBuildMessageContext, args: Map<string, any>) => Promise<any>
    ) {
        this.name = name;
        this.describe = describe;
        this.params = params;
        this.toolLibrary = toolLibrary;
        this.handler = handler;
    }

    async execute(context: IAgentBuildMessageContext, args: Map<string, any>): Promise<any> {
        return this.handler(context, args);
    }
}

/**
 * 环境管理工具库
 */
export class EnvManagerToolLibrary implements IToolsLibrary {
    /**
     * 工具库名称
     */
    public name: string = "envManagerLibrary";

    /**
     * 工具库描述
     */
    public describe: string = "提供Python、Node.js和Shell命令的环境管理和执行功能，包括版本列表查询、命令执行等";

    /**
     * 工具库工具列表
     */
    public tools: ITools[];

    constructor(private envManager: IProcessEnvManager) {
        this.tools = this.initializeTools();
    }

    /**
     * 初始化工具列表
     */
    private initializeTools(): ITools[] {
        return [
            // 1. 运行Python命令工具
            new EnvManagerTool(
                "runPythonCommand",
                "在具有Python环境变量中运行Shell命令，自动设置Python环境变量,如果python版本不存在则会进行下载安装,如果不指定版本则使用默认安装的版本",
                [
                    { name: "command", type: "string", description: "要执行的命令", required: true },
                    { name: "args", type: "array", description: "命令参数数组（可选）", required: false },
                    { name: "shell", type: "string", description: "脚本解释器，如bash、powershell等（可选）", required: false },
                    { name: "version", type: "string", description: "Python版本，如3.9、3.10等（可选）", required: false }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    try {
                        const command = args.get("command") as string;
                        const cmdArgs = args.get("args") as string[] | undefined;
                        const shell = args.get("shell") as string | undefined;
                        const version = args.get("version") as string | undefined;

                        const result = await this.envManager.runShellWithPythonEnv(command, cmdArgs, shell, version);

                        return {
                            success: true,
                            output: result,
                            message: `Python命令执行成功: ${command}`
                        };
                    } catch (error: any) {
                        return {
                            success: false,
                            error: error.message,
                            message: `Python命令执行失败: ${error.message}`
                        };
                    }
                }
            ),

            // 2. 运行Node.js命令工具
            new EnvManagerTool(
                "runNodeCommand",
                "在Node.js环境变量中运行Shell命令，自动设置Node.js环境变量,如果node版本不存在会进行下载安装,如果不指定版本则使用默认安装的版本",
                [
                    { name: "command", type: "string", description: "要执行的命令", required: true },
                    { name: "args", type: "array", description: "命令参数数组（可选）", required: false },
                    { name: "shell", type: "string", description: "脚本解释器，如bash、powershell等（可选）", required: false },
                    { name: "version", type: "string", description: "Node.js版本，如16、18、20等（可选）", required: false }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    try {
                        const command = args.get("command") as string;
                        const cmdArgs = args.get("args") as string[] | undefined;
                        const shell = args.get("shell") as string | undefined;
                        const version = args.get("version") as string | undefined;

                        const result = await this.envManager.runShellWithNodeEnv(command, cmdArgs, shell, version);

                        return {
                            success: true,
                            output: result,
                            message: `Node.js命令执行成功: ${command}`
                        };
                    } catch (error: any) {
                        return {
                            success: false,
                            error: error.message,
                            message: `Node.js命令执行失败: ${error.message}`
                        };
                    }
                }
            ),

            // 3. 运行通用Shell命令工具
            new EnvManagerTool(
                "runShellCommand",
                "运行通用Shell命令，如ls、pwd、mkdir等系统命令",
                [
                    { name: "command", type: "string", description: "要执行的Shell命令", required: true }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    try {
                        const command = args.get("command") as string;
                        const shell = args.get("shell") as string | undefined;

                        const result = await this.envManager.runShellCommand(command, shell);

                        return {
                            success: true,
                            output: result,
                            message: `Shell命令执行成功: ${command}`
                        };
                    } catch (error: any) {
                        return {
                            success: false,
                            error: error.message,
                            message: `Shell命令执行失败: ${error.message}`
                        };
                    }
                }
            ),

            // 4. 列出已安装的Python版本工具
            new EnvManagerTool(
                "listInstalledPythonVersions",
                "列出所有已安装的Python版本",
                [],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    try {
                        const versions = await this.envManager.listInstalledPythonVersions();

                        return {
                            success: true,
                            versions: versions,
                            count: versions.length,
                            message: `找到 ${versions.length} 个已安装的Python版本`
                        };
                    } catch (error: any) {
                        return {
                            success: false,
                            error: error.message,
                            message: `获取Python版本列表失败: ${error.message}`
                        };
                    }
                }
            ),

            // 5. 列出已安装的Node.js版本工具
            new EnvManagerTool(
                "listInstalledNodeVersions",
                "列出所有已安装的Node.js版本",
                [],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    try {
                        const versions = await this.envManager.listInstalledNodeVersions();

                        return {
                            success: true,
                            versions: versions,
                            count: versions.length,
                            message: `找到 ${versions.length} 个已安装的Node.js版本`
                        };
                    } catch (error: any) {
                        return {
                            success: false,
                            error: error.message,
                            message: `获取Node.js版本列表失败: ${error.message}`
                        };
                    }
                }
            )
        ];
    }

    /**
     * 调用工具
     * @param context 智能体构建消息上下文
     * @param toolName 工具名称
     * @param args 工具参数
     */
    public async call(context: IAgentBuildMessageContext, toolName: string, args: Map<string, any>): Promise<any> {
        const tool = this.tools.find(t => t.name === toolName);
        if (!tool) {
            throw new Error(`工具未找到: ${toolName}`);
        }
        return tool.execute(context, args);
    }
}
