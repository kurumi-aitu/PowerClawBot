import { execSync } from 'child_process';
import * as os from 'os';

export class EnvProcess {

    /**
     * 运行Shell命令
     * @param command 命令， 如 "echo"
     * @param args 命令参数， 如 ["--arg1", "value2"] 等
     * @param shell 脚本解释器， 如 "powershell", "cmd", "bash" 等
     * @param PATH 环境变量PATH， 如 ["C:\\Windows\\System32", "C:\\Windows\\System32\\Wbem", "C:\\Windows\\System32\\OpenSSH"] 等
     * @returns 命令执行结果
     */
    static async runShell(command : string, args? : string[], shell?: string, PATH? : string[]) : Promise<string> {
        // 判断当前系统平台
        const platform = os.platform();

        // 根据系统确定默认 shell
        let shellExecutable: string | boolean;
        if (shell) {
            // 如果指定了 shell，使用指定的
            shellExecutable = shell;
        } else {
            // 根据系统平台选择默认 shell
            if (platform === 'win32') {
                // Windows 系统默认使用 PowerShell，使用完整路径以确保能找到
                shellExecutable = 'powershell';
            } else {
                // Unix-like 系统使用 bash
                shellExecutable = '/bin/bash';
            }
        }

        // 根据系统和 shell 类型确定编码
        let encoding: BufferEncoding = 'utf-8';
        if (platform === 'win32') {
            const shellStr = typeof shellExecutable === 'string' ? shellExecutable.toLowerCase() : '';
            // PowerShell 6.0+ (pwsh) 使用 utf-8，旧版 PowerShell 使用 ascii
            if (shellStr.includes('pwsh')) {
                encoding = 'utf-8';
            } else if (shellStr.includes('powershell')) {
                encoding = 'ascii';
            } else {
                // 其他 Windows shell (cmd 等) 使用 ascii
                encoding = 'ascii';
            }
        }

        // 构建完整命令
        const fullCommand = args && args.length > 0
            ? `${command} ${args.join(' ')}`
            : command;

        // 准备环境变量
        const env = { ...process.env };
        if (PATH && PATH.length > 0) {
            const pathSeparator = platform === 'win32' ? ';' : ':';
            // 将自定义路径添加到现有 PATH 的前面，确保原有 PATH 存在
            const existingPath = env.PATH || undefined;
            env.PATH = PATH.join(pathSeparator) + (existingPath ? pathSeparator + existingPath : '');
        }

        try {
            // 执行命令
            const result = execSync(fullCommand, {
                encoding,
                env,
                windowsHide: true
            });

            return result.toString().trim();
        } catch (error: any) {
            // 处理命令执行错误
            const errorMessage = error.stderr?.toString() || error.stdout?.toString() || error.message;
            throw new Error(`Command failed: ${errorMessage}`);
        }
    }


}

