
/**
 * 请求用户输入中断
 */
export class AskForUserInputTerminate extends Error {
    /**
     * 询问用户输入的消息
     */
    public askMessage: string;

    constructor(askMessage : string) {
        super('Ask for user input');
        this.askMessage = askMessage;
    }
}
