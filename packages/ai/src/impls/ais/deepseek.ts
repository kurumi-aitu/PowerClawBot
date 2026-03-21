import { CallFunction } from "@/messages/message";
import { ModelAI } from "./model";
import { MessageRole } from "@/enums/index";

interface DeepSeekConfig {
    apiKey: string;
    baseURL?: string;
    model?: string;
    systemPrompt?: string;
}

export class DeepSeekAI extends ModelAI {
    constructor(config: DeepSeekConfig) {
        super({
            baseURL: "https://api.deepseek.com",
            model: "deepseek-reasoning",
            systemPrompt: "You are a helpful assistant.",
            ...config
        });
    }

    protected getModelName(): string {
        return "DeepSeek";
    }

    protected async callAPIStream(messages: any[]): Promise<{content: string, toolCalls: CallFunction[] | undefined}> {
        const url = `${this.config.baseURL}/v1/chat/completions`;
        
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
