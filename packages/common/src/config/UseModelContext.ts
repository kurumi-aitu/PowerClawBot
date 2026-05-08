import { TokensUsage } from "@/messages/message";

/**
 * 使用的模型
 */
export interface UseModelContext {
    /**
     * 模型ID
     */
    id: string;
    /**
     * API密钥 以及备选密钥
     */
    apiKeys: string[];
    /**
     * 模型温度
     */
    temperature: number;

    /**
     * 模型的总用量
     */
    tokenUsage : TokensUsage;

    /**
     * 是否启用该模型
     * @default true
     */
    isEnable?: boolean;

}

