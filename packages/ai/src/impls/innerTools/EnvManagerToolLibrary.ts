import { IAgentBuildMessageContext, IParamInfo, IProcessEnvManager, ITools, IToolsLibrary, ToolCallContext } from "@xyxandwxx/common";
import * as os from "os";

/**
 * 环境管理工具
 */
class EnvManagerTool implements ITools {
    public name: string;
    public describe: string;
    public params: IParamInfo[];
    public toolLibrary: IToolsLibrary;
    private handler: (context: ToolCallContext, args: Record<string, any>) => Promise<any>;

    constructor(
        name: string,
        describe: string,
        params: IParamInfo[],
        toolLibrary: IToolsLibrary,
        handler: (context: ToolCallContext, args: Record<string, any>) => Promise<any>
    ) {
        this.name = name;
        this.describe = describe;
        this.params = params;
        this.toolLibrary = toolLibrary;
        this.handler = handler;
    }

    async execute(context: ToolCallContext, args: Record<string, any>): Promise<any> {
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
                    { name: "version", type: "string", description: "Python版本，如3.9、3.10等（可选）", required: false },
                    { name: "cwd", type: "string", description: "命令行的当前工作目录（可选）", required: false },
                    { name: "timeoutMs", type: "number", description: "超时时间（毫秒），默认30000，超出后强制终止并返回已收集的输出", required: false }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const command = args["command"] as string;
                    const cmdArgs = args["args"] as string[] | undefined;
                    const shell = args["shell"] as string | undefined;
                    const version = args["version"] as string | undefined;
                    const cwd = args["cwd"] as string | undefined;
                    const timeoutMs = args["timeoutMs"] as number | undefined;

                    const result = await this.envManager.runShellWithPythonEnv(command, cmdArgs, shell, version, cwd, timeoutMs);

                    return {
                        stdout: result.stdout,
                        stderr: result.stderr,
                        killed: result.killed,
                        message: result.killed
                            ? `Python命令执行超时（${timeoutMs || 30000}ms），已强制终止: ${command}`
                            : `Python命令执行成功: ${command}`
                    };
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
                    { name: "version", type: "string", description: "Node.js版本，如16、18、20等（可选）", required: false },
                    { name: "cwd", type: "string", description: "命令行的当前工作目录（可选）", required: false },
                    { name: "timeoutMs", type: "number", description: "超时时间（毫秒），默认30000，超出后强制终止并返回已收集的输出", required: false }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const command = args["command"] as string;
                    const cmdArgs = args["args"] as string[] | undefined;
                    const shell = args["shell"] as string | undefined;
                    const version = args["version"] as string | undefined;
                    const cwd = args["cwd"] as string | undefined;
                    const timeoutMs = args["timeoutMs"] as number | undefined;

                    const result = await this.envManager.runShellWithNodeEnv(command, cmdArgs, shell, version, cwd, timeoutMs);

                    return {
                        stdout: result.stdout,
                        stderr: result.stderr,
                        killed: result.killed,
                        message: result.killed
                            ? `Node.js命令执行超时（${timeoutMs || 30000}ms），已强制终止: ${command}`
                            : `Node.js命令执行成功: ${command}`
                    };
                }
            ),

            // 3. 运行Shell命令工具（根据平台自动选择解释器）
            new EnvManagerTool(
                "runBashCommand",
                (() => {
                    const platform = os.platform();
                    const platformDesc = platform === "win32"
                        ? "Windows (使用PowerShell)"
                        : platform === "darwin"
                            ? "macOS (使用Bash/Zsh)"
                            : "Linux (使用Bash/Shell)";
                    return `在系统默认Shell中运行命令。当前平台: ${platformDesc}，支持标准Shell语法和管道操作`;
                })(),
                [
                    { name: "command", type: "string", description: "要执行的Shell命令", required: true },
                    { name: "cwd", type: "string", description: "命令行的当前工作目录（可选）", required: false },
                    { name: "timeoutMs", type: "number", description: "超时时间（毫秒），默认30000，超出后强制终止并返回已收集的输出", required: false }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const command = args["command"] as string;
                    const cwd = args["cwd"] as string | undefined;
                    const timeoutMs = args["timeoutMs"] as number | undefined;
                    const platform = os.platform();
                    const shell = platform === "win32" ? "powershell" : "bash";
                    const shellName = platform === "win32" ? "PowerShell" : platform === "darwin" ? "Bash" : "Shell";

                    const result = await this.envManager.runShellCommand(command, shell, cwd, timeoutMs);

                    return {
                        killed: result.killed,
                        stdout: result.stdout,
                        stderr: result.stderr,
                        message: result.killed
                            ? `${shellName}命令执行超时（${timeoutMs || 30000}ms），已强制终止: ${command}`
                            : `${shellName}命令执行成功: ${command}`
                    };
                }
            ),

            // 4. 列出已安装的Python版本工具
            new EnvManagerTool(
                "listInstalledPythonVersions",
                "列出所有已安装的Python版本",
                [],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const versions = await this.envManager.listInstalledPythonVersions();

                    return {
                        success: true,
                        versions: versions,
                        count: versions.length,
                        message: `找到 ${versions.length} 个已安装的Python版本`
                    };
                }
            ),

            // 5. 列出已安装的Node.js版本工具
            new EnvManagerTool(
                "listInstalledNodeVersions",
                "列出所有已安装的Node.js版本",
                [],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const versions = await this.envManager.listInstalledNodeVersions();

                    return {
                        success: true,
                        versions: versions,
                        count: versions.length,
                        message: `找到 ${versions.length} 个已安装的Node.js版本`
                    };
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
    public async call(context: ToolCallContext, args: Record<string, any>): Promise<any> {
        const tool = this.tools.find(t => t.name === context.toolName!);
        if (!tool) {
            throw new Error(`工具未找到: ${context.toolName!}`);
        }
        return tool.execute(context, args);
    }
}
