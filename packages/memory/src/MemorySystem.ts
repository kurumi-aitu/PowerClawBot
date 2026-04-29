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
    IAgentBuildMessageContext,
    IAgentMemorySystem,
    ILogger,
    loggerId,
    LongTermMemory,
    IAgent,
    IPowerClawConfig,
    powerClawConfigId,
    fakeAgentToAsk,
    BaseMessage,
} from '@xyxandwxx/common';
import { cosineSimilarity } from './utils/vectorUtils.js';
import { estimateTokens } from './utils/tokenUtils.js';
import { ensureDir, readJsonFile, writeJsonFile, readTextFile, writeTextFile, deleteFile } from './utils/fileUtils.js';
import { ContextAutoCompact } from './ContextAutoCompact.js';

/**
 * 中短期记忆条目
 */
interface ShortTermMemory {
    id: string;
    title: string;
    createdAt: number;
    lastRecalledAt: number;
    recallCount: number;
    dateFolder: string;
}

export class MemorySystem implements IAgentMemorySystem {
    /**
     * 代理内存提示
     */
    public agentMemoryPrompt?: string;
    /**
     * 上下文自动压缩器
     */
    private _contextAutoCompact?: ContextAutoCompact;

    /**
     * 上下文自动压缩器
     */
    private get contextAutoCompact(): ContextAutoCompact | undefined {
        if (!this._contextAutoCompact) {
            this._contextAutoCompact = new ContextAutoCompact(this.config!, this.logger!);
        }
        return this._contextAutoCompact;
    }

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

    // ==================== 路径工具方法 ====================

    private getUserMemoryDir(username: string): string {
        return path.join(this.config!.rootDir, 'users', username, 'memory');
    }

    private getAgentMemoryDir(username: string, agentName: string): string {
        return path.join(this.getUserMemoryDir(username), agentName);
    }

    private getAgentIndexFile(username: string, agentName: string): string {
        return path.join(this.getAgentMemoryDir(username, agentName), 'index.json');
    }

    private getAgentVectorsFile(username: string, agentName: string): string {
        return path.join(this.getAgentMemoryDir(username, agentName), 'vectors.json');
    }

    private getShortTermDir(username: string, agentName: string): string {
        return path.join(this.getAgentMemoryDir(username, agentName), 'short-term');
    }

    private getShortTermDateDir(username: string, agentName: string, dateFolder: string): string {
        return path.join(this.getShortTermDir(username, agentName), dateFolder);
    }

    private getShortTermIndexFile(username: string, agentName: string): string {
        return path.join(this.getShortTermDir(username, agentName), 'index.json');
    }

    private formatDate(ts: number): string {
        const d = new Date(ts);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    // ==================== 文件读写方法 ====================

    private readAgentIndex(username: string, agentName: string): Promise<LongTermMemory[]> {
        return readJsonFile<LongTermMemory[]>(this.getAgentIndexFile(username, agentName), []);
    }

    private writeAgentIndex(username: string, agentName: string, memories: LongTermMemory[]): Promise<void> {
        return writeJsonFile(this.getAgentIndexFile(username, agentName), memories);
    }

    private readAgentVectors(username: string, agentName: string): Promise<Record<string, number[]>> {
        return readJsonFile<Record<string, number[]>>(this.getAgentVectorsFile(username, agentName), {});
    }

    private writeAgentVectors(
        username: string,
        agentName: string,
        vectors: Record<string, number[]>
    ): Promise<void> {
        return writeJsonFile(this.getAgentVectorsFile(username, agentName), vectors);
    }

    private readMemoryContent(username: string, agentName: string, id: string): Promise<string> {
        return readTextFile(path.join(this.getAgentMemoryDir(username, agentName), `${id}.md`));
    }

    private writeMemoryContent(username: string, agentName: string, id: string, content: string): Promise<void> {
        return writeTextFile(path.join(this.getAgentMemoryDir(username, agentName), `${id}.md`), content);
    }

    private deleteMemoryContent(username: string, agentName: string, id: string): Promise<void> {
        return deleteFile(path.join(this.getAgentMemoryDir(username, agentName), `${id}.md`));
    }

    // ----- 中短期记忆文件操作 -----

    private readShortTermIndex(username: string, agentName: string): Promise<ShortTermMemory[]> {
        return readJsonFile<ShortTermMemory[]>(this.getShortTermIndexFile(username, agentName), []);
    }

    private writeShortTermIndex(username: string, agentName: string, memories: ShortTermMemory[]): Promise<void> {
        return writeJsonFile(this.getShortTermIndexFile(username, agentName), memories);
    }

    private readShortTermContent(username: string, agentName: string, dateFolder: string, id: string): Promise<string> {
        return readTextFile(path.join(this.getShortTermDateDir(username, agentName, dateFolder), `${id}.md`));
    }

    private writeShortTermContent(username: string, agentName: string, dateFolder: string, id: string, content: string): Promise<void> {
        return writeTextFile(path.join(this.getShortTermDateDir(username, agentName, dateFolder), `${id}.md`), content);
    }

    private deleteShortTermContent(username: string, agentName: string, dateFolder: string, id: string): Promise<void> {
        return deleteFile(path.join(this.getShortTermDateDir(username, agentName, dateFolder), `${id}.md`));
    }

    // ==================== 工具方法 ====================

    private limitMemories(memories: LongTermMemory[], limit?: number): LongTermMemory[] {
        if (limit && limit > 0) {
            return memories.slice(0, limit);
        }
        return memories;
    }

    // ==================== 内部查询方法 ====================

    private async queryLongTermMemories(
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
                                const kw = opts.keyword!.toLowerCase();
                                const text = (memory.title + ' ' + memory.content).toLowerCase();
                                const score = text.includes(kw) ? 0.3 : 0;
                                scoredMemories.push({ memory, score });
                            }
                        }
                    }

                    scoredMemories.sort((a, b) => b.score - a.score);
                    const filtered = scoredMemories.filter(s => s.score > 0).map(s => s.memory);
                    return this.limitMemories(filtered, opts?.limit);
                } catch (err) {
                    this.logger?.warn(`[MemorySystem] 向量检索失败，回退到文本匹配: ${err}`);
                }
            }

            const keyword = opts.keyword.toLowerCase();
            const filtered = allMemories.filter(m => {
                const text = (m.title + ' ' + m.content).toLowerCase();
                return text.includes(keyword);
            });
            return this.limitMemories(filtered, opts?.limit);
        }

        allMemories.sort((a, b) => b.updatedAt - a.updatedAt);
        return this.limitMemories(allMemories, opts?.limit);
    }

    private async queryShortTermMemories(
        username: string,
        agentName: string,
        keyword?: string
    ): Promise<Array<ShortTermMemory & { content: string }>> {
        const index = await this.readShortTermIndex(username, agentName);
        const results: Array<ShortTermMemory & { content: string }> = [];

        for (const item of index) {
            const content = await this.readShortTermContent(username, agentName, item.dateFolder, item.id);
            if (keyword) {
                const text = (item.title + ' ' + content).toLowerCase();
                if (!text.includes(keyword.toLowerCase())) {
                    continue;
                }
            }
            results.push({ ...item, content });
        }

        return results.sort((a, b) => b.createdAt - a.createdAt);
    }

    private async saveLongTermMemory(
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

        await this.writeAgentIndex(username, agentName, memories);
        await this.writeMemoryContent(username, agentName, memory.id, memory.content);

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

    private async deleteLongTermMemory(username: string, id: string): Promise<boolean> {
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

    // ==================== 中短期记忆管理 ====================

    /**
     * 保存中短期记忆
     */
    private async saveShortTermMemory(
        username: string,
        agentName: string,
        messages: BaseMessage[]
    ): Promise<void> {
        if (!username || !agentName || messages.length === 0) {
            return;
        }

        const now = Date.now();
        const dateFolder = this.formatDate(now);
        const id = `stm_${now}_${Math.random().toString(36).slice(2, 8)}`;

        // 从第一条用户消息生成标题
        const firstUserMsg = messages.find(m => m.role === 'user');
        const title = firstUserMsg
            ? firstUserMsg.content.slice(0, 50).replace(/\n/g, ' ') + (firstUserMsg.content.length > 50 ? '...' : '')
            : `会话片段 ${new Date(now).toLocaleString()}`;

        // 组装内容
        const content = messages.map(m => `**${m.role}**: ${m.content}`).join('\n\n---\n\n');

        // 写入索引和内容
        const index = await this.readShortTermIndex(username, agentName);
        index.push({
            id,
            title,
            createdAt: now,
            lastRecalledAt: now,
            recallCount: 0,
            dateFolder,
        });
        await this.writeShortTermIndex(username, agentName, index);
        await this.writeShortTermContent(username, agentName, dateFolder, id, content);

        this.logger?.debug(`[MemorySystem] 中短期记忆已保存: ${title} (${messages.length} 条消息)`);
    }

    /**
     * 扫描中短期记忆，将重要度达标的归档到长期记忆
     */
    private async scanAndPromoteShortTermMemories(
        username: string,
        agentName: string
    ): Promise<void> {
        if (!username || !agentName) {
            return;
        }

        const threshold = this.config?.chatSettings?.memoryArchiveThreshold ?? 1.0;
        const index = await this.readShortTermIndex(username, agentName);
        const now = Date.now();
        const toPromote: ShortTermMemory[] = [];
        const toKeep: ShortTermMemory[] = [];

        for (const item of index) {
            const daysSinceCreated = Math.max(1, (now - item.createdAt) / (1000 * 60 * 60 * 24));
            const importance = item.recallCount / daysSinceCreated;

            if (importance >= threshold) {
                toPromote.push(item);
            } else {
                toKeep.push(item);
            }
        }

        for (const item of toPromote) {
            try {
                const content = await this.readShortTermContent(username, agentName, item.dateFolder, item.id);
                await this.saveLongTermMemory(username, {
                    id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                    title: item.title,
                    content,
                    agentName,
                    createdAt: item.createdAt,
                    updatedAt: now,
                    tags: ['auto-promoted', 'short-term'],
                    importance: Math.min(10, Math.round((item.recallCount / Math.max(1, (now - item.createdAt) / (1000 * 60 * 60 * 24))) * 10)),
                    recallCount: item.recallCount,
                    lastRecalledAt: item.lastRecalledAt,
                });

                // 删除中短期记忆
                await this.deleteShortTermContent(username, agentName, item.dateFolder, item.id);
                this.logger?.debug(`[MemorySystem] 中短期记忆已归档到长期记忆: ${item.title}`);
            } catch (err) {
                this.logger?.warn(`[MemorySystem] 归档中短期记忆失败: ${err}`);
            }
        }

        if (toPromote.length > 0) {
            await this.writeShortTermIndex(username, agentName, toKeep);
        }
    }

    // ==================== 公开接口实现 ====================

    /**
     * 获取用户的所有的长期记忆，不读取 content 字段以减少数据量
     */
    public async getUserMemorys(username: string): Promise<LongTermMemory[]> {
        return this.queryLongTermMemories(username, { includeContent: false });
    }

    /**
     * 获取长期记忆详情（content 字段）
     */
    public async getMemoryDetail(memoryId: string): Promise<string> {
        if (!memoryId) {
            return '';
        }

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
     * 解析最终记忆文本中被实际保留的记忆标记
     */
    private parseRecalledIds(memoryText: string): { long: Set<string>; short: Set<string> } {
        const long = new Set<string>();
        const short = new Set<string>();
        const regex = /\[MEM_(long|short)_(.+?)\]/g;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(memoryText)) !== null) {
            const type = match[1];
            const id = match[2];
            if (type === 'long') long.add(id);
            else short.add(id);
        }
        return { long, short };
    }

    /**
     * 遗忘低召回率的长期记忆
     */
    private async forgetLowRecallLongTermMemories(username: string, agentName: string): Promise<void> {
        const threshold = this.config?.chatSettings?.memoryForgetThreshold ?? 0.1;
        const minDays = 7;
        const memories = await this.readAgentIndex(username, agentName);
        const now = Date.now();
        const toKeep: LongTermMemory[] = [];
        let forgotten = 0;

        for (const mem of memories) {
            const recallCount = mem.recallCount ?? 0;
            const daysSinceCreated = Math.max(1, (now - mem.createdAt) / (1000 * 60 * 60 * 24));
            const importance = recallCount / daysSinceCreated;

            // 存在超过 minDays 且重要性低于阈值，或从未被召回且超过30天
            const shouldForget =
                (daysSinceCreated > minDays && importance < threshold) ||
                (recallCount === 0 && daysSinceCreated > 30);

            if (shouldForget) {
                await this.deleteMemoryContent(username, agentName, mem.id);
                // 同时删除向量
                const vectors = await this.readAgentVectors(username, agentName);
                if (vectors[mem.id]) {
                    delete vectors[mem.id];
                    await this.writeAgentVectors(username, agentName, vectors);
                }
                forgotten++;
            } else {
                toKeep.push(mem);
            }
        }

        if (forgotten > 0) {
            await this.writeAgentIndex(username, agentName, toKeep);
            this.logger?.debug(`[MemorySystem] 已遗忘 ${forgotten} 条低召回率长期记忆 (agent: ${agentName})`);
        }
    }

    /**
     * 根据用户当前的输入消息，回忆相关的内容
     */
    public async rememory(
        userMessage: string,
        context?: IAgentBuildMessageContext
    ): Promise<string | undefined> {
        const username = context?.workflowPromptContext?.username;
        const agent = context?.agent;

        if (!username || !agent?.name || !userMessage) {
            return undefined;
        }

        const extractCount = this.config?.chatSettings?.memoryExtractCount || 5;
        const agentName = agent.name;

        // 查询长期记忆
        const longTermMemories = await this.queryLongTermMemories(username, {
            agentName,
            keyword: userMessage,
            limit: extractCount,
        });

        // 查询中短期记忆
        const shortTermMemories = await this.queryShortTermMemories(username, agentName, userMessage);

        // 组装候选记忆，每条打上标记 [MEM_long_id] / [MEM_short_id]
        const candidateMemories: Array<{
            type: 'long' | 'short';
            id: string;
            title: string;
            content: string;
        }> = [
            ...longTermMemories.map(m => ({ type: 'long' as const, id: m.id, title: m.title, content: m.content })),
            ...shortTermMemories.slice(0, Math.max(0, extractCount - longTermMemories.length))
                .map(m => ({ type: 'short' as const, id: m.id, title: m.title, content: m.content })),
        ];

        if (candidateMemories.length === 0) {
            return undefined;
        }

        // 组装带标记的记忆文本
        const lines: string[] = ['# 历史记忆'];
        for (const mem of candidateMemories) {
            lines.push(`\n[MEM_${mem.type}_${mem.id}]\n## ${mem.title}\n${mem.content}`);
        }
        let memoryText = lines.join('\n');

        // 记忆精炼（LLM 筛选后保留标记）
        const refineEnabled = this.config?.chatSettings?.memoryRefineEnabled ?? false;
        if (refineEnabled && context) {
            try {
                const refinePrompt = `你是记忆筛选助手。只保留对用户问题直接相关的重要信息，去除冗余内容。\n\n**重要规则**：每条记忆开头有一个标记如 [MEM_long_xxx] 或 [MEM_short_xxx]，你只能保留对你筛选出的相关记忆的标记，不要修改或删除这些标记。直接输出筛选后的结果。`;
                const refineQuestion = `用户问题：${userMessage}\n\n检索到的记忆：\n${memoryText}\n\n请筛选并精炼对用户问题最有用的信息，保留相关记忆的 [MEM_X] 标记，直接输出结果：`;
                memoryText = await fakeAgentToAsk(refinePrompt, refineQuestion, context, 'memory-refiner', '记忆筛选器');
                this.logger?.debug(`[MemorySystem] 记忆精炼完成`);
            } catch (err) {
                this.logger?.warn(`[MemorySystem] 记忆精炼失败，使用原始记忆: ${err}`);
            }
        }

        // Token 控制
        const totalTokens = estimateTokens(memoryText);
        const targetTokens = 2000;
        if (totalTokens > targetTokens) {
            let truncated = memoryText;
            while (estimateTokens(truncated) > targetTokens && truncated.length > 100) {
                truncated = truncated.slice(0, Math.floor(truncated.length * 0.9));
            }
            memoryText = truncated + '\n\n[记忆内容过长，已截断]';
        }

        // === 最终筛选完成后，更新实际被召回的记忆的召回率 ===
        const recalled = this.parseRecalledIds(memoryText);
        const now = Date.now();

        // 更新长期记忆召回率
        if (recalled.long.size > 0) {
            const longIndex = await this.readAgentIndex(username, agentName);
            let updated = false;
            for (const mem of longIndex) {
                if (recalled.long.has(mem.id)) {
                    mem.recallCount = (mem.recallCount ?? 0) + 1;
                    mem.lastRecalledAt = now;
                    updated = true;
                }
            }
            if (updated) {
                await this.writeAgentIndex(username, agentName, longIndex);
            }
        }

        // 更新中短期记忆召回率
        if (recalled.short.size > 0) {
            const shortIndex = await this.readShortTermIndex(username, agentName);
            let updated = false;
            for (const item of shortIndex) {
                if (recalled.short.has(item.id)) {
                    item.recallCount++;
                    item.lastRecalledAt = now;
                    updated = true;
                }
            }
            if (updated) {
                await this.writeShortTermIndex(username, agentName, shortIndex);
            }
        }

        // 检查并遗忘低召回率的长期记忆
        await this.forgetLowRecallLongTermMemories(username, agentName);

        this.logger?.debug(`[MemorySystem] rememory 最终召回 ${recalled.long.size + recalled.short.size} 条记忆 (长期:${recalled.long.size} 短期:${recalled.short.size})`);
        return memoryText;
    }

    /**
     * 归档上下文为记忆
     * 入口方法：检查上下文压缩，保存中短期记忆，并扫描归档达标记忆到长期记忆
     */
    public async archiveMemory(agentContext: IAgentBuildMessageContext): Promise<void> {
        if (!this.contextAutoCompact) {
            return;
        }

        const username = agentContext.workflowPromptContext?.username || '';
        const agentName = agentContext.agent?.name || '';

        if (!username || !agentName) {
            this.logger?.warn('[MemorySystem] 无法归档：缺少用户名或智能体名称');
            return;
        }

        try {
            // 1. 尝试压缩上下文，同时获取被压缩的原始消息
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

                // 2. 将被压缩的原始消息存入中短期记忆
                if (result.compactedMessages && result.compactedMessages.length > 0) {
                    await this.saveShortTermMemory(username, agentName, result.compactedMessages);
                }
            } else {
                this.logger?.debug(`[MemorySystem] 上下文未压缩，原因: ${result.reason}`);
            }

            // 3. 扫描中短期记忆，将重要度达标的归档到长期记忆
            await this.scanAndPromoteShortTermMemories(username, agentName);
        } catch (error) {
            this.logger?.error(`[MemorySystem] 归档上下文失败: ${error}`);
        }
    }
}
