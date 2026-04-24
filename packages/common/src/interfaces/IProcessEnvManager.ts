
/**
 * Shell 命令执行结果
 */
export interface ShellExecResult {
    /**
     * 输出
     */
    stdout: string;
    /**
     * 错误
     */
    stderr: string;
    /**
     * 是否主动终止
     */
    killed: boolean;
}

/**
 * 环境管理接口
 */
export interface IProcessEnvManager {
    /**
     * 列出已安装的Python版本
     * @returns 已安装的Python版本列表
     */
    listInstalledPythonVersions() : Promise<string[]>;

    /**
     * 列出已安装的Node.js版本
     * @returns 已安装的Node.js版本列表
     */
    listInstalledNodeVersions() : Promise<string[]>;

    /**
     * 安装Node.js版本
     * @param version Node.js版本
     * @returns 安装结果
     */
    installNode(version: string): Promise<string>;

    /**
     * 安装Python版本
     * @param version Python版本
     * @returns 安装结果
     */
    installPython(version: string): Promise<string>;

    /**
     * 运行Shell命令并设置Python环境变量
     * @param command 命令
     * @param args 命令参数
     * @param shell 脚本解释器
     * @param version Python版本
     * @param cwd 命令行的当前工作目录
     * @param timeoutMs 超时时间（毫秒），默认30000
     * @returns 命令执行结果
     */
    runShellWithPythonEnv(command: string, args?: string[], shell?: string, version?: string, cwd?: string, timeoutMs?: number): Promise<ShellExecResult>;

    /**
     * 运行Shell命令并设置Node.js环境变量
     * @param command 命令
     * @param args 命令参数
     * @param shell 脚本解释器
     * @param version Node.js版本
     * @param cwd 命令行的当前工作目录
     * @param timeoutMs 超时时间（毫秒），默认30000
     * @returns 命令执行结果（stdout、stderr、output 分开）
     */
    runShellWithNodeEnv(command: string, args?: string[], shell?: string, version?: string, cwd?: string, timeoutMs?: number): Promise<ShellExecResult>;

    /**
     * 运行其他Shell命令 如 ls -l
     * @param command 要运行的Shell命令
     * @param shell shell的类型 如 windows 下的 powershell.exe 或者 cmd.exe linux 下的bash sh
     * @param cwd 命令行的当前工作目录
     * @param timeoutMs 超时时间（毫秒），默认30000
     * @returns 脚本执行结果（stdout、stderr、output 分开）
     */
    runShellCommand(command: string, shell?: string, cwd?: string, timeoutMs?: number): Promise<ShellExecResult>;

    /**
     * 运行Shell命令并设置 Uv 环境变量
     * @param command 命令
     * @param args 命令参数
     * @param shell 脚本解释器
     * @param cwd 命令行的当前工作目录
     * @param timeoutMs 超时时间（毫秒），默认30000
     * @returns 脚本执行结果（stdout、stderr、output 分开）
     */
    runShellWithUvEnv(command: string, args?: string[], shell?: string, cwd?: string, timeoutMs?: number): Promise<ShellExecResult>;
    
    /**
     * 合并Python环境变量
     * @param PATH 环境变量
     * @param version Python版本
     * @returns 合并后的环境变量
     */
    joinPythonPATH(PATH?: string, version?: string): Promise<string>;

    /**
     * 合并Uv环境变量
     * @param PATH 环境变量
     * @returns 合并后的环境变量
     */
    joinUvPATH(PATH?: string): Promise<string>;

    /**
     * 合并Node.js环境变量
     * @param PATH 环境变量
     * @param version Node.js版本
     * @returns 合并后的环境变量
     */
    joinNodePATH(PATH?: string, version?: string): Promise<string>;
}

