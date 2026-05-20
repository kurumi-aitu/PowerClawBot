var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import 'reflect-metadata';
import { autoWired } from "@xyxandwxx/autofac";
import chalk from "chalk";
import path from "node:path";
import fs from "node:fs";
import lockfile from "proper-lockfile";
import { LogLevel, powerClawConfigId } from '@xyxandwxx/common';
/**
 * CLI日志记录器
 */
export class CliLogger {
    /**
     * 日志级别
     */
    logLevel;
    /**
     * 日志记录器
     */
    config;
    /**
     * 日志文件最大大小（5MB）
     */
    MAX_LOG_SIZE = 5 * 1024 * 1024;
    /**
     * 当前日志文件路径缓存
     */
    currentLogFilePath = null;
    /**
     * 当前日志文件的日期
     */
    currentLogDate = null;
    /**
     * 写入队列
     */
    writeQueue = [];
    /**
     * 是否正在处理队列
     */
    isProcessing = false;
    /**
     * 写入锁（防止同一进程内的并发）
     */
    writeLock = Promise.resolve();
    /**
     * 日志回调函数列表
     */
    callbacks = new Set();
    constructor(logLevel) {
        this.logLevel = logLevel;
    }
    /**
     * 获取当前日期的日志文件路径（考虑文件大小轮转）
     */
    getLoggerPath() {
        const dateStr = this.getDateString();
        const logsDir = path.join(this.config.rootDir, "logs");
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
        let logFilePath;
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
        return this.currentLogFilePath;
    }
    /**
     * 获取日期字符串（yyyy-MM-dd）
     */
    getDateString() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }
    /**
     * 格式化日期时间
     */
    formatDate() {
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
    formatMessage(messages) {
        return messages.map(msg => {
            if (msg instanceof Error) {
                // 如果是 Error 对象，输出错误消息和堆栈
                return `${msg.message}\n${msg.stack || ''}`;
            }
            else if (typeof msg === 'object') {
                // 如果是普通对象，转换为 JSON 字符串
                try {
                    return JSON.stringify(msg, null, 2);
                }
                catch (e) {
                    return String(msg);
                }
            }
            else {
                return String(msg);
            }
        }).join(' ');
    }
    /**
     * 写入日志到文件（带文件锁）
     */
    async writeToFileWithLock(content, level) {
        let release = null;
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
        }
        catch (error) {
            // 如果写入文件失败，回退到控制台输出
            const lines = content.split('\n').filter(line => line.trim());
            for (const line of lines) {
                if (level >= LogLevel.Error) {
                    process.stderr.write(line + '\n');
                }
                else {
                    process.stdout.write(line + '\n');
                }
            }
        }
        finally {
            // 释放文件锁
            if (release) {
                try {
                    await release();
                }
                catch (e) {
                    // 忽略释放锁时的错误
                }
            }
        }
    }
    /**
     * 处理写入队列
     */
    async processQueue() {
        if (this.isProcessing || this.writeQueue.length === 0) {
            return;
        }
        this.isProcessing = true;
        while (this.writeQueue.length > 0) {
            const task = this.writeQueue.shift();
            await this.writeToFileWithLock(task.content, task.level);
        }
        this.isProcessing = false;
    }
    /**
     * 输出日志
     */
    log(level, levelName, color, ...message) {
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
            }
            catch (error) {
                // 回调函数执行失败，不影响日志记录
                console.error('Log callback error:', error);
            }
        });
    }
    debug(...message) {
        this.log(LogLevel.Debug, 'DEBUG', chalk.gray, ...message);
    }
    info(...message) {
        this.log(LogLevel.Info, 'INFO', chalk.blue, ...message);
    }
    warn(...message) {
        this.log(LogLevel.Warn, 'WARN', chalk.yellow, ...message);
    }
    error(...message) {
        this.log(LogLevel.Error, 'ERROR', chalk.red, ...message);
    }
    registerCallback(callback) {
        this.callbacks.add(callback);
    }
    unregisterCallback(callback) {
        this.callbacks.delete(callback);
    }
}
__decorate([
    autoWired(powerClawConfigId),
    __metadata("design:type", Object)
], CliLogger.prototype, "config", void 0);
