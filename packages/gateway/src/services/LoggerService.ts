import { ILogger } from "@xyxandwxx/common";
import { LogLevel } from "@xyxandwxx/common";
import { addLogToBuffer } from "../routes/logs";

/**
 * Web Logger Service
 * 扩展日志功能，支持通过 SSE 推送日志
 */
export class WebLoggerService implements ILogger {
    private baseLogger: ILogger;
    public logLevel: LogLevel;

    constructor(baseLogger: ILogger) {
        this.baseLogger = baseLogger;
        this.logLevel = baseLogger.logLevel;
    }

    private formatLog(level: string, ...message: any[]): string {
        const timestamp = new Date().toISOString();
        const formattedMessage = message.map(msg => {
            if (msg instanceof Error) {
                return `${msg.message}\n${msg.stack || ''}`;
            } else if (typeof msg === 'object') {
                try {
                    return JSON.stringify(msg, null, 2);
                } catch (e) {
                    return String(msg);
                }
            } else {
                return String(msg);
            }
        }).join(' ');

        return `[${timestamp}] [${level}] ${formattedMessage}`;
    }

    debug(...message: any[]): void {
        this.baseLogger.debug(...message);
        if (this.logLevel <= LogLevel.Debug) {
            const log = this.formatLog('DEBUG', ...message);
            addLogToBuffer(log);
        }
    }

    info(...message: any[]): void {
        this.baseLogger.info(...message);
        if (this.logLevel <= LogLevel.Info) {
            const log = this.formatLog('INFO', ...message);
            addLogToBuffer(log);
        }
    }

    warn(...message: any[]): void {
        this.baseLogger.warn(...message);
        if (this.logLevel <= LogLevel.Warn) {
            const log = this.formatLog('WARN', ...message);
            addLogToBuffer(log);
        }
    }

    error(...message: any[]): void {
        this.baseLogger.error(...message);
        if (this.logLevel <= LogLevel.Error) {
            const log = this.formatLog('ERROR', ...message);
            addLogToBuffer(log);
        }
    }
}
