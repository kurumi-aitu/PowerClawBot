import 'reflect-metadata';
import { autoWired } from "@xyxandwxx/autofac";
import chalk from "chalk";
import path from "node:path";
import fs from "node:fs";
import lockfile from "proper-lockfile";
import { powerClawConfigId } from "@/serverId/index.js";
import { LogLevel } from "@/enums/index.js";
import { ILogger } from "@/interfaces/ILogger.js";
import { PowerClawConfig } from "@/config/PowerClawConfig.js";


/**
 * 日志写入任务
 */
interface LogTask {
    content: string;
    level: LogLevel;
}

/**
 * CLI日志记录器
 */
export class CliLogger implements ILogger {
    /**
     * 日志级别
     */
    public logLevel : LogLevel;

     /**
      * 日志记录器
      */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;

    /**
     * 日志文件最大大小（5MB）
     */
    private readonly MAX_LOG_SIZE = 5 * 1024 * 1024;

    /**
     * 当前日志文件路径缓存
     */
    private currentLogFilePath: string | null = null;

    /**
     * 当前日志文件的日期
     */
    private currentLogDate: string | null = null;

    /**
     * 写入队列
     */
    private writeQueue: LogTask[] = [];

    /**
     * 是否正在处理队列
     */
    private isProcessing: boolean = false;

    /**
     * 写入锁（防止同一进程内的并发）
     */
    private writeLock: Promise<void> = Promise.resolve();

    /**
     * 日志回调函数列表
     */
    private callbacks: Set<(message: string) => void> = new Set();

    constructor(logLevel : LogLevel) {
        this.logLevel = logLevel;
    }

    /**
     * 获取当前日期的日志文件路径（考虑文件大小轮转）
     */
    private getLoggerPath(): string {
        const dateStr = this.getDateString();
        const logsDir = path.join(this.config!.rootDir, "logs");

        // 确保日志目录存在
        if (!fs.existsSync(logsDir)) {
            fs.mkdirSync(logsDir, { recursive: true });
        }

        // 如果日期变化，重置缓存
        if (this.currentLogDate !== dateStr) {
            this.currentLogFilePath = null;
            this.currentLogDate = dateStr;
        }

        // 如果有缓存的路径，检查是否仍然有效
        if (this.currentLogFilePath && fs.existsSync(this.currentLogFilePath)) {
            const stats = fs.statSync(this.currentLogFilePath);
            if (stats.size < this.MAX_LOG_SIZE) {
                return this.currentLogFilePath;
            }
        }

        // 查找当前日期的所有日志文件
        let fileIndex = 0;
        let logFilePath: string;

        while (true) {
            logFilePath = path.join(logsDir, `${dateStr}-${fileIndex}.log`);

            // 如果文件不存在，使用这个文件
            if (!fs.existsSync(logFilePath)) {
                this.currentLogFilePath = logFilePath;
                break;
            }

            // 检查文件大小（加上一些缓冲空间，预留100KB）
            const stats = fs.statSync(logFilePath);
            if (stats.size < this.MAX_LOG_SIZE - 100 * 1024) {
                // 文件未满，继续使用
                this.currentLogFilePath = logFilePath;
                break;
            }

            // 文件已满，尝试下一个索引
            fileIndex++;
        }

        return this.currentLogFilePath!;
    }

    /**
     * 获取日期字符串（yyyy-MM-dd）
     */
    private getDateString(): string {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    /**
     * 格式化日期时间
     */
    private formatDate(): string {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    }

    /**
     * 格式化消息内容
     */
    private formatMessage(messages: any[]): string {
        return messages.map(msg => {
            if (msg instanceof Error) {
                // 如果是 Error 对象，输出错误消息和堆栈
                return `${msg.message}\n${msg.stack || ''}`;
            } else if (typeof msg === 'object') {
                // 如果是普通对象，转换为 JSON 字符串
                try {
                    return JSON.stringify(msg, null, 2);
                } catch (e) {
                    return String(msg);
                }
            } else {
                return String(msg);
            }
        }).join(' ');
    }

    /**
     * 写入日志到文件（带文件锁）
     */
    private async writeToFileWithLock(content: string, level: LogLevel): Promise<void> {
        let release: (() => Promise<void>) | null = null;
        try {
            const logFilePath = this.getLoggerPath();

            // 确保文件存在
            if (!fs.existsSync(logFilePath)) {
                fs.writeFileSync(logFilePath, '', 'utf-8');
            }

            // 获取文件锁（防止多进程同时写入）
            release = await lockfile.lock(logFilePath, {
                retries: {
                    retries: 5,
                    minTimeout: 10,
                    maxTimeout: 50
                },
                stale: 10000 // 10秒后认为锁失效
            });

            // 再次检查文件大小（防止其他进程已经写满）
            const stats = fs.statSync(logFilePath);
            let actualFilePath = logFilePath;

            if (stats.size >= this.MAX_LOG_SIZE) {
                // 文件已满，需要轮转
                this.currentLogFilePath = null;
                actualFilePath = this.getLoggerPath();

                // 释放旧文件的锁，获取新文件的锁
                await release();

                if (!fs.existsSync(actualFilePath)) {
                    fs.writeFileSync(actualFilePath, '', 'utf-8');
                }

                release = await lockfile.lock(actualFilePath, {
                    retries: {
                        retries: 5,
                        minTimeout: 10,
                        maxTimeout: 50
                    },
                    stale: 10000
                });
            }

            // 写入日志
            fs.appendFileSync(actualFilePath, content, 'utf-8');

        } catch (error) {
            // 如果写入文件失败，回退到控制台输出
            const lines = content.split('\n').filter(line => line.trim());
            for (const line of lines) {
                if (level >= LogLevel.Error) {
                    process.stderr.write(line + '\n');
                } else {
                    process.stdout.write(line + '\n');
                }
            }
        } finally {
            // 释放文件锁
            if (release) {
                try {
                    await release();
                } catch (e) {
                    // 忽略释放锁时的错误
                }
            }
        }
    }

    /**
     * 处理写入队列
     */
    private async processQueue(): Promise<void> {
        if (this.isProcessing || this.writeQueue.length === 0) {
            return;
        }

        this.isProcessing = true;

        while (this.writeQueue.length > 0) {
            const task = this.writeQueue.shift()!;
            await this.writeToFileWithLock(task.content, task.level);
        }

        this.isProcessing = false;
    }

    /**
     * 输出日志
     */
    private log(level: LogLevel, levelName: string, color: typeof chalk.blue, ...message: any[]): void {
        // 检查日志级别是否应该输出
        if (level < this.logLevel) {
            return;
        }

        const timestamp = this.formatDate();
        const formattedMessage = this.formatMessage(message);
        const logPrefix = `[ ${timestamp} : ${levelName} ]`;
        const output = `${logPrefix} : ${formattedMessage}\n`;

        // 添加到写入队列
        this.writeQueue.push({ content: output, level });

        // 触发队列处理（异步，不阻塞）
        this.processQueue().catch(err => {
            // 队列处理失败，输出到控制台
            console.error('Failed to process log queue:', err);
        });

        // 调用所有注册的回调函数
        this.callbacks.forEach(callback => {
            try {
                callback(output);
            } catch (error) {
                // 回调函数执行失败，不影响日志记录
                console.error('Log callback error:', error);
            }
        });
    }

    debug(...message: any[]): void {
        this.log(LogLevel.Debug, 'DEBUG', chalk.gray, ...message);
    }

    info(...message: any[]): void {
        this.log(LogLevel.Info, 'INFO', chalk.blue, ...message);
    }

    warn(...message: any[]): void {
        this.log(LogLevel.Warn, 'WARN', chalk.yellow, ...message);
    }

    error(...message: any[]): void {
        this.log(LogLevel.Error, 'ERROR', chalk.red, ...message);
    }

    registerCallback(callback: (message: string) => void): void {
        this.callbacks.add(callback);
    }

    unregisterCallback(callback: (message: string) => void): void {
        this.callbacks.delete(callback);
    }
}


