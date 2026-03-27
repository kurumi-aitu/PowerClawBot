import { LogLevel } from "@/enums";
import { ILogger } from "@/interfaces/ILogger";

/**
 * 日志记录器
 */
export class Logger implements ILogger {
    /**
     * 日志级别
     */
    public logLevel: LogLevel;

    /**
     * 日志级别
     */
    constructor(logLevel: LogLevel) {
        this.logLevel = logLevel;
    }

    public debug(...message: any[]): void {
        if (this.logLevel <= LogLevel.Debug) {
            const formattedMessage = this.formatMessages(message);
            console.log(`[DEBUG] ${new Date().toISOString()} - ${formattedMessage}`);
        }
    }

    public info(...message: any[]): void {
        if (this.logLevel <= LogLevel.Info) {
            const formattedMessage = this.formatMessages(message);
            console.log(`[INFO] ${new Date().toISOString()} - ${formattedMessage}`);
        }
    }

    public warn(...message: any[]): void {
        if (this.logLevel <= LogLevel.Warn) {
            const formattedMessage = this.formatMessages(message);
            console.warn(`[WARN] ${new Date().toISOString()} - ${formattedMessage}`);
        }
    }

    public error(...message: any[]): void {
        if (this.logLevel <= LogLevel.Error) {
            const formattedMessage = this.formatMessages(message);
            console.error(`[ERROR] ${new Date().toISOString()} - ${formattedMessage}`);
        }
    }

    /**
     * 格式化消息
     * @param messages 消息数组
     * @returns 格式化后的字符串
     */
    private formatMessages(messages: any[]): string {
        return messages.map(message => {
            if (message === null || message === undefined) {
                return String(message);
            }
            if (typeof message === 'string') {
                return message;
            }
            if (message instanceof Error) {
                return `${message.message}\n${message.stack || ''}`;
            }
            if (typeof message === 'object') {
                try {
                    return JSON.stringify(message);
                } catch {
                    return String(message);
                }
            }
            return String(message);
        }).join(' ');
    }

}
