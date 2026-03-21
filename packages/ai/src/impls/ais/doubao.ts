import { CallFunction } from "@/messages/message";
import { ModelAI } from "./model";
import { MessageRole } from "@/enums/index";

interface DoubaoConfig {
    apiKey: string;
    baseURL?: string;
    model?: string;
    systemPrompt?: string;
}

export class DoubaoAI extends ModelAI {
    constructor(config: DoubaoConfig) {
        super({
            baseURL: "https://ark.cn-beijing.volces.com/api/v3",
            model: "ep-20241230163131-7b8v8",
            systemPrompt: "你是一个智能助手.",
            ...config
        });
    }

    protected getModelName(): string {
        return "Doubao";
    }

    protected async callAPIStream(messages: any[]): Promise<{content: string, toolCalls: CallFunction[] | undefined}> {
        const url = `${this.config.baseURL}/chat/completions`;
        
        const response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${this.config.apiKey}`
            },
            body: JSON.stringify({
                model: this.config.model,
                messages: messages,
                stream: true
            })
        });

        return this.processStreamResponse(response);
    }
}
