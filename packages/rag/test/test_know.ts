// 然后导入其他依赖
import { standaloneService, SyncDescriptor } from "@xyxandwxx/autofac";
import {
    agentManagerId,
    agentRuntimeId,
    modelId,
    PowerClawConfig,
    powerClawConfigId,
    skillManagerId,
    toolsManagerId,
    workflowPromptContextManagerId,
    loggerId,
    LogLevel,
    envManagerId,
    messageHandleId,
    CliLogger,
    ILogger,
    workflowPromptContextId,
    agentBuildMessageContextId,
    knowledgeManagerId,
    textEmbeddingId,
    userManagerId,
    contextAutoCompactId
} from '@xyxandwxx/common';
import { AgentBuildMessageContext, WorkflowMessageContext, WorkflowPromptContextManager, MessageHooker } from "@xyxandwxx/prompt";
import { EnvManager } from '@xyxandwxx/env';
import { TextEmbedding } from "@xyxandwxx/embed";
import { KnowledgeManager } from "../src/KnowledgeManager";

// /**
//  * 创建测试配置
//  */
// function createTestConfig(dbPath: string): PowerClawConfig {
//     const config = new PowerClawConfig("C:\\Users\\Kurumi\\AppData\\Roaming\\.power-claw-bot\\config.json");
//     // config.rootDir = dbPath;
//     // config.knowledgeRagConfig = {
//     //     embeddingMode: 'modelscope',
//     //     modelName: 'damo/nlp_corom_sentence-embedding_chinese-base',
//     //     openaiApiKey: 'sk-1234567890abcdef1234567890abcdef',
//     //     chunkSize: 500,
//     //     chunkOverlap: 100,
//     // };
//     return config;
// }

// 注册基础 Logger
standaloneService.register(loggerId, new SyncDescriptor(CliLogger, [LogLevel.Debug], true));
// 注册其他服务
standaloneService.register(powerClawConfigId, new SyncDescriptor(PowerClawConfig, [], true));
standaloneService.register(envManagerId, new SyncDescriptor(EnvManager, [], true));
standaloneService.register(knowledgeManagerId, new SyncDescriptor(KnowledgeManager, [], true));
standaloneService.register(textEmbeddingId, new SyncDescriptor(TextEmbedding, [], true));

standaloneService.startService();

(async () =>{
    const knowledgeManager = standaloneService.get(knowledgeManagerId);
    const textEmbedding = standaloneService.get(textEmbeddingId);



})()

