import { CallFunction } from "@/messages/message";
import { ModelAI } from "./model";
import { MessageRole } from "@/enums/index";

interface KimiConfig {
    apiKey: string;
    baseURL?: string;
    model?: string;
    systemPrompt?: string;
}

export class KimiAI extends ModelAI {
    constructor(config: KimiConfig) {
        super({
            baseURL: "https://api.moonshot.cn",
            model: "moonshot-v1-8k",
            systemPrompt: "你是一个智能助手.",
            ...config
        });
    }

    protected getModelName(): string {
        return "Kimi";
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
