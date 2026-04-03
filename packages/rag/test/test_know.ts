import { IKnowledgeManager, ITextEmbedding, PowerClawConfig } from "@xyxandwxx/common";
import { KnowledgeManager } from "../src/KnowledgeManager";
/**
 * 创建测试配置
 */
function createTestConfig(dbPath: string): PowerClawConfig {
    const config = new PowerClawConfig(undefined);
    config.rootDir = dbPath;
    config.knowledgeRagConfig = {
        topK: 5,
        confidenceThreshold: 0.05, // 降低阈值以适应 Mock embedding 的特性
        chunkSize: 1000,
        chunkOverlap: 200,
    };
    return config;
}

/**
 * Mock 文本嵌入服务
 */
class MockTextEmbedding implements ITextEmbedding {
    async embed(text: string): Promise<number[]> {
        // 返回固定长度的向量（模拟 768 维）
        return Array(768).fill(0).map((_, i) => Math.sin(i * 0.01 + text.length * 0.001));
    }

    async embeds(texts: string[]): Promise<number[][]> {
        return Promise.all(texts.map(text => this.embed(text)));
    }
}

(async () =>{
    const embedding = new MockTextEmbedding();
    const config = createTestConfig('./test_data/.test-db-123456');
    const knowledgeManager : IKnowledgeManager = new KnowledgeManager(config);
    (knowledgeManager as any).textEmbedding = embedding;
    let knowledge = undefined;
    // knowledge = await knowledgeManager.addKnowledge({
    //     id: '1',
    //     name: '测试知识',
    //     description: '这是一个测试知识',
    //     tags: ['测试'],
    //     createdAt: 0,
    //     updatedAt: 0,
    //     documentUrl: "hellow world!"
    // });

    console.log(knowledge);

    knowledge = await knowledgeManager.getKnowledge('1');
    console.log(knowledge);
})()

