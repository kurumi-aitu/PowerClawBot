

/**
 * 环境管理接口
 */
export interface IProcessEnvManager {


    /**
     * 运行Python脚本 如 python --version
     * @param script 要运行的Python脚本
     * @returns 脚本执行结果
     */
    runPythonCommand(command: string, version?: string): Promise<string>;

    /**
     * 运行Node.js脚本 如 node --version
     * @param script 要运行的Node.js脚本
     * @returns 脚本执行结果
     */
    runNodeCommand(command: string, version?: string): Promise<string>;

    /**
     * 运行其他Shell命令 如 ls -l
     * @param command 要运行的Shell命令
     * @param script shell的类型 如 windows 下的 powershell.exe 或者 cmd.exe linux 下的bash sh
     * @returns 脚本执行结果
     */
    runShellCommand(command: string, shell?: string): Promise<string>;


}

