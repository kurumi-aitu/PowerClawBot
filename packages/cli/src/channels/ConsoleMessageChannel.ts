import { autoWired } from "@xyxandwxx/autofac";
import { IMessageChannel, IMessageEngineContext, IWorkflowPromptContextManager, messageEngineContextId, MessageSession, PowerClawConfig, powerClawConfigId, workflowPromptContextManagerId } from "@xyxandwxx/common";
import { staticModelInfos } from "@xyxandwxx/common";
import * as readline from "readline";


export class ConsoleMessageChannel implements IMessageChannel {
    /**
     * 配置文件
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;
    
    /**
     * 消息引擎上下文
     */
    @autoWired(messageEngineContextId)
    private messageEngineContext : IMessageEngineContext | undefined;

    /**
     * 发送一条错误消息
     * @param error 错误内容
     */
    public async error(error: string): Promise<void> {
        process.stderr.write(error);
    }
    
    /**
     * 发送一条完成消息
     */
    public async done(): Promise<void> {
        process.stdout.write("\n-------------------------------完成---------------------------------\n");
    }
    /**
     * 发送一条消息
     * @param content 消息内容
     */
    public async message(content: string): Promise<void> {
        process.stdout.write(content);
    }

    
    /**
     * 处理消息
     * @param message 消息内容
     */
    public async onMessage(message: string): Promise<void> {
        // 生成会话ID（简单使用时间戳）
        const sessionId = Date.now().toString();
        await this.handleUserMessage(message, sessionId);
    }

    /**
     * 处理用户消息
     * @param message 用户消息
     * @param sessionId 会话ID
     */
    private async handleUserMessage(message : string, sessionId : string) {
        const session : MessageSession = {
            sessionId,
            newMessage: message,
            documents: [],
            from: "consoleChannel",
            messageId: message,
        }

        await this.messageEngineContext?.run(session, this);
    }

    /**
     * 启动消息通道，开始监听用户输入
     */
    public async startChannel(): Promise<void> {
        // 检查配置是否存在
        if (!this.config || this.config.useModelContext.useModels.length === 0) {
            await this.runConfigurationFlow();
        }

        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        rl.on("line", async (input) => {
            if (this.onMessage) {
                await this.onMessage(input);
            }
        });
    }

    /**
     * 运行配置流程
     */
    private async runConfigurationFlow(): Promise<void> {
        await this.message("欢迎使用 Power Claw Bot！");
        await this.message("让我们开始配置...\n\n");

        // 选择模型
        const selectedModel = await this.promptModelSelection();
        if (!selectedModel) {
            await this.error("未选择模型，退出配置\n");
            process.exit(1);
        }

        // 输入API密钥
        const apiKeys = await this.promptApiKeys();
        if (apiKeys.length === 0) {
            await this.error("未提供API密钥，退出配置\n");
            process.exit(1);
        }

        // 更新配置
        if (this.config) {
            this.config.useModelContext.useModels = [{
                id: selectedModel.id,
                apiKeys: apiKeys
            }];

            // 保存配置
            await this.config.saveConfig();
            await this.message("配置已保存！\n\n");
        }

        await this.message("配置完成，开始对话...\n\n");
    }

    /**
     * 提示用户选择模型
     */
    private async promptModelSelection(): Promise<any> {
        await this.message("请选择要使用的模型：\n");

        staticModelInfos.forEach((model, index) => {
            process.stdout.write(`${index + 1}. ${model.id} - ${model.description} (${model.companyName})\n`);
        });

        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        return new Promise((resolve) => {
            rl.question("请输入模型编号：", (answer) => {
                rl.close();
                const index = parseInt(answer) - 1;
                if (index >= 0 && index < staticModelInfos.length) {
                    resolve(staticModelInfos[index]);
                } else {
                    resolve(null);
                }
            });
        });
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

        return new Promise((resolve) => {
            const askForApiKey = () => {
                rl.question("请输入API密钥（输入'q'退出）：", (answer) => {
                    if (answer.toLowerCase() === 'q') {
                        if (apiKeys.length > 0) {
                            rl.close();
                            resolve(apiKeys);
                        } else {
                            process.stdout.write("至少需要提供一个API密钥\n");
                            askForApiKey();
                        }
                    } else if (answer.trim()) {
                        apiKeys.push(answer.trim());
                        process.stdout.write("API密钥已添加\n");
                        askForApiKey();
                    } else {
                        process.stdout.write("API密钥不能为空\n");
                        askForApiKey();
                    }
                });
            };

            process.stdout.write("请输入API密钥，至少提供一个。输入'q'完成添加\n");
            askForApiKey();
        });
    }
}

