import { IAgentBuildMessageContext, IParamInfo, IProcessEnvManager, ITools, IToolsLibrary } from "@xyxandwxx/common";
import * as os from "os";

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
                    { name: "version", type: "string", description: "Python版本，如3.9、3.10等（可选）", required: false },
                    { name: "cwd", type: "string", description: "命令行的当前工作目录（可选）", required: false }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const command = args.get("command") as string;
                    const cmdArgs = args.get("args") as string[] | undefined;
                    const shell = args.get("shell") as string | undefined;
                    const version = args.get("version") as string | undefined;
                    const cwd = args.get("cwd") as string | undefined;

                    const result = await this.envManager.runShellWithPythonEnv(command, cmdArgs, shell, version, cwd);

                    return {
                        success: true,
                        output: result,
                        message: `Python命令执行成功: ${command}`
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
                    { name: "cwd", type: "string", description: "命令行的当前工作目录（可选）", required: false }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const command = args.get("command") as string;
                    const cmdArgs = args.get("args") as string[] | undefined;
                    const shell = args.get("shell") as string | undefined;
                    const version = args.get("version") as string | undefined;
                    const cwd = args.get("cwd") as string | undefined;

                    const result = await this.envManager.runShellWithNodeEnv(command, cmdArgs, shell, version, cwd);    

                    return {
                        success: true,
                        output: result,
                        message: `Node.js命令执行成功: ${command}`
                    };
                   
                }
            ),

            // 3. 运行平台特定的Shell命令工具
            ...(os.platform() === "win32"
                ? [
                      // Windows: PowerShell命令工具
                      new EnvManagerTool(
                          "runPowershellCommand",
                          "在PowerShell中运行Windows命令，支持PowerShell特有的cmdlet和语法",
                          [
                              { name: "command", type: "string", description: "要执行的PowerShell命令", required: true },
                              { name: "cwd", type: "string", description: "命令行的当前工作目录（可选）", required: false }
                          ],
                          this,
                          async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                              const command = args.get("command") as string;
                              const cwd = args.get("cwd") as string | undefined;
                              const result = await this.envManager.runShellCommand(command, "powershell", cwd);
                              return {
                                  success: true,
                                  output: result,
                                  message: `PowerShell命令执行成功: ${command}`
                              };
                          }
                      )
                  ]
                : [
                      // Linux/Mac: Bash命令工具
                      new EnvManagerTool(
                          "runBashCommand",
                          "在Bash中运行Linux/macOS命令，支持标准Shell语法和管道操作",
                          [
                              { name: "command", type: "string", description: "要执行的Bash命令", required: true },
                              { name: "cwd", type: "string", description: "命令行的当前工作目录（可选）", required: false }
                          ],
                          this,
                          async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                              const command = args.get("command") as string;
                              const cwd = args.get("cwd") as string | undefined;    
                              const result = await this.envManager.runShellCommand(command, "bash", cwd);
                              return {
                                  success: true,
                                  output: result,
                                  message: `Bash命令执行成功: ${command}`
                              };
                          }
                      )
                  ]
            ),

            // 4. 列出已安装的Python版本工具
            new EnvManagerTool(
                "listInstalledPythonVersions",
                "列出所有已安装的Python版本",
                [],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    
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
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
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
    public async call(context: IAgentBuildMessageContext, toolName: string, args: Map<string, any>): Promise<any> {
        const tool = this.tools.find(t => t.name === toolName);
        if (!tool) {
            throw new Error(`工具未找到: ${toolName}`);
        }
        return tool.execute(context, args);
    }
}
