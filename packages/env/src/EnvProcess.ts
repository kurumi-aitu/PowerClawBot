import { spawn, execFileSync } from 'child_process';
import * as os from "os";
import iconv from 'iconv-lite';
import { ShellExecResult } from "@xyxandwxx/common";

export class EnvProcess {

    /**
     * 跨平台终止进程树
     * Windows 使用 taskkill /T /F，Unix 使用进程组信号
     */
    private static killTree(pid: number, platform: string): void {
        if (platform === 'win32') {
            try {
                execFileSync('taskkill', ['/pid', pid.toString(), '/t', '/f'], {
                    windowsHide: true,
                    stdio: 'ignore'
                });
            } catch {
                try {
                    process.kill(pid, 'SIGKILL');
                } catch {
                    // ignore
                }
            }
        } else {
            try {
                process.kill(-pid, 'SIGKILL');
            } catch {
                try {
                    process.kill(pid, 'SIGKILL');
                } catch {
                    // ignore
                }
            }
        }
    }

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
                // PowerShell: 使用 -NoProfile -NonInteractive -Command 执行命令，避免配置加载和交互挂起
                spawnArgs.push('-NoProfile', '-NonInteractive', '-Command', command, ...args);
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
                spawnArgs.push('-NoProfile', '-NonInteractive', '-Command', command);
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
            let isSettled = false;

            const child = spawn(spawnCommand, spawnArgs, {
                env,
                cwd,
                windowsHide: true,
                shell: false,
                // Unix 上创建新进程组，以便可以一次性 kill 整个进程树
                detached: platform !== 'win32',
            });

            let killedByTimeout = false;
            let forceSettleTimer: NodeJS.Timeout | null = null;

            const timeoutTimer = setTimeout(() => {
                killedByTimeout = true;
                if (child.pid) {
                    // 先尝试 SIGINT（模拟 Ctrl+C），给进程优雅退出的机会
                    child.kill('SIGINT');
                    // 500ms 后如果进程还在，强制杀进程树
                    const forceKillTimer = setTimeout(() => {
                        if (!child.killed && child.pid) {
                            EnvProcess.killTree(child.pid, platform);
                        }
                    }, 500);
                    // 兜底：无论 kill 是否成功，2 秒后强制 settle
                    forceSettleTimer = setTimeout(() => {
                        clearTimeout(forceKillTimer);
                        if (isSettled) return;
                        settle();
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
                        resolve({ stdout, stderr, killed: true });
                    }, 2000);
                } else {
                    child.kill('SIGKILL');
                    // 强制销毁 stdio 流，帮助触发 close 事件
                    child.stdout?.destroy();
                    child.stderr?.destroy();
                    child.stdin?.destroy();
                    // 兜底：2 秒后强制 settle
                    forceSettleTimer = setTimeout(() => {
                        if (isSettled) return;
                        settle();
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
                        resolve({ stdout, stderr, killed: true });
                    }, 2000);
                }
            }, timeoutMs);

            const settle = () => {
                if (isSettled) return;
                isSettled = true;
                clearTimeout(timeoutTimer);
                if (forceSettleTimer) clearTimeout(forceSettleTimer);
            };

            const handleFinish = (code: number | null, signal: NodeJS.Signals | null) => {
                if (isSettled) return;
                settle();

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
            };

            child.stdout?.on('data', (chunk: Buffer) => {
                stdoutChunks.push(chunk);
            });

            child.stderr?.on('data', (chunk: Buffer) => {
                stderrChunks.push(chunk);
            });

            child.on('error', (err: Error) => {
                settle();
                reject(new Error(`Command failed: ${err.message}`));
            });

            // exit 在进程退出时触发，不等待 stdio 关闭
            child.on('exit', (code: number | null, signal: NodeJS.Signals | null) => {
                // 给 close 事件 100ms 缓冲时间，如果 close 不触发，用 exit settle
                setTimeout(() => handleFinish(code, signal), 100);
            });

            // close 在 stdio 流关闭后触发（正常情况）
            child.on('close', (code: number | null, signal: NodeJS.Signals | null) => {
                handleFinish(code, signal);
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
