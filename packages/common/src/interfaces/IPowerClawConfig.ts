import { UseModelContext } from "@/config/UseModelContext.js";
import { KnowledgeRagConfig } from "@/config/KnowledgeRagConfig.js";
import { RuntimeInfo } from "@/config/RuntimeInfo.js";
import { ContextCompactStrategyConfig } from "@/config/ContextCompactStrategyConfig.js";
import { ToolCallConfig } from "@/config/ToolCallConfig.js";
import { ChatSettings } from "@/config/ChatSettings.js";
import { TokensUsage } from "@/messages/message";

export interface IPowerClawConfig {
    /**
     * 端口号
     */
    port : number;

    /**
     * 主机地址
     */
    host : string;

    /**
     * 根目录
     */
    rootDir : string;

    /**
     * 模型上下文
     */
    useModelContext : UseModelContext[];

    /**
     * 系统运行时信息
     */
    systemRuntimeInfo : RuntimeInfo;

    /**
     * 版本号
     */
    version : string;

    /**
     * 是否加载完成
     */
    isLoaded : boolean;
    
    /**
     * 知识检索配置
     */
    knowledgeRagConfig : KnowledgeRagConfig;

    /**
     * 上下文压缩策略配置
     */
    contextCompactStrategyConfig : ContextCompactStrategyConfig;

    /**
     * 工具调用配置
     */
    toolCallConfig : ToolCallConfig;

    /**
     * 聊天设置配置
     */
    chatSettings : ChatSettings;

    /**
     * 加载配置文件
     * @param configPath 配置文件路径
     */
    loadConfig(configPath : string | undefined) : void;

    /**
     * 保存自定义模型配置
     */
    saveCustomModels(): void;

    /**
     * 保存配置文件
     */
    saveConfig() : Promise<void>;
    /**
     * 追加模型的总用量
     * @param modelId 模型ID
     * @param tokenUsage Tokens用量
     */
    appendModelTokenUsage(modelId: string, tokenUsage: TokensUsage): void;

    /**
     * 新增单个模型配置
     * @param modelCtx 模型上下文
     */
    addModelContext(modelCtx: UseModelContext): void;

    /**
     * 更新单个模型配置（不更新 APIKeys）
     * @param modelCtx 模型上下文（可以是部分字段）
     */
    updateModelContextWithoutApiKeys(modelCtx: Partial<UseModelContext> & { id: string }): void;

    /**
     * 删除单个模型配置
     * @param modelId 模型ID
     */
    removeModelContext(modelId: string): void;

    /**
     * 为指定模型添加 API Key
     * @param modelId 模型ID
     * @param apiKey API Key
     */
    addApiKey(modelId: string, apiKey: string): void;

    /**
     * 删除指定模型的 API Key
     * @param modelId 模型ID
     * @param apiKey API Key
     */
    removeApiKey(modelId: string, apiKey: string): void;
}
