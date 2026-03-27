import { autoWired } from "@xyxandwxx/autofac";
import { ILogger, LogLevel, PowerClawConfig, powerClawConfigId } from "@xyxandwxx/common";
import chalk from "chalk";
import path from "node:path";
import fs from "node:fs";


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

    constructor(logLevel : LogLevel) {
        this.logLevel = logLevel;
    }

    private getLoggerPath() {
        return path.join(this.config!.rootDir, "logs", `${this.formatDate()}.log`)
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
     * 输出日志
     */
    private log(level: LogLevel, levelName: string, color: typeof chalk.blue, ...message: any[]): void {
        // 检查日志级别是否应该输出
        if (level < this.logLevel) {
            return;
        }

        const timestamp = this.formatDate();
        const formattedMessage = this.formatMessage(message);
        const logPrefix = color(`[ ${timestamp} : ${levelName} ]`);
        const output = `${logPrefix} : ${formattedMessage}`;

        if (level >= LogLevel.Error) {
            process.stderr.write(output + '\n');
        } else {
            process.stdout.write(output + '\n');
        }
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
}

