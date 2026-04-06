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

(async () => {
    const knowledgeManager = standaloneService.get(knowledgeManagerId);
    const textEmbedding = standaloneService.get(textEmbeddingId);
    const logger = standaloneService.get(loggerId) as ILogger;

    try {
        // 1. 展示当前知识库的所有内容
        logger.info('=== 展示知识库所有内容 ===');
        const allKnowledges = await knowledgeManager.listKnowledge();
        logger.info(`知识库总数: ${allKnowledges.length}`);

        allKnowledges.forEach((knowledge, index) => {
            logger.info(`\n知识库 ${index + 1}:`);
            logger.info(`  ID: ${knowledge.id}`);
            logger.info(`  名称: ${knowledge.name}`);
            logger.info(`  描述: ${knowledge.description}`);
            logger.info(`  文档类型: ${knowledge.documentType}`);
            logger.info(`  文档URL: ${knowledge.documentUrl}`);
            logger.info(`  标签: ${knowledge.tags.join(', ')}`);
            logger.info(`  创建时间: ${new Date(knowledge.createdAt).toLocaleString()}`);
        });

        // 2. 尝试匹配 'VPN公网地址' 这个文本进行查询
        logger.info('\n=== 查询 "VPN公网地址" ===');
        const queryText = 'VPN公网地址';
        const queryResults = await knowledgeManager.queryKnowledges(queryText);

        // 3. 展示查询结果
        logger.info(`\n查询关键词: "${queryText}"`);
        logger.info(`匹配结果数量: ${queryResults.length}`);

        queryResults.forEach((result, index) => {
            logger.info(`\n结果 ${index + 1}:`);
            logger.info(`  切片ID: ${result.id}`);
            logger.info(`  知识库ID: ${result.knowledgeId}`);
            logger.info(`  置信度: ${result.confidence.toFixed(4)}`);
            logger.info(`  内容: ${result.content.substring(0, 150)}${result.content.length > 150 ? '...' : ''}`);
            logger.info(`  标签: ${result.tags.join(', ')}`);
        });

        logger.info('\n=== 测试完成 ===');
    } catch (error) {
        logger.error('测试过程中发生错误:', error);
    }
})()

