import { spawn } from 'child_process';
import * as os from "os";
import iconv from 'iconv-lite';
import { ShellExecResult } from "@xyxandwxx/common";

export class EnvProcess {

    /**
     * 运行Shell命令（支持超时自动终止）
     * @param command 命令， 如 "echo"
     * @param args 命令参数， 如 ["--arg1", "value2"] 等
     * @param shell 脚本解释器， 如 "powershell", "cmd", "bash", "pwsh" 等
     * @param PATH 环境变量PATH， 如 ["C:\\Windows\\System32", "C:\\Windows\\System32\\Wbem", "C:\\Windows\\System32\\OpenSSH"] 等
     * @param isAddToPath 是否将 PATH 添加到环境变量中，默认 true
     * @param customEncoding 自定义编码， 如 "cp936", "gbk" 等，可选
     * @param cwd 命令行的当前工作目录， 如 "C:\\Users\\Administrator\\Desktop\\test"，可选
     * @param timeoutMs 超时时间（毫秒），默认 30000（30秒），超时后强制终止进程
     * @returns 命令执行结果
     */
    static async runShell(
        command: string,
        args?: string[],
        shell?: string,
        PATH?: string[] | string,
        isAddToPath: boolean = true,
        customEncoding?: string,
        cwd?: string,
        timeoutMs: number = 30000
    ): Promise<ShellExecResult> {
        // 判断当前系统平台
        const platform = os.platform();

        // 根据系统确定默认 shell
        let shellExecutable: string;
        if (shell) {
            shellExecutable = shell;
        } else {
            if (platform === 'win32') {
                shellExecutable = 'powershell';
            } else {
                shellExecutable = '/bin/bash';
            }
        }

        // 根据系统和 shell 类型确定编码
        let encoding: BufferEncoding = 'utf-8';
        let needsIconvConversion = false;
        let iconvEncoding = '';

        if (customEncoding) {
            const nativeEncodings: BufferEncoding[] = ['utf8', 'utf-8', 'ascii', 'latin1', 'binary', 'base64', 'hex', 'ucs2', 'ucs-2', 'utf16le', 'utf-16le'];
            if (nativeEncodings.includes(customEncoding as BufferEncoding)) {
                encoding = customEncoding as BufferEncoding;
            } else {
                encoding = 'binary';
                needsIconvConversion = true;
                iconvEncoding = customEncoding;
            }
        } else if (platform === 'win32') {
            const shellStr = shellExecutable.toLowerCase();
            if (shellStr.includes('pwsh')) {
                encoding = 'utf-8';
            } else {
                encoding = 'binary';
                needsIconvConversion = true;
                iconvEncoding = 'cp936';
            }
        }

        // 准备环境变量
        const env = { ...process.env };
        if (PATH) {
            env.PATH = EnvProcess.newPath(PATH, isAddToPath);
        }

        // 构建 spawn 参数
        const spawnArgs: string[] = [];
        let spawnCommand = command;

        if (args && args.length > 0) {
            if (platform === 'win32' && shellExecutable.toLowerCase().includes('powershell')) {
                // PowerShell: 使用 -Command 执行命令
                spawnArgs.push('-Command', command, ...args);
                spawnCommand = shellExecutable;
            } else if (platform === 'win32' && shellExecutable.toLowerCase().includes('cmd')) {
                // CMD: 使用 /c 执行命令
                spawnArgs.push('/c', command, ...args);
                spawnCommand = shellExecutable;
            } else if (!shellExecutable.includes(command)) {
                // 其他 shell: 使用 -c 执行命令
                spawnArgs.push('-c', `${command} ${args.map(a => `"${a}"`).join(' ')}`);
                spawnCommand = shellExecutable;
            } else {
                spawnArgs.push(...args);
            }
        } else {
            if (platform === 'win32' && shellExecutable.toLowerCase().includes('powershell')) {
                spawnArgs.push('-Command', command);
                spawnCommand = shellExecutable;
            } else if (platform === 'win32' && shellExecutable.toLowerCase().includes('cmd')) {
                spawnArgs.push('/c', command);
                spawnCommand = shellExecutable;
            } else if (!shellExecutable.includes(command)) {
                spawnArgs.push('-c', command);
                spawnCommand = shellExecutable;
            }
        }

        return new Promise((resolve, reject) => {
            const stdoutChunks: Buffer[] = [];
            const stderrChunks: Buffer[] = [];

            const child = spawn(spawnCommand, spawnArgs, {
                env,
                cwd,
                windowsHide: true,
                shell: false,
            });

            let killedByTimeout = false;
            const timeoutTimer = setTimeout(() => {
                killedByTimeout = true;
                // 尝试优雅终止，然后强制 kill
                child.kill('SIGTERM');
                setTimeout(() => {
                    if (!child.killed) {
                        child.kill('SIGKILL');
                    }
                }, 2000);
            }, timeoutMs);

            child.stdout?.on('data', (chunk: Buffer) => {
                stdoutChunks.push(chunk);
            });

            child.stderr?.on('data', (chunk: Buffer) => {
                stderrChunks.push(chunk);
            });

            child.on('error', (err) => {
                clearTimeout(timeoutTimer);
                reject(new Error(`Command failed: ${err.message}`));
            });

            child.on('close', (code, signal) => {
                clearTimeout(timeoutTimer);

                const stdoutBuffer = Buffer.concat(stdoutChunks);
                const stderrBuffer = Buffer.concat(stderrChunks);

                let stdout = '';
                let stderr = '';

                if (needsIconvConversion) {
                    stdout = iconv.decode(stdoutBuffer, iconvEncoding);
                    stderr = iconv.decode(stderrBuffer, iconvEncoding);
                } else {
                    stdout = stdoutBuffer.toString(encoding);
                    stderr = stderrBuffer.toString(encoding);
                }

                // 合并输出：stdout + stderr
                const output = (stdout + (stderr ? '\n' + stderr : '')).trim();

                if (killedByTimeout) {
                    resolve({
                        stdout,
                        stderr,
                        killed: true
                    });
                    return;
                }

                if (code !== 0 && signal !== 'SIGTERM' && signal !== 'SIGKILL') {
                    reject(new Error(`Command failed: ${stderr || stdout || `exit code ${code}`}`));
                    return;
                }

                resolve({
                    stdout,
                    stderr,
                    killed: false
                });
            });
        });
    }

    /**
     * 构建新的 PATH 环境变量
     * @param PATH 环境变量PATH， 如 ["C:\\Windows\\System32", "C:\\Windows\\System32\\Wbem", "C:\\Windows\\System32\\OpenSSH"] 等
     * @param isAddToPath 是否将 PATH 添加到环境变量中，默认 true
     * @returns 构建好的 PATH 环境变量
     */
    private static newPath(PATH: string[] | string, isAddToPath?: boolean): string {
        let inputPATH = '';
        if (typeof PATH === 'string') {
            inputPATH = PATH;
        }
        else {
            inputPATH = PATH.join(process.platform === 'win32' ? ';' : ':');
        }
        if (isAddToPath) {
            inputPATH = inputPATH + (process.platform === 'win32' ? ';' : ':') + (process.env.PATH || '');
        }
        return inputPATH;
    }
}
