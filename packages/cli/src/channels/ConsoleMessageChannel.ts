import { autoWired } from "@xyxandwxx/autofac";
import { agentRuntimeId, IAgentRuntime, ILogger, IMessageChannel, IWorkflowPromptContextManager, loggerId, messageMiddlewareId, MessageSession, IPowerClawConfig, powerClawConfigId, workflowPromptContextManagerId, UserMessage, RunAgentType } from "@xyxandwxx/common";
import { staticModelInfos } from "@xyxandwxx/common";
import * as readline from "readline";
import chalk from "chalk";
import { marked } from "marked";
import { markedTerminal } from "marked-terminal";
import { MessageOrientedMiddleware } from "@xyxandwxx/execute";
import { v4 as uuidv4 } from 'uuid';


export class ConsoleMessageChannel implements IMessageChannel {
    /**
     * 消息通道唯一标识
     */
    id: string;

    /**
     * 配置文件
     */
    @autoWired(powerClawConfigId)
    private config : IPowerClawConfig | undefined;

    /**
     * 消息引擎上下文
     */
    @autoWired(agentRuntimeId)
    private agentRuntime : IAgentRuntime | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;
    /**
     * 消息引擎中间件
     */
    @autoWired(messageMiddlewareId)     
    private messageOrientedMiddleware : MessageOrientedMiddleware | undefined;

    /**
     * markdown 渲染器
     */
    private markdownRenderer: typeof marked;
    /**
     * 会话ID
     */
    private sessionId : string;
    /**
     * 当前回答的消息缓存（按agent name存储）
     */
    private agentMessageBuffers: Map<string, string> = new Map();

    constructor() {
        this.id = uuidv4();
        // 配置 marked 使用终端渲染器
        this.markdownRenderer = marked;
        this.markdownRenderer.use(markedTerminal({
            // 设置终端宽度，避免异常换行
            width: process.stdout.columns || 80,
            reflowText: true,
        }) as any);
        this.sessionId = Date.now().toString();
    }
    toolCallBefore(agentName: string, toolName: string, args: string): Promise<void> {
        throw new Error("Method not implemented.");
    }
    toolCallSuccess(agentName: string, toolName: string, result: string): Promise<void> {
        throw new Error("Method not implemented.");
    }
    toolCallFailed(agentName: string, toolName: string, error: string): Promise<void> {
        throw new Error("Method not implemented.");
    }
    

    /**
     * 显示欢迎标题
     */
    private displayWelcomeBanner(): void {
        const banner = `
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║        ██████╗  ██████╗ ██╗    ██╗███████╗██████╗            ║
║        ██╔══██╗██╔═══██╗██║    ██║██╔════╝██╔══██╗           ║
║        ██████╔╝██║   ██║██║ █╗ ██║█████╗  ██████╔╝           ║
║        ██╔═══╝ ██║   ██║██║███╗██║██╔══╝  ██╔══██╗           ║
║        ██║     ╚██████╔╝╚███╔███╔╝███████╗██║  ██║           ║
║        ╚═╝      ╚═════╝  ╚══╝╚══╝ ╚══════╝╚═╝  ╚═╝           ║
║                                                              ║
║            ██████╗██╗      █████╗ ██╗    ██╗                 ║
║           ██╔════╝██║     ██╔══██╗██║    ██║                 ║
║           ██║     ██║     ███████║██║ █╗ ██║                 ║
║           ██║     ██║     ██╔══██║██║███╗██║                 ║
║           ╚██████╗███████╗██║  ██║╚███╔███╔╝                 ║
║            ╚═════╝╚══════╝╚═╝  ╚═╝ ╚══╝╚══╝                  ║
║                                                              ║
║                       B O T                                  ║
║                                                              ║
║              欢迎使用 Power Claw Bot! 🤖🤖🤖                 ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
`;
        process.stdout.write(chalk.cyan(banner));
        process.stdout.write(chalk.gray('\n输入 /clear 清屏 | 输入消息开始对话\n\n'));
    }

    /**
     * 发送一条错误消息
     * @param error 错误内容
     */
    public async error(error: string): Promise<void> {
        process.stderr.write(chalk.red(error));
    }
    
    /**
     * 发送一条完成消息
     */
    public async done(): Promise<void> {
        process.stdout.write(chalk.green("\n-------------------------------完成---------------------------------\n"));
    }
    
    /**
     * ai 一次回答结束
     */
    public async onceDone(agentName : string): Promise<void> {
        const messageBuffer = this.agentMessageBuffers.get(agentName);

        if (messageBuffer && messageBuffer.trim()) {
            // 输出 agent 标识头部
            process.stdout.write('\n');
            process.stdout.write(chalk.magenta(`[${agentName}] 的回复:\n`));

            // 渲染并输出 markdown
            const rendered = await this.markdownRenderer.parse(messageBuffer);
            process.stdout.write(rendered);
            process.stdout.write('\n');

            // 清空该 agent 的缓存
            this.agentMessageBuffers.delete(agentName);
        }
    }

    /**
     * 发送一条用户消息
     * @param message 用户消息内容
     * @param agentName 智能体名称
     */
    public async userMessage(message: UserMessage): Promise<void> {
        // 输出用户消息提示符和内容
        process.stdout.write(chalk.blue('\n[用户] '));
        process.stdout.write(message.content);
        process.stdout.write('\n\n');

        // 输出agent标识，表示agent开始回复
        process.stdout.write(chalk.magenta(`[${message.agent}] `));
    }

    /**
     * 发送一条智能体间消息
     * @param message 消息内容
     * @param fromAgent 来源智能体名称
     * @param toAgent 目标智能体名称
     * @param agent 当前处理智能体
     */
    public async askAgentMessage(message: string, fromAgent: string, toAgent: string): Promise<void> {
        process.stdout.write(chalk.cyan(`\n[${fromAgent} -> ${toAgent}] `));
        process.stdout.write(message);
        process.stdout.write('\n\n');
    }

    /**
     * 发送一条智能体询问用户的消息
     * @param message 消息内容
     * @param agentName 智能体名称
     */
    public async askUserMessage(message: string, agentName: string): Promise<void> {
        process.stdout.write(chalk.yellow(`\n[${agentName} 询问用户] `));
        process.stdout.write(message);
        process.stdout.write('\n\n');
    }

    /**
     * 发送一条用户回答智能体的消息
     * @param agentName 智能体名称
     * @param userAnswer 用户回答内容
     */
    public async userAnswer(agentName: string, userAnswer: string): Promise<void> {
        process.stdout.write(chalk.green(`\n[用户回答 -> ${agentName}] `));
        process.stdout.write(userAnswer);
        process.stdout.write('\n\n');
    }

    /**
     * 发送一条助手消息（流式）
     * @param content 消息内容（markdown 格式）
     * @param agentName 智能体名称
     */
    public async assistantMessage(content: string, agentName : string): Promise<void> {
        // 获取或初始化该 agent 的消息缓存
        const currentBuffer = this.agentMessageBuffers.get(agentName) || "";

        // 追加消息内容到该 agent 的缓存中
        this.agentMessageBuffers.set(agentName, currentBuffer + content);
    }

    
    /**
     * 过滤并处理特殊命令
     * @param message 用户消息
     * @returns true 表示消息已被过滤处理，false 表示需要继续处理
     */
    private async filterSpecialCommands(message: string): Promise<boolean> {
        const trimmedMessage = message.trim();

        // 处理 /clear 命令
        if (trimmedMessage === '/clear') {
            console.clear();
            this.displayWelcomeBanner();
            // 新对话
            this.sessionId = Date.now().toString();
            return true;
        }

        // 未匹配任何特殊命令，需要继续处理
        return false;
    }

    /**
     * 处理用户消息
     * @param message 用户消息
     * @param sessionId 会话ID
     */
    private async handleUserMessage(message : string) {
        // 过滤特殊命令
        const isFiltered = await this.filterSpecialCommands(message);
        if (isFiltered) {
            return;
        } 

        this.logger?.debug(`[ConsoleMessageChannel] 开始处理用户消息，sessionId: ${this.sessionId}, message: ${message}`);
        
        // 创建会话sesion
        const session : MessageSession = {
            sessionId: this.sessionId,
            newMessage: message,
            runAgent: {
                name: 'main',
                type: RunAgentType.Agent,
            },
            documents: [],
            from: "consoleChannel",
            messageId: message,
        }

        this.logger?.debug(`[ConsoleMessageChannel] 创建会话对象成功，准备调用消息引擎`);
        try {
            await this.agentRuntime?.run(session);
            this.logger?.debug(`[ConsoleMessageChannel] 消息处理完成`);
        } catch (error) {
            this.logger?.debug(`[ConsoleMessageChannel] 消息处理出错: ${error}`);
            // throw error;
        }
    }

    /**
     * 启动消息通道，开始监听用户输入
     */
    public async startChannel(): Promise<void> {
        // 检查配置是否存在
        if (!this.config || !this.config!.isLoaded) {
            await this.runConfigurationFlow();
        }

        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
        // await this.filterSpecialCommands("/clear");
        console.clear();
        this.displayWelcomeBanner();
        rl.on("line", async (input) => {
            await this.handleUserMessage(input);
        });
    }

    /**
     * 运行配置流程
     */
    private async runConfigurationFlow(): Promise<void> {
        process.stdout.write(chalk.blue("欢迎使用 Power Claw Bot！\n"));
        process.stdout.write(chalk.blue("让我们开始配置...\n\n"));

        // 选择模型
        const selectedModel = await this.promptModelSelection();
        if (!selectedModel) {
            await this.error("未选择模型，退出配置\n");
            process.exit(1);
        }

        // 输入API密钥
        const apiKeys = await this.promptApiKeys();
        process.stdout.write(chalk.cyan(`您输入的API密钥为：\n${apiKeys.join('\n')}`));
        if (apiKeys.length === 0) {
            await this.error("未提供API密钥，退出配置\n");
            process.exit(1);
        }

        // 更新配置
        if (this.config) {
            this.config.useModelContext = [{
                id: selectedModel.id,
                apiKeys: apiKeys,
                temperature: 0.7
            }];

            // 保存配置
            await this.config.saveConfig();
            process.stdout.write(chalk.green("配置已保存！\n\n"));
        }

        process.stdout.write(chalk.green("配置完成，开始对话...\n\n"));

        // 显示欢迎标题
        console.clear();
        this.displayWelcomeBanner();
    }

    /**
     * 提示用户选择模型
     */
    private async promptModelSelection(): Promise<any> {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        return new Promise((resolve) => {
            let currentIndex = 0;
            let isFirstRender = true;
            // 计算总行数：标题(2行) + 模型数量 + 提示(2行)
            const totalLines = 2 + staticModelInfos.length + 2;

            // 显示模型列表
            const displayModels = () => {
                if (!isFirstRender) {
                    // 不是第一次渲染，需要清除之前的内容
                    // 将光标向上移动到列表起始位置
                    readline.moveCursor(process.stdout, 0, -totalLines);
                    // 清除从当前位置到屏幕底部的所有内容
                    readline.clearScreenDown(process.stdout);
                }
                isFirstRender = false;

                process.stdout.write(chalk.cyan("请选择要使用的模型：\n\n"));

                staticModelInfos.forEach((model, index) => {
                    if (index === currentIndex) {
                        // 高亮显示当前选中的模型
                        process.stdout.write(chalk.bgBlue.white(`> ${index + 1}. ${model.id} - ${model.description} (${model.companyName})\n`));
                    } else {
                        process.stdout.write(`${index + 1}. ${model.id} - ${model.description} (${model.companyName})\n`);
                    }
                });

                process.stdout.write(chalk.yellow("\n使用方向键上下选择，按Enter确认\n"));
            };

            // 启用原始模式以捕获方向键
            process.stdin.setRawMode(true);
            process.stdin.resume();

            // 处理输入
            const dataHandler = (key: Buffer) => {
                const keyStr = key.toString();

                // 方向键上
                if (keyStr === '\u001B[A') {
                    currentIndex = (currentIndex - 1 + staticModelInfos.length) % staticModelInfos.length;
                    displayModels();
                }
                // 方向键下
                else if (keyStr === '\u001B[B') {
                    currentIndex = (currentIndex + 1) % staticModelInfos.length;
                    displayModels();
                }
                // Enter键确认
                else if (keyStr === '\n' || keyStr === '\r') {
                    cleanup();
                    resolve(staticModelInfos[currentIndex]);
                }
                // ESC键取消
                else if (keyStr === '\u001B') {
                    cleanup();
                    resolve(null);
                }
            };

            // 清理函数
            const cleanup = () => {
                process.stdin.setRawMode(false);
                process.stdin.removeListener('data', dataHandler);
                process.stdin.pause();
                rl.close();
            };

            process.stdin.on('data', dataHandler);

            // 初始显示
            displayModels();
        });
    }

    /**
     * 会话终止回调
     */
    private onTerminateSessionCallback: (() => void) | undefined;

    /**
     * 终止当前会话
     */
    public async terminateSession(): Promise<void> {
        this.logger?.info(`[ConsoleMessageChannel] Terminating session: ${this.sessionId}`);

        // 触发终止回调
        if (this.onTerminateSessionCallback) {
            this.onTerminateSessionCallback();
        }

        process.stdout.write(chalk.yellow('\n[系统] 当前对话已终止\n'));
    }

    /**
     * 注册会话终止回调
     * @param callback 当会话被终止时调用的回调函数
     */
    public registerOnTerminateSession(callback: () => void): void {
        this.onTerminateSessionCallback = callback;
    }

    /**
     * 提示用户输入API密钥
     */
    private async promptApiKeys(): Promise<string[]> {
        const apiKeys: string[] = [];
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        // 恢复输入流，因为在promptModelSelection中可能被暂停
        process.stdin.resume();

        return new Promise((resolve) => {
            const askForApiKey = () => {
                rl.question(chalk.yellow("请输入API密钥（输入'q'退出）："), (answer) => {
                    if (answer.toLowerCase() === 'q') {
                        if (apiKeys.length > 0) {
                            rl.close();
                            resolve(apiKeys);
                        } else {
                            process.stdout.write(chalk.red("至少需要提供一个API密钥\n"));
                            askForApiKey();
                        }
                    } else if (answer.trim()) {
                        apiKeys.push(answer.trim());
                        process.stdout.write(chalk.green("API密钥已添加\n"));
                        askForApiKey();
                    } else {
                        process.stdout.write(chalk.red("API密钥不能为空\n"));
                        askForApiKey();
                    }
                });
            };

            process.stdout.write(chalk.cyan("请输入API密钥，至少提供一个。输入'q'完成添加\n"));
            askForApiKey();
        });
    }
}

