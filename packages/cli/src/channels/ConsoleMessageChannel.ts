import { autoWired } from "@xyxandwxx/autofac";
import { IMessageChannel, IMessageEngineContext, IWorkflowPromptContextManager, messageEngineContextId, MessageSession, PowerClawConfig, powerClawConfigId, workflowPromptContextManagerId } from "@xyxandwxx/common";
import { staticModelInfos } from "@xyxandwxx/common/src/config/StaticModelInfo";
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
        console.log("\n-------------------------------done---------------------------------\n");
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
        // todo 处理消息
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
}

