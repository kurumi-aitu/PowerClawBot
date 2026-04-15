import { agentRuntimeId, fakeAgentToAsk, IAgent, IAgentBuildMessageContext, IAgentRuntime, ILogger } from "@xyxandwxx/common";

/**
 * 使用大模型重新生成查询语句
 * @param originalQuery  原始查询语句
 * @param context  当前 agent 的上下文
 * @param logger  日志记录器
 * @returns  返回重新生成的查询语句数组
 */
export async function regenerateQueries(originalQuery: string, context: IAgentBuildMessageContext, logger: ILogger): Promise<string[]> {
    logger.info(`尝试使用大模型重新生成查询语句`);

    try {
        // 使用大模型生成3个不同写法的查询语句
        const newQueriesResponse = await fakeAgentToAsk(
            `你是一个专业的查询优化助手。你的任务是根据用户的原始查询生成3个不同写法但意图相同的查询语句。`,
            `原始查询主题: "${originalQuery}"

请基于这个查询主题，生成3个字数相近但表述不同的查询语句。这些语句应该：
1. 保持与原查询相同的核心意图和主题
2. 使用不同的表达方式和关键词
3. 适合用于向量数据库检索

严格按照以下JSON格式返回，不要添加任何其他说明文字：
["查询语句1", "查询语句2", "查询语句3"]`,
            context,
            'query_regenerator',
            '重新生成知识库查询语句'
        );

        // 从返回内容中提取 JSON 数组部分
        const startIndex = newQueriesResponse.indexOf('[');
        const endIndex = newQueriesResponse.lastIndexOf(']');

        if (startIndex === -1 || endIndex === -1 || startIndex >= endIndex) {
            logger.warn('大模型返回的内容中未找到有效的 JSON 数组');
            throw new Error("无法生成有效的查询语句");
        }

        const jsonContent = newQueriesResponse.substring(startIndex, endIndex + 1);
        logger.info(`提取的 JSON 内容: ${jsonContent}`);

        // 解析返回的 JSON 数组
        const newQueries: string[] = JSON.parse(jsonContent);

        if (!Array.isArray(newQueries) || newQueries.length === 0) {
            logger.warn('大模型返回的查询语句格式不正确');
            throw new Error("无法生成有效的查询语句");
        }

        logger.info(`生成了${newQueries.length}个新查询语句: ${newQueries.join(', ')}`);
        return newQueries;

    } catch (error) {
        logger.error(`重新生成查询语句失败: ${error}`);
        throw error;
    }
}

