import path from 'path';
import fs from 'fs';
import {
    ChannelMessageType,
    IMessageOrientedMiddleware,
    messageMiddlewareId,
    ITextEmbedding,
    textEmbeddingId,
} from '@xyxandwxx/common';
import { autoWired } from '@xyxandwxx/autofac';
import {
    contextAutoCompactId,
    IAgentBuildMessageContext,
    IAgentMemorySystem,
    IContextAutoCompact,
    ILogger,
    loggerId,
    LongTermMemory,
    IAgent,
    IPowerClawConfig,
    powerClawConfigId,
    fakeAgentToAsk,
} from '@xyxandwxx/common';
import { cosineSimilarity } from './utils/vectorUtils.js';
import { estimateTokens } from './utils/tokenUtils.js';

export class MemorySystem implements IAgentMemorySystem {
    /**
     * 代理内存提示
     */
    public agentMemoryPrompt?: string;

    /**
     * 上下文自动压缩器
     */
    @autoWired(contextAutoCompactId)
    private contextAutoCompact: IContextAutoCompact | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger: ILogger | undefined;

    /**
     * 消息中间件
     */
    @autoWired(messageMiddlewareId)
    private messageMiddleware?: IMessageOrientedMiddleware;

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config: IPowerClawConfig | undefined;

    /**
     * 文本嵌入模型（可选，用于向量相似度检索增强）
     */
    @autoWired(textEmbeddingId)
    private textEmbedding?: ITextEmbedding;

    // ==================== 单会话上下文压缩 ====================

    /**
     * 检查并压缩上下文
     */
    private async checkAndCompactContext(agentContext: IAgentBuildMessageContext): Promise<void> {
        if (!this.contextAutoCompact) {
            return;
        }

        try {
            const result = await this.contextAutoCompact.autoCompact(agentContext);

            if (result.compacted) {
                this.logger?.debug(
                    `[MemorySystem] 上下文压缩完成，压缩前: ${result.beforeTokens} tokens, 压缩后: ${result.afterTokens} tokens`
                );
                await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(
                    agentContext.workflowPromptContext!.session!.sessionId,
                    ChannelMessageType.AssistantMessage,
                    {
                        message: `\n\n> 📝 **上下文已自动压缩**\n> 原消息: ${result.beforeTokens} tokens → 压缩后: ${result.afterTokens} tokens\n> 策略: ${result.strategy || 'summarize'}\n`,
                        agentName: agentContext.agent!.name
                    }
                );

                // 将压缩摘要归档为长期记忆
                if (result.summary) {
                    try {
                        const username = agentContext.workflowPromptContext?.username || '';
                        const agentName = agentContext.agent?.name || '';
                        if (username && agentName) {
                            await this.archiveMemory(
                                username,
                                agentName,
                                `会话摘要 ${new Date().toLocaleString()}`,
                                result.summary,
                                ['auto-archive', 'context-summary']
                            );
                            this.logger?.debug(`[MemorySystem] 会话摘要已归档为长期记忆`);
                        }
                    } catch (archiveErr) {
                        this.logger?.warn(`[MemorySystem] 归档会话摘要失败: ${archiveErr}`);
                    }
                }
            } else {
                this.logger?.debug(`[MemorySystem] 上下文未压缩，原因: ${result.reason}`);
            }
        } catch (error) {
            this.logger?.error(`[MemorySystem] 上下文压缩失败: ${error}`);
        }
    }

    // ==================== 长期记忆管理（跨会话持久化）====================

    /**
     * 获取用户长期记忆的存储目录
     */
    private getUserMemoryDir(username: string): string {
        return path.join(this.config!.rootDir, 'users', username, 'memory');
    }

    /**
     * 获取指定 Agent 的记忆目录
     */
    private getAgentMemoryDir(username: string, agentName: string): string {
        return path.join(this.getUserMemoryDir(username), agentName);
    }

    /**
     * 获取 Agent 记忆的索引文件路径
     */
    private getAgentIndexFile(username: string, agentName: string): string {
        return path.join(this.getAgentMemoryDir(username, agentName), 'index.json');
    }

    /**
     * 获取 Agent 记忆的向量索引文件路径
     */
    private getAgentVectorsFile(username: string, agentName: string): string {
        return path.join(this.getAgentMemoryDir(username, agentName), 'vectors.json');
    }

    /**
     * 确保目录存在
     */
    private async ensureDir(dir: string): Promise<void> {
        await fs.promises.mkdir(dir, { recursive: true });
    }

    /**
     * 读取 Agent 的记忆索引
     */
    private async readAgentIndex(username: string, agentName: string): Promise<LongTermMemory[]> {
        const indexFile = this.getAgentIndexFile(username, agentName);
        try {
            const content = await fs.promises.readFile(indexFile, 'utf-8');
            return JSON.parse(content);
        } catch {
            return [];
        }
    }

    /**
     * 写入 Agent 的记忆索引
     */
    private async writeAgentIndex(username: string, agentName: string, memories: LongTermMemory[]): Promise<void> {
        const indexFile = this.getAgentIndexFile(username, agentName);
        await this.ensureDir(path.dirname(indexFile));
        await fs.promises.writeFile(indexFile, JSON.stringify(memories, null, 2), 'utf-8');
    }

    /**
     * 读取 Agent 的向量索引
     */
    private async readAgentVectors(username: string, agentName: string): Promise<Record<string, number[]>> {
        const vectorsFile = this.getAgentVectorsFile(username, agentName);
        try {
            const content = await fs.promises.readFile(vectorsFile, 'utf-8');
            return JSON.parse(content);
        } catch {
            return {};
        }
    }

    /**
     * 写入 Agent 的向量索引
     */
    private async writeAgentVectors(
        username: string,
        agentName: string,
        vectors: Record<string, number[]>
    ): Promise<void> {
        const vectorsFile = this.getAgentVectorsFile(username, agentName);
        await this.ensureDir(path.dirname(vectorsFile));
        await fs.promises.writeFile(vectorsFile, JSON.stringify(vectors, null, 2), 'utf-8');
    }

    /**
     * 读取记忆内容文件
     */
    private async readMemoryContent(username: string, agentName: string, id: string): Promise<string> {
        const contentFile = path.join(this.getAgentMemoryDir(username, agentName), `${id}.md`);
        try {
            return await fs.promises.readFile(contentFile, 'utf-8');
        } catch {
            return '';
        }
    }

    /**
     * 写入记忆内容文件
     */
    private async writeMemoryContent(username: string, agentName: string, id: string, content: string): Promise<void> {
        const contentFile = path.join(this.getAgentMemoryDir(username, agentName), `${id}.md`);
        await this.ensureDir(path.dirname(contentFile));
        await fs.promises.writeFile(contentFile, content, 'utf-8');
    }

    /**
     * 删除记忆内容文件
     */
    private async deleteMemoryContent(username: string, agentName: string, id: string): Promise<void> {
        const contentFile = path.join(this.getAgentMemoryDir(username, agentName), `${id}.md`);
        try {
            await fs.promises.unlink(contentFile);
        } catch {
            // 文件不存在时忽略
        }
    }

    /**
     * 限制记忆返回数量
     */
    private limitMemories(memories: LongTermMemory[], limit?: number): LongTermMemory[] {
        if (limit && limit > 0) {
            return memories.slice(0, limit);
        }
        return memories;
    }

    // ==================== 内部查询与存储方法 ====================

    /**
     * 查询记忆（内部通用方法）
     */
    private async queryMemories(
        username: string,
        opts?: {
            agentName?: string;
            keyword?: string;
            limit?: number;
            includeContent?: boolean;
        }
    ): Promise<LongTermMemory[]> {
        if (!username) {
            return [];
        }

        const userDir = this.getUserMemoryDir(username);

        try {
            await fs.promises.access(userDir);
        } catch {
            return [];
        }

        const allMemories: LongTermMemory[] = [];

        try {
            const entries = await fs.promises.readdir(userDir, { withFileTypes: true });
            const agentDirs = entries.filter(e => e.isDirectory()).map(e => e.name);

            for (const agentName of agentDirs) {
                if (opts?.agentName && opts.agentName !== agentName) {
                    continue;
                }

                const memories = await this.readAgentIndex(username, agentName);

                for (const memory of memories) {
                    memory.agentName = agentName;
                    if (opts?.includeContent !== false) {
                        memory.content = await this.readMemoryContent(username, agentName, memory.id);
                    } else {
                        memory.content = '';
                    }
                    allMemories.push(memory);
                }
            }
        } catch (error) {
            this.logger?.error(`[MemorySystem] 读取长期记忆失败: ${error}`);
            return [];
        }

        // 关键词检索
        if (opts?.keyword) {
            const hasEmbedding = !!this.textEmbedding;

            if (hasEmbedding) {
                // 向量相似度排序
                try {
                    const keywordVector = await this.textEmbedding!.embed(opts.keyword);
                    const scoredMemories: Array<{ memory: LongTermMemory; score: number }> = [];

                    for (const agentName of [...new Set(allMemories.map(m => m.agentName!))]) {
                        const vectors = await this.readAgentVectors(username, agentName);
                        const agentMemories = allMemories.filter(m => m.agentName === agentName);

                        for (const memory of agentMemories) {
                            const vec = vectors[memory.id];
                            if (vec) {
                                const score = cosineSimilarity(keywordVector, vec);
                                scoredMemories.push({ memory, score });
                            } else {
                                // 无向量时回退到文本匹配（兜底）
                                const kw = opts.keyword!.toLowerCase();
                                const text = (memory.title + ' ' + memory.content).toLowerCase();
                                const score = text.includes(kw) ? 0.3 : 0;
                                scoredMemories.push({ memory, score });
                            }
                        }
                    }

                    // 按相似度降序排列，过滤掉 0 分的
                    scoredMemories.sort((a, b) => b.score - a.score);
                    const filtered = scoredMemories.filter(s => s.score > 0).map(s => s.memory);
                    return this.limitMemories(filtered, opts?.limit);
                } catch (err) {
                    this.logger?.warn(`[MemorySystem] 向量检索失败，回退到文本匹配: ${err}`);
                    // 回退到文本匹配
                }
            }

            // 纯文本匹配（向量不可用或失败时回退）
            const keyword = opts.keyword.toLowerCase();
            const filtered = allMemories.filter(m => {
                const text = (m.title + ' ' + m.content).toLowerCase();
                return text.includes(keyword);
            });
            return this.limitMemories(filtered, opts?.limit);
        }

        // 无关键词：按更新时间降序
        allMemories.sort((a, b) => b.updatedAt - a.updatedAt);
        return this.limitMemories(allMemories, opts?.limit);
    }

    /**
     * 保存一条长期记忆（内部方法）
     */
    private async saveMemory(
        username: string,
        memory: LongTermMemory
    ): Promise<LongTermMemory> {
        if (!username || !memory.agentName) {
            throw new Error('用户名和智能体名称不能为空');
        }

        const agentName = memory.agentName;
        const memories = await this.readAgentIndex(username, agentName);

        const now = Date.now();
        const isNew = !memories.some(m => m.id === memory.id);

        if (isNew) {
            memory.id = memory.id || `mem_${now}_${Math.random().toString(36).slice(2, 8)}`;
            memory.createdAt = now;
            memory.updatedAt = now;
            memories.push(memory);
        } else {
            const index = memories.findIndex(m => m.id === memory.id);
            if (index >= 0) {
                memories[index] = {
                    ...memories[index],
                    ...memory,
                    updatedAt: now,
                };
            }
        }

        // 写入索引和内容
        await this.writeAgentIndex(username, agentName, memories);
        await this.writeMemoryContent(username, agentName, memory.id, memory.content);

        // 若嵌入模型可用，生成并存储向量
        if (this.textEmbedding) {
            try {
                const textToEmbed = `${memory.title}\n${memory.content}`;
                const vector = await this.textEmbedding.embed(textToEmbed);
                const vectors = await this.readAgentVectors(username, agentName);
                vectors[memory.id] = vector;
                await this.writeAgentVectors(username, agentName, vectors);
            } catch (err) {
                this.logger?.warn(`[MemorySystem] 记忆向量生成失败: ${err}`);
            }
        }

        this.logger?.debug(`[MemorySystem] 长期记忆已${isNew ? '创建' : '更新'}: ${memory.title}`);
        return memory;
    }

    /**
     * 删除一条长期记忆（内部方法）
     */
    private async deleteMemory(username: string, id: string): Promise<boolean> {
        if (!username || !id) {
            return false;
        }

        try {
            const userDir = this.getUserMemoryDir(username);
            const entries = await fs.promises.readdir(userDir, { withFileTypes: true });
            const agentDirs = entries.filter(e => e.isDirectory()).map(e => e.name);

            for (const agentName of agentDirs) {
                const memories = await this.readAgentIndex(username, agentName);
                const index = memories.findIndex(m => m.id === id);

                if (index >= 0) {
                    memories.splice(index, 1);
                    await this.writeAgentIndex(username, agentName, memories);
                    await this.deleteMemoryContent(username, agentName, id);

                    // 同时删除向量
                    const vectors = await this.readAgentVectors(username, agentName);
                    if (vectors[id]) {
                        delete vectors[id];
                        await this.writeAgentVectors(username, agentName, vectors);
                    }

                    this.logger?.debug(`[MemorySystem] 长期记忆已删除: ${id}`);
                    return true;
                }
            }
        } catch (error) {
            this.logger?.error(`[MemorySystem] 删除长期记忆失败: ${error}`);
        }

        return false;
    }

    /**
     * 将短期会话记忆归档为长期记忆（内部方法）
     */
    private async archiveMemory(
        username: string,
        agentName: string,
        title: string,
        content: string,
        tags?: string[]
    ): Promise<LongTermMemory> {
        const memory: LongTermMemory = {
            id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            title,
            content,
            agentName,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            tags: tags || [],
            importance: 5,
        };

        return await this.saveMemory(username, memory);
    }

    // ==================== 公开接口实现 ====================

    /**
     * 获取用户的所有的长期记忆，不读取 content 字段以减少数据量
     */
    public async getUserMemorys(username: string): Promise<LongTermMemory[]> {
        return this.queryMemories(username, { includeContent: false });
    }

    /**
     * 获取长期记忆详情（content 字段）
     */
    public async getMemoryDetail(memoryId: string): Promise<string> {
        if (!memoryId) {
            return '';
        }

        // 遍历所有用户的记忆目录查找该 memoryId
        const rootDir = this.config!.rootDir;
        const usersDir = path.join(rootDir, 'users');

        try {
            const userEntries = await fs.promises.readdir(usersDir, { withFileTypes: true });
            const userDirs = userEntries.filter(e => e.isDirectory()).map(e => e.name);

            for (const username of userDirs) {
                const memoryDir = this.getUserMemoryDir(username);
                try {
                    await fs.promises.access(memoryDir);
                } catch {
                    continue;
                }

                const agentEntries = await fs.promises.readdir(memoryDir, { withFileTypes: true });
                const agentDirs = agentEntries.filter(e => e.isDirectory()).map(e => e.name);

                for (const agentName of agentDirs) {
                    const memories = await this.readAgentIndex(username, agentName);
                    const found = memories.find(m => m.id === memoryId);
                    if (found) {
                        return await this.readMemoryContent(username, agentName, memoryId);
                    }
                }
            }
        } catch (error) {
            this.logger?.error(`[MemorySystem] 获取记忆详情失败: ${error}`);
        }

        return '';
    }

    /**
     * 根据用户当前的输入消息，回忆相关的内容
     */
    public async rememory(
        username: string,
        agent: IAgent,
        userMessage: string,
        context?: IAgentBuildMessageContext
    ): Promise<string | undefined> {
        if (!username || !agent?.name || !userMessage) {
            return undefined;
        }

        const extractCount = this.config?.chatSettings?.memoryExtractCount || 5;

        // 查询与当前消息相关的记忆
        const relatedMemories = await this.queryMemories(username, {
            agentName: agent.name,
            keyword: userMessage,
            limit: extractCount,
        });

        if (relatedMemories.length === 0) {
            return undefined;
        }

        // 组装原始记忆文本
        const lines: string[] = ['# 历史记忆（长期）'];

        for (const memory of relatedMemories) {
            lines.push(`\n## ${memory.title}\n${memory.content}`);
        }

        let memoryText = lines.join('\n');

        // 若开启记忆精炼且有上下文，使用 LLM 筛选最有用的信息
        const refineEnabled = this.config?.chatSettings?.memoryRefineEnabled ?? false;
        if (refineEnabled && context) {
            try {
                const refinePrompt = `你是记忆筛选助手，只保留对用户问题直接相关的重要信息，去除冗余内容。用简洁的语言输出，不要添加任何解释。`;
                const refineQuestion = `用户问题：${userMessage}\n\n检索到的记忆：\n${memoryText}\n\n请筛选并精炼对用户问题最有用的信息，直接输出结果：`;

                memoryText = await fakeAgentToAsk(refinePrompt, refineQuestion, context, 'memory-refiner', '记忆筛选器');
                this.logger?.debug(`[MemorySystem] 记忆精炼完成`);
            } catch (err) {
                this.logger?.warn(`[MemorySystem] 记忆精炼失败，使用原始记忆: ${err}`);
            }
        }

        // Token 控制检查
        const headerTokens = estimateTokens('# 历史记忆（长期）');
        const totalTokens = estimateTokens(memoryText);
        const targetTokens = 2000;

        if (totalTokens > targetTokens) {
            // 超过限制时截断
            let truncated = memoryText;
            while (estimateTokens(truncated) > targetTokens && truncated.length > 100) {
                truncated = truncated.slice(0, Math.floor(truncated.length * 0.9));
            }
            memoryText = truncated + '\n\n[记忆内容过长，已截断]';
        }

        this.logger?.debug(`[MemorySystem] rememory 提取 ${relatedMemories.length} 条相关记忆`);
        return memoryText;
    }
}
