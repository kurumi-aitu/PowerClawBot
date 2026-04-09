import { execSync } from 'child_process';
import * as os from 'os';
import * as iconv from 'iconv-lite';

export class EnvProcess {

    /**
     * 运行Shell命令
     * @param command 命令， 如 "echo"
     * @param args 命令参数， 如 ["--arg1", "value2"] 等
     * @param shell 脚本解释器， 如 "powershell", "cmd", "bash", "pwsh" 等
     * @param PATH 环境变量PATH， 如 ["C:\\Windows\\System32", "C:\\Windows\\System32\\Wbem", "C:\\Windows\\System32\\OpenSSH"] 等
     * @param isAddToPath 是否将 PATH 添加到环境变量中，默认 true
     * @param customEncoding 自定义编码， 如 "cp936", "gbk" 等，可选
     * @param cwd 命令行的当前工作目录， 如 "C:\\Users\\Administrator\\Desktop\\test"，可选
     * @returns 命令执行结果
     */
    static async runShell(command : string, args? : string[], shell?: string, PATH? : string[] | string, isAddToPath: boolean = true, customEncoding?: BufferEncoding, cwd?: string) : Promise<string> {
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
        let encoding: BufferEncoding | 'buffer' = 'utf-8';
        let needsIconvConversion = false;
        let iconvEncoding = '';

        // 如果指定了自定义编码，检查是否需要使用 iconv-lite
        if (customEncoding) {
            // 检查是否是 Node.js 原生支持的编码
            const nativeEncodings: BufferEncoding[] = ['utf8', 'utf-8', 'ascii', 'latin1', 'binary', 'base64', 'hex', 'ucs2', 'ucs-2', 'utf16le', 'utf-16le'];
            if (nativeEncodings.includes(customEncoding as BufferEncoding)) {
                encoding = customEncoding;
            } else {
                // 需要使用 iconv-lite 转换
                encoding = 'buffer';
                needsIconvConversion = true;
                iconvEncoding = customEncoding;
            }
        } else if (platform === 'win32') {
            const shellStr = typeof shellExecutable === 'string' ? shellExecutable.toLowerCase() : '';
            // PowerShell 6.0+ (pwsh) 使用 utf-8，旧版 PowerShell 使用 ascii
            if (shellStr.includes('pwsh')) {
                encoding = 'utf-8';
            } else {
                encoding = 'buffer';
                needsIconvConversion = true;
                iconvEncoding = 'cp936';
            }
        }

        // 构建完整命令
        const fullCommand = args && args.length > 0
            ? `${command} ${args.join(' ')}`
            : command;

        // 准备环境变量
        const env = { ...process.env };

        if (PATH) {
            env.PATH = EnvProcess.newPath(PATH, isAddToPath);
        }

        try {
            // 执行命令
            const result = execSync(fullCommand, {
                encoding: encoding as BufferEncoding,
                env,
                shell: shellExecutable,
                cwd,
                windowsHide: true
            });

            // 如果需要 iconv 转换
            if (needsIconvConversion && Buffer.isBuffer(result)) {
                return iconv.decode(result, iconvEncoding).trim();
            }

            return result.toString().trim();
        } catch (error: any) {
            // 处理命令执行错误
            let errorMessage = '';

            // 处理 stderr 和 stdout
            if (needsIconvConversion) {
                if (error.stderr && Buffer.isBuffer(error.stderr)) {
                    errorMessage = iconv.decode(error.stderr, iconvEncoding);
                } else if (error.stdout && Buffer.isBuffer(error.stdout)) {
                    errorMessage = iconv.decode(error.stdout, iconvEncoding);
                } else {
                    errorMessage = error.message;
                }
            } else {
                errorMessage = error.stderr?.toString() || error.stdout?.toString() || error.message;
            }

            throw new Error(`Command failed: ${errorMessage}`);
        }
    }

    /**
     * 构建新的 PATH 环境变量
     * @param PATH 环境变量PATH， 如 ["C:\\Windows\\System32", "C:\\Windows\\System32\\Wbem", "C:\\Windows\\System32\\OpenSSH"] 等
     * @param isAddToPath 是否将 PATH 添加到环境变量中，默认 true
     * @returns 构建好的 PATH 环境变量
     */
    private static newPath(PATH : string[] | string, isAddToPath?: boolean) : string {
        let inputPATH = '';
        if (typeof PATH === 'string') {
            inputPATH = PATH;
        }
        else {
            inputPATH = PATH.join(process.platform === 'win32' ? ';' : ':');
        }
        if(isAddToPath) {
            inputPATH = inputPATH + (process.platform === 'win32' ? ';' : ':') + (process.env.PATH || '');
        }
        return inputPATH;
    }
}

