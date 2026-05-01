import { IAgentBuildMessageContext, IProcessEnvManager, IToolsLibrary, ToolCallContext, ToolsLibraryType } from "@xyxandwxx/common";
import * as os from "os";
import { SimpleTool } from './datastructs/index.js';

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
    public tools: SimpleTool[];

    constructor(private envManager: IProcessEnvManager) {
        this.tools = this.initializeTools();
    }
    toolsLibraryType: ToolsLibraryType = ToolsLibraryType.system;

    /**
     * 初始化工具列表
     */
    private initializeTools(): SimpleTool[] {
        return [
            // 1. 运行Shell命令工具（根据平台自动选择解释器）
            new SimpleTool(
                "runBashCommand",
                (() => {
                    const platform = os.platform();
                    const platformDesc = platform === "win32"
                        ? "Windows (使用 PowerShell 语法)"
                        : platform === "darwin"
                            ? "macOS (使用Bash/Zsh)"
                            : "Linux (使用Bash/Shell)";
                    return `在系统默认Shell中运行命令。当前平台: ${platformDesc}，支持标准Shell语法和管道操作, 需要进入某个目录操作需要设置\`cwd\'参数, pip需要改成 uv pip 安装`;                })(),
                [
                    { name: "command", type: "string", description: "要执行的Shell命令", required: true },
                    { name: "cwd", type: "string", description: "设置运行目录", required: false },
                    { name: "appendPythonVersionToEnv", type: 'string', description: "在bash环境中添加指定python的环境，默认使用默认python版本", required: false },
                    { name: "appendNodeVersionToEnv", type: 'string', description: "在bash环境中添加指定node的环境，默认使用默认node版本", required: false },
                    { name: "timeoutMs", type: "number", description: "超时时间（毫秒），默认15000，超出后强制终止并返回已收集的输出, 超时时间不要设置太久，最好不要超时30秒", required: false }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const command = args["command"] as string;
                    const cwd = args["cwd"] as string | undefined;
                    const timeoutMs = args["timeoutMs"] as number | undefined;
                    const appendPythonVersionToEnv = args["appendPythonVersionToEnv"] as string | undefined;
                    const appendNodeVersionToEnv = args["appendNodeVersionToEnv"] as string | undefined;

                    const platform = os.platform();
                    const shell = platform === "win32" ? "powershell" : "bash";
                    const shellName = platform === "win32" ? "PowerShell" : platform === "darwin" ? "Bash" : "Shell";

                    const result = await this.envManager.runShellCommand(command, shell, cwd, timeoutMs, appendPythonVersionToEnv, appendNodeVersionToEnv);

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

            // 2. 列出已安装的Python版本工具
            new SimpleTool(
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

            // 3. 列出已安装的Node.js版本工具
            new SimpleTool(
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
