import { IMessageChannel } from "@/common/src/interfaces/IMessageChannel";
import * as readline from "readline";


export class ConsoleMessageChannel implements IMessageChannel {
    /**
     * 注册消息接收回调
     * @param callback 消息接收回调
     */
    public onMessage: ((message: String) => Promise<void>) | undefined = undefined;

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
     * 启动消息通道，开始监听用户输入
     */
    public start(): void {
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

