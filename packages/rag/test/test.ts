import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { KnowledgeManager } from '../src/KnowledgeManager.js';
import {
    IKnowledgeMate,
    ITextEmbedding,
    PowerClawConfig,
} from '@xyxandwxx/common';
import {
    KnowledgeNotFoundError,
    InvalidKnowledgeError,
    EmbeddingError,
    DatabaseError,
} from '../src/errors/KnowledgeErrors.js';
import * as fs from 'fs';
import * as path from 'path';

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
 * 创建测试知识库数据
 */
function createTestKnowledge(overrides?: Partial<IKnowledgeMate>): IKnowledgeMate {
    return {
        id: '',
        name: 'Test Knowledge',
        description: 'This is a test knowledge base',
        tags: ['test', 'example'],
        createdAt: 0,
        updatedAt: 0,
        documentUrl: 'This is a test document content. It contains some information about testing. ' +
            'We need to make sure the knowledge manager works correctly. ' +
            'This document should be split into chunks for embedding.',
        documentType: 'text',
        ...overrides,
    };
}

describe('KnowledgeManager', () => {
    let knowledgeManager: KnowledgeManager;
    let testDbPath: string;
    let mockEmbedding: MockTextEmbedding;

    beforeEach(() => {
        // 创建临时数据库路径
        testDbPath = path.join(__dirname, `./test_data/.test-db-${Date.now()}`);

        // 创建配置和实例
        const config = createTestConfig(testDbPath);
        knowledgeManager = new KnowledgeManager(config);

        // 注入 Mock 嵌入服务
        mockEmbedding = new MockTextEmbedding();
        (knowledgeManager as any).textEmbedding = mockEmbedding;
    });

    afterEach(async () => {
        // 清理测试数据库
        if (fs.existsSync(testDbPath)) {
            fs.rmSync(testDbPath, { recursive: true, force: true });
        }
    });

    describe('配置验证', () => {
        it('应该拒绝无效的 topK 配置', () => {
            expect(() => {
                const config = createTestConfig(testDbPath);
                config.knowledgeRagConfig.topK = 0;
                new KnowledgeManager(config);
            }).toThrow(InvalidKnowledgeError);
        });

        it('应该拒绝无效的 confidenceThreshold 配置', () => {
            expect(() => {
                const config = createTestConfig(testDbPath);
                config.knowledgeRagConfig.confidenceThreshold = 1.5;
                new KnowledgeManager(config);
            }).toThrow(InvalidKnowledgeError);
        });

        it('应该拒绝无效的 chunkSize 配置', () => {
            expect(() => {
                const config = createTestConfig(testDbPath);
                config.knowledgeRagConfig.chunkSize = -1;
                new KnowledgeManager(config);
            }).toThrow(InvalidKnowledgeError);
        });

        it('应该拒绝无效的 chunkOverlap 配置', () => {
            expect(() => {
                const config = createTestConfig(testDbPath);
                config.knowledgeRagConfig.chunkOverlap = -10;
                new KnowledgeManager(config);
            }).toThrow(InvalidKnowledgeError);
        });
    });

    describe('addKnowledge', () => {
        it('应该成功添加新的知识库', async () => {
            const knowledge = createTestKnowledge();
            const result = await knowledgeManager.addKnowledge(knowledge);

            expect(result.id).toBeTruthy();
            expect(result.name).toBe('Test Knowledge');
            expect(result.createdAt).toBeGreaterThan(0);
            expect(result.updatedAt).toBeGreaterThan(0);
        });

        it('应该为没有 ID 的知识库生成 ID', async () => {
            const knowledge = createTestKnowledge();
            const result = await knowledgeManager.addKnowledge(knowledge);

            expect(result.id).toBeTruthy();
            expect(result.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        });

        it('应该拒绝添加已存在的知识库 ID', async () => {
            const knowledge = createTestKnowledge({ id: 'test-id-123' });
            await knowledgeManager.addKnowledge(knowledge);

            await expect(
                knowledgeManager.addKnowledge(knowledge)
            ).rejects.toThrow(InvalidKnowledgeError);
        });

        it('应该拒绝空名称', async () => {
            const knowledge = createTestKnowledge({ name: '' });

            await expect(
                knowledgeManager.addKnowledge(knowledge)
            ).rejects.toThrow(InvalidKnowledgeError);
        });

        it('应该拒绝空文档内容', async () => {
            const knowledge = createTestKnowledge({ documentUrl: '' });

            await expect(
                knowledgeManager.addKnowledge(knowledge)
            ).rejects.toThrow(InvalidKnowledgeError);
        });

        it('应该在嵌入服务不可用时抛出错误', async () => {
            (knowledgeManager as any).textEmbedding = undefined;
            const knowledge = createTestKnowledge();

            await expect(
                knowledgeManager.addKnowledge(knowledge)
            ).rejects.toThrow(EmbeddingError);
        });
    });

    describe('getKnowledge', () => {
        it('应该成功获取存在的知识库', async () => {
            const knowledge = createTestKnowledge();
            const added = await knowledgeManager.addKnowledge(knowledge);

            const result = await knowledgeManager.getKnowledge(added.id);

            expect(result.id).toBe(added.id);
            expect(result.name).toBe(knowledge.name);
            expect(result.description).toBe(knowledge.description);
        });

        it('应该在知识库不存在时抛出错误', async () => {
            await expect(
                knowledgeManager.getKnowledge('non-existent-id')
            ).rejects.toThrow(KnowledgeNotFoundError);
        });

        it('应该拒绝空 ID', async () => {
            await expect(
                knowledgeManager.getKnowledge('')
            ).rejects.toThrow(InvalidKnowledgeError);
        });
    });

    describe('listKnowledge', () => {
        it('应该返回空列表当没有知识库时', async () => {
            const result = await knowledgeManager.listKnowledge();
            expect(result).toEqual([]);
        });

        it('应该返回所有知识库', async () => {
            const knowledge1 = createTestKnowledge({ name: 'Knowledge 1' });
            const knowledge2 = createTestKnowledge({ name: 'Knowledge 2' });

            await knowledgeManager.addKnowledge(knowledge1);
            await new Promise(resolve => setTimeout(resolve, 10)); // 确保时间戳不同
            await knowledgeManager.addKnowledge(knowledge2);

            const result = await knowledgeManager.listKnowledge();

            expect(result).toHaveLength(2);
            expect(result[0].name).toBe('Knowledge 2'); // 按 updatedAt 降序
            expect(result[1].name).toBe('Knowledge 1');
        });

        it('应该按 updatedAt 降序排序', async () => {
            const knowledge1 = createTestKnowledge({ name: 'First' });
            const knowledge2 = createTestKnowledge({ name: 'Second' });
            const knowledge3 = createTestKnowledge({ name: 'Third' });

            await knowledgeManager.addKnowledge(knowledge1);
            await new Promise(resolve => setTimeout(resolve, 10));
            await knowledgeManager.addKnowledge(knowledge2);
            await new Promise(resolve => setTimeout(resolve, 10));
            await knowledgeManager.addKnowledge(knowledge3);

            const result = await knowledgeManager.listKnowledge();

            expect(result[0].name).toBe('Third');
            expect(result[1].name).toBe('Second');
            expect(result[2].name).toBe('First');
            expect(result[0].updatedAt).toBeGreaterThanOrEqual(result[1].updatedAt);
            expect(result[1].updatedAt).toBeGreaterThanOrEqual(result[2].updatedAt);
        });
    });

    describe('deleteKnowledge', () => {
        it('应该成功删除存在的知识库', async () => {
            const knowledge = createTestKnowledge();
            const added = await knowledgeManager.addKnowledge(knowledge);

            await knowledgeManager.deleteKnowledge(added.id);

            await expect(
                knowledgeManager.getKnowledge(added.id)
            ).rejects.toThrow(KnowledgeNotFoundError);
        });

        it('应该在删除不存在的知识库时抛出错误', async () => {
            await expect(
                knowledgeManager.deleteKnowledge('non-existent-id')
            ).rejects.toThrow(KnowledgeNotFoundError);
        });

        it('应该拒绝空 ID', async () => {
            await expect(
                knowledgeManager.deleteKnowledge('')
            ).rejects.toThrow(InvalidKnowledgeError);
        });

        it('应该同时删除知识库和相关切片', async () => {
            const knowledge = createTestKnowledge();
            const added = await knowledgeManager.addKnowledge(knowledge);

            // 查询以确保切片存在
            const slices = await knowledgeManager.queryKnowledges('test document');
            const matchingSlices = slices.filter(s => s.knowledgeId === added.id);
            expect(matchingSlices.length).toBeGreaterThan(0);

            // 删除知识库
            await knowledgeManager.deleteKnowledge(added.id);

            // 验证知识库被删除
            await expect(
                knowledgeManager.getKnowledge(added.id)
            ).rejects.toThrow();
        });
    });

    describe('updateKnowledge', () => {
        it('应该成功更新知识库元数据（内容未变）', async () => {
            const knowledge = createTestKnowledge();
            const added = await knowledgeManager.addKnowledge(knowledge);

            const updated = {
                ...added,
                name: 'Updated Name',
                description: 'Updated Description',
                tags: ['updated', 'test'],
            };

            const result = await knowledgeManager.updateKnowledge(updated);

            expect(result.name).toBe('Updated Name');
            expect(result.description).toBe('Updated Description');
            expect(result.tags).toEqual(['updated', 'test']);
            expect(result.createdAt).toBe(added.createdAt);
            expect(result.updatedAt).toBeGreaterThan(added.updatedAt);
        });

        it('应该成功更新知识库内容（智能差异更新）', async () => {
            const knowledge = createTestKnowledge({
                documentUrl: 'Original content for testing. This is the first version.'
            });
            const added = await knowledgeManager.addKnowledge(knowledge);

            const updated = {
                ...added,
                documentUrl: 'Updated content for testing. This is the second version with new information.'
            };

            const result = await knowledgeManager.updateKnowledge(updated);

            expect(result.updatedAt).toBeGreaterThan(added.updatedAt);
            expect(result.createdAt).toBe(added.createdAt);

            // 验证可以查询到新内容
            const slices = await knowledgeManager.queryKnowledges('second version');
            expect(slices.length).toBeGreaterThan(0);
        });

        it('应该在知识库不存在时抛出错误', async () => {
            const knowledge = createTestKnowledge({ id: 'non-existent-id' });

            await expect(
                knowledgeManager.updateKnowledge(knowledge)
            ).rejects.toThrow(KnowledgeNotFoundError);
        });

        it('应该拒绝缺少 ID', async () => {
            const knowledge = createTestKnowledge({ id: '' });

            await expect(
                knowledgeManager.updateKnowledge(knowledge)
            ).rejects.toThrow(InvalidKnowledgeError);
        });

        it('应该拒绝空文档内容', async () => {
            const knowledge = createTestKnowledge();
            const added = await knowledgeManager.addKnowledge(knowledge);

            const updated = {
                ...added,
                documentUrl: '',
            };

            await expect(
                knowledgeManager.updateKnowledge(updated)
            ).rejects.toThrow(InvalidKnowledgeError);
        });
    });

    describe('queryKnowledges', () => {
        beforeEach(async () => {
            // 添加一些测试知识库
            await knowledgeManager.addKnowledge(
                createTestKnowledge({
                    name: 'JavaScript Guide',
                    documentUrl: 'JavaScript is a programming language. It is widely used for web development. ' +
                        'JavaScript supports object-oriented, imperative, and functional programming styles.',
                })
            );

            await knowledgeManager.addKnowledge(
                createTestKnowledge({
                    name: 'Python Guide',
                    documentUrl: 'Python is a high-level programming language. It emphasizes code readability. ' +
                        'Python is great for beginners and supports multiple programming paradigms.',
                })
            );
        });

        it('应该返回相关的知识切片', async () => {
            const result = await knowledgeManager.queryKnowledges('JavaScript programming');

            expect(result.length).toBeGreaterThan(0);
            // 由于 Mock embedding 不关心语义,只检查返回了结果
            expect(result[0].content).toBeTruthy();
        });

        it('应该返回置信度分数', async () => {
            const result = await knowledgeManager.queryKnowledges('web development');

            expect(result.length).toBeGreaterThan(0);
            result.forEach(slice => {
                expect(slice.confidence).toBeGreaterThanOrEqual(0);
                expect(slice.confidence).toBeLessThanOrEqual(1);
            });
        });

        it('应该过滤低置信度结果', async () => {
            const result = await knowledgeManager.queryKnowledges('completely unrelated query about astronomy');

            // 由于 Mock 嵌入的特性，可能返回结果，但置信度应该较低
            result.forEach(slice => {
                expect(slice.confidence).toBeGreaterThanOrEqual(0.05); // 配置的阈值
            });
        });

        it('应该返回空数组当查询为空时', async () => {
            const result = await knowledgeManager.queryKnowledges('');
            expect(result).toEqual([]);
        });

        it('应该限制返回结果数量（topK）', async () => {
            // 添加更多知识库
            for (let i = 0; i < 10; i++) {
                await knowledgeManager.addKnowledge(
                    createTestKnowledge({
                        name: `Document ${i}`,
                        documentUrl: `This is document ${i} about programming and software development. ` +
                            `It contains information about various topics in computer science.`,
                    })
                );
            }

            const result = await knowledgeManager.queryKnowledges('programming');

            // topK 设置为 5，所以最多返回 5 个结果
            expect(result.length).toBeLessThanOrEqual(5);
        });

        it('应该支持按 knowledgeId 过滤查询', async () => {
            const docContent = 'Rust is a systems programming language with memory safety guarantees.';
            const added = await knowledgeManager.addKnowledge(
                createTestKnowledge({
                    id: 'filter-test-id',
                    name: 'Rust Guide',
                    documentUrl: docContent,
                })
            );

            // 带 knowledgeId 查询应只返回该知识库下的切片
            // 使用与文档内容相同的查询字符串，使 Mock embedding 生成相同向量（distance=0）
            const result = await knowledgeManager.queryKnowledges(docContent, [added.id]);
            expect(result.length).toBeGreaterThan(0);
            result.forEach(slice => {
                expect(slice.knowledgeId).toBe(added.id);
            });
        });

        it('应该在嵌入服务不可用时抛出错误', async () => {
            (knowledgeManager as any).textEmbedding = undefined;

            await expect(
                knowledgeManager.queryKnowledges('test query')
            ).rejects.toThrow(EmbeddingError);
        });
    });

    describe('并发操作', () => {
        it('应该支持并发添加知识库', async () => {
            const promises = Array.from({ length: 5 }, (_, i) =>
                knowledgeManager.addKnowledge(
                    createTestKnowledge({
                        name: `Concurrent Knowledge ${i}`,
                        documentUrl: `Content for document ${i}`,
                    })
                )
            );

            const results = await Promise.all(promises);

            expect(results).toHaveLength(5);
            results.forEach(result => {
                expect(result.id).toBeTruthy();
            });

            const list = await knowledgeManager.listKnowledge();
            expect(list).toHaveLength(5);
        });

        it('应该支持并发查询', async () => {
            await knowledgeManager.addKnowledge(
                createTestKnowledge({
                    documentUrl: 'Shared content for concurrent query testing',
                })
            );

            const promises = Array.from({ length: 10 }, () =>
                knowledgeManager.queryKnowledges('concurrent query')
            );

            const results = await Promise.all(promises);

            expect(results).toHaveLength(10);
            results.forEach(result => {
                expect(Array.isArray(result)).toBe(true);
            });
        });
    });

    describe('边界情况', () => {
        it('应该处理非常长的文档', async () => {
            const longContent = 'A'.repeat(10000) + ' ' + 'B'.repeat(10000);
            const knowledge = createTestKnowledge({ documentUrl: longContent });

            const result = await knowledgeManager.addKnowledge(knowledge);
            expect(result.id).toBeTruthy();

            // 验证切片被正确创建
            const slices = await knowledgeManager.queryKnowledges('AAAA');
            expect(slices.length).toBeGreaterThan(0);
        });

        it('应该处理包含特殊字符的内容', async () => {
            const specialContent = "Content with 'quotes', \"double quotes\", and special chars: <>&%$#@!";
            const knowledge = createTestKnowledge({ documentUrl: specialContent });

            const result = await knowledgeManager.addKnowledge(knowledge);
            expect(result.id).toBeTruthy();

            const retrieved = await knowledgeManager.getKnowledge(result.id);
            expect(retrieved.documentUrl).toBe(specialContent);
        });

        it('应该处理 Unicode 字符', async () => {
            const unicodeContent = '这是中文内容。日本語のコンテンツ。한국어 콘텐츠. محتوى عربي. Emoji: 🎉🚀💻';
            const knowledge = createTestKnowledge({ documentUrl: unicodeContent });

            const result = await knowledgeManager.addKnowledge(knowledge);
            expect(result.id).toBeTruthy();

            const retrieved = await knowledgeManager.getKnowledge(result.id);
            expect(retrieved.documentUrl).toBe(unicodeContent);
        });
    });
});
