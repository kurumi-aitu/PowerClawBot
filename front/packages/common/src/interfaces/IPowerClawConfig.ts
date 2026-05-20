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
}
