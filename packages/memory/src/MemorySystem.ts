import path from 'path';
import fs from 'fs';
import {
    ChannelMessageType,
    IMessageOrientedMiddleware,
    messageMiddlewareId,
    ITextEmbedding,
    textEmbeddingId,
    sleep,
} from '@xyxandwxx/common';
import { autoWired } from '@xyxandwxx/autofac';
import {
    IAgentBuildMessageContext,
    IAgentMemorySystem,
    ILogger,
    loggerId,
    IAgent,
    IPowerClawConfig,
    powerClawConfigId,
    fakeAgentToAsk,
    BaseMessage,
    UserPreference,
} from '@xyxandwxx/common';
import { cosineSimilarity } from './utils/vectorUtils.js';
import { estimateTokens } from './utils/tokenUtils.js';
import { ensureDir, readJsonFile, writeJsonFile, readTextFile, writeTextFile, deleteFile } from './utils/fileUtils.js';
import { ContextAutoCompact } from './ContextAutoCompact.js';


/**
 * 事实记忆索引项
 */
interface FactIndexItem {
    name: string;
    description: string;
    vector: number[];
    fileName: string;
}

/**
 * 事实记忆索引
 */
interface FactIndex {
    facts: FactIndexItem[];
}

/**
 * 用户偏好项
 */
interface UserPreferenceItem {
    contents: string[];
    reason: string;
}

/**
 * 用户偏好存储结构
 */
interface UserPreferenceStorage {
    preferences: {
        like: UserPreferenceItem[];
        dislike: UserPreferenceItem[];
    };
}

/**
 * 记忆系统
 */
export class MemorySystem implements IAgentMemorySystem {

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config? : IPowerClawConfig;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger? : ILogger;

    /**
     * 文本嵌入服务
     */
    @autoWired(textEmbeddingId)
    private textEmbedding? : ITextEmbedding;

    /**
     * 上下文自动压缩器
     */
    private _contextAutoCompact?: ContextAutoCompact;
    /**
     * 上下文压缩
     */
    private get contextAutoCompact(): ContextAutoCompact{
        if (!this._contextAutoCompact) {
            this._contextAutoCompact = new ContextAutoCompact(
                this.config!, this.logger!
            );
        }
        return this._contextAutoCompact;
    }

    /**
     * 获取用户记忆根目录
     */
    private getMemoryRootDir(username: string): string {
        return path.join(this.config!.rootDir, 'users', username, 'memory');
    }

    /**
     * 获取用户偏好文件路径
     */
    private getPreferenceFilePath(username: string): string {
        return path.join(this.getMemoryRootDir(username), 'preference', 'user_preference.json');
    }

    /**
     * 获取事实记忆目录
     */
    private getFactDir(username: string): string {
        return path.join(this.getMemoryRootDir(username), 'fact');
    }

    /**
     * 获取事实索引文件路径
     */
    private getFactIndexPath(username: string): string {
        return path.join(this.getFactDir(username), 'index.json');
    }

    /**
     * 获取事实文件路径
     */
    private getFactFilePath(username: string, fileName: string): string {
        return path.join(this.getFactDir(username), fileName);
    }

    /**
     * 读取事实索引
     */
    private async readFactIndex(username: string): Promise<FactIndex> {
        const indexPath = this.getFactIndexPath(username);
        try {
            const index = await readJsonFile<FactIndex>(indexPath);
            return index || { facts: [] };
        } catch (error) {
            return { facts: [] };
        }
    }

    /**
     * 写入事实索引
     */
    private async writeFactIndex(username: string, index: FactIndex): Promise<void> {
        const indexPath = this.getFactIndexPath(username);
        await ensureDir(path.dirname(indexPath));
        await writeJsonFile(indexPath, index);
    }

    /**
     * 生成新的事实文件名
     */
    private async generateFactFileName(username: string): Promise<string> {
        const index = await this.readFactIndex(username);
        const maxNum = index.facts.reduce((max, fact) => {
            const match = fact.fileName.match(/fact_(\d+)\.md/);
            if (match) {
                const num = parseInt(match[1], 10);
                return num > max ? num : max;
            }
            return max;
        }, 0);
        return `fact_${maxNum + 1}.md`;
    }

    /**
     * 保存事实记忆
     */
    private async saveFact(username: string, name: string, description: string, content: string): Promise<void> {
        const fileName = await this.generateFactFileName(username);
        const filePath = this.getFactFilePath(username, fileName);

        // 生成向量
        const vector = await this.textEmbedding!.embed(description);

        // 保存事实内容
        await ensureDir(path.dirname(filePath));
        await writeTextFile(filePath, content);

        // 更新索引
        const index = await this.readFactIndex(username);
        index.facts.push({
            name,
            description,
            vector,
            fileName
        });
        await this.writeFactIndex(username, index);

        this.logger?.info(`保存事实记忆: ${name} -> ${fileName}`);
    }

    /**
     * 根据向量相似度搜索事实记忆
     */
    private async searchFacts(username: string, queryVector: number[], topK: number = 5, threshold: number = 0): Promise<FactIndexItem[]> {
        const index = await this.readFactIndex(username);

        // 计算相似度并排序
        const results = index.facts.map(fact => ({
            ...fact,
            similarity: cosineSimilarity(queryVector, fact.vector)
        }));

        results.sort((a, b) => b.similarity - a.similarity);

        // 如果设置了阈值，过滤掉相似度低于阈值的结果
        const filtered = threshold > 0
            ? results.filter(r => r.similarity >= threshold)
            : results;

        return filtered.slice(0, topK);
    }

    /**
     * 检查是否存在相似的事实记忆
     * @param username 用户名
     * @param description 描述
     * @param similarityThreshold 相似度阈值（默认 0.9）
     * @returns 如果存在相似记忆返回该记忆，否则返回 undefined
     */
    private async findSimilarFact(username: string, description: string, similarityThreshold: number = 0.9): Promise<FactIndexItem | undefined> {
        const vector = await this.textEmbedding!.embed(description);
        const similar = await this.searchFacts(username, vector, 1, similarityThreshold);
        return similar.length > 0 ? similar[0] : undefined;
    }

    /**
     * 使用 LLM 整合事实记忆
     */
    private async compactFactMemories(username: string, context: IAgentBuildMessageContext): Promise<void> {
        this.logger?.info(`事实记忆数量超过限制，开始整合: ${username}`);

        const index = await this.readFactIndex(username);
        const totalCount = index.facts.length;

        // 读取所有事实内容
        const factsWithContent: Array<{
            name: string;
            description: string;
            content: string;
            fileName: string;
        }> = [];

        for (const fact of index.facts) {
            try {
                const content = await readTextFile(this.getFactFilePath(username, fact.fileName));
                factsWithContent.push({
                    name: fact.name,
                    description: fact.description,
                    content,
                    fileName: fact.fileName
                });
            } catch (error) {
                this.logger?.warn(`读取事实记忆失败: ${fact.fileName}`, error);
            }
        }

        const systemPrompt = `你是一个专业的记忆整合助手。你的任务是将用户的多个相似或相关的事实记忆合并，减少冗余，同时保留所有重要信息。
请遵循以下原则：
1. 合并语义相似或相关的事实记忆
2. 保留所有关键信息，不丢失重要内容
3. 确保合并后的描述清晰准确（不超过50个字）
4. 目标是将事实数量减少到 800 条以内`;

        const compactPrompt = `请整合以下事实记忆，将相似或相关的项合并，减少冗余：

当前事实记忆数据（共 ${totalCount} 条）：
${JSON.stringify(factsWithContent.map(f => ({
    name: f.name,
    description: f.description,
    content: f.content
})), null, 2)}

请返回整合后的事实记忆数据。目标是将数量减少到 800 条以内，同时保留所有重要信息。

返回格式：
\`\`\`json
{
  "facts": [
    {
      "name": "事实名称",
      "description": "事实简短说明（不超过50个字）",
      "content": "事实详细内容"
    }
  ]
}
\`\`\``;

        try {
            const responseText = await fakeAgentToAsk(
                systemPrompt,
                compactPrompt,
                context,
                'FactMemoryCompactor',
                '事实记忆整合助手'
            );

            // 解析 JSON 响应
            const jsonMatch = responseText.match(/```json\s*(\{[\s\S]*?\})\s*```/);
            if (!jsonMatch) {
                this.logger?.warn('无法解析事实记忆整合结果');
                return;
            }

            const compacted = JSON.parse(jsonMatch[1]);
            if (!compacted.facts || !Array.isArray(compacted.facts)) {
                this.logger?.warn('事实记忆整合结果格式错误');
                return;
            }

            // 删除旧的事实文件
            for (const fact of index.facts) {
                try {
                    await deleteFile(this.getFactFilePath(username, fact.fileName));
                } catch (error) {
                    this.logger?.warn(`删除旧事实文件失败: ${fact.fileName}`, error);
                }
            }

            // 重建索引
            const newIndex: FactIndex = { facts: [] };
            let fileCounter = 1;

            // 保存整合后的事实
            for (const fact of compacted.facts) {
                if (fact.name && fact.description && fact.content) {
                    const fileName = `fact_${fileCounter}.md`;
                    const filePath = this.getFactFilePath(username, fileName);
                    const vector = await this.textEmbedding!.embed(fact.description);

                    await ensureDir(path.dirname(filePath));
                    await writeTextFile(filePath, fact.content);

                    newIndex.facts.push({
                        name: fact.name,
                        description: fact.description,
                        vector,
                        fileName
                    });

                    fileCounter++;
                }
            }

            await this.writeFactIndex(username, newIndex);

            this.logger?.info(`事实记忆整合完成: ${totalCount} → ${newIndex.facts.length} 条`);
        } catch (error) {
            this.logger?.error('事实记忆整合失败', error);
        }
    }

    /**
     * 使用 LLM 提炼记忆内容
     * @param userMessage 用户输入
     * @param memories 原始记忆内容
     * @param context 上下文
     * @returns 提炼后的记忆
     */
    private async refineMemories(userMessage: string, memories: string, context: IAgentBuildMessageContext): Promise<string> {
        const systemPrompt = `你是一个专业的记忆提炼助手。你的任务是分析用户的查询和记忆内容，提取与查询真正相关的信息。
请遵循以下原则：
1. 仔细分析用户查询的意图和关键词
2. 评估每条记忆与查询的相关性
3. 只保留与查询直接相关的记忆
4. 如果没有相关记忆，返回 "NONE"
5. 保持记忆的原始结构和格式`;

        const refinePrompt = `用户查询：
${userMessage}

相关记忆：
${memories}

请分析上述记忆，只保留与用户查询真正相关的部分。如果没有相关内容，返回 "NONE"。

要求：
1. 保持 Markdown 格式
2. 保留标题结构（## 和 ###）
3. 删除不相关的内容
4. 如果某个大类别下没有相关内容，删除整个大类别`;

        try {
            const responseText = await fakeAgentToAsk(
                systemPrompt,
                refinePrompt,
                context,
                'MemoryRefiner',
                '记忆提炼助手'
            );

            const trimmedResponse = responseText.trim();

            if (trimmedResponse === 'NONE' || trimmedResponse === '') {
                this.logger?.debug('LLM 提炼后没有相关记忆');
                return '';
            }

            this.logger?.debug(`记忆提炼完成，原始长度: ${memories.length}, 提炼后长度: ${trimmedResponse.length}`);
            return trimmedResponse;
        } catch (error) {
            this.logger?.error('记忆提炼失败，返回原始记忆', error);
            return memories;
        }
    }

    async rememory(userMessage: string, context?: IAgentBuildMessageContext): Promise<string | undefined> {
        if (!context?.workflowPromptContext?.username) {
            this.logger?.warn('无法获取用户名，跳过记忆检索');
            return undefined;
        }

        const username = context.workflowPromptContext.username;
        const memories: string[] = [];

        // 1. 读取用户偏好记忆
        const preference = await this.getUserPreference(username);
        if (preference) {
            memories.push('## 用户偏好\n' + preference);
        }

        // 2. 根据用户输入搜索相关的事实记忆
        try {
            const queryVector = await this.textEmbedding!.embed(userMessage);
            const relatedFacts = await this.searchFacts(username, queryVector, 5);

            if (relatedFacts.length > 0) {
                const factContents: string[] = [];
                for (const fact of relatedFacts) {
                    try {
                        const content = await readTextFile(this.getFactFilePath(username, fact.fileName));
                        factContents.push(`### ${fact.name}\n${content}`);
                    } catch (error) {
                        this.logger?.warn(`读取事实记忆失败: ${fact.fileName}`, error);
                    }
                }

                if (factContents.length > 0) {
                    memories.push('## 相关事实记忆\n' + factContents.join('\n\n'));
                }
            }
        } catch (error) {
            this.logger?.error('搜索事实记忆失败', error);
        }

        if (memories.length === 0) {
            return undefined;
        }

        const rawMemories = memories.join('\n\n');

        // 3. 使用 LLM 提炼记忆
        const refinedMemories = await this.refineMemories(userMessage, rawMemories, context);

        if (!refinedMemories || refinedMemories === '') {
            return undefined;
        }

        return refinedMemories;
    }

    async archiveMemory(context: IAgentBuildMessageContext): Promise<void> {
        if (!context?.workflowPromptContext?.username) {
            this.logger?.warn('无法获取用户名，跳过记忆归档');
            return;
        }

        const username = context.workflowPromptContext.username;

        try {
            // 尝试触发上下文压缩
            const compactResult = await this.contextAutoCompact.autoCompact(context);

            // 只有在触发了压缩时才进行事实提取和归档
            if (!compactResult.compacted || !compactResult.summary) {
                this.logger?.debug(`未触发上下文压缩，跳过记忆归档。原因: ${compactResult.reason}`);
                return;
            }

            this.logger?.info(`上下文已压缩: ${compactResult.beforeTokens} tokens → ${compactResult.afterTokens} tokens`);

            // 从压缩的摘要中提取事实
            const contentToAnalyze = `[压缩的历史对话]\n${compactResult.summary}`;

            // 使用 LLM 提取事实信息
            const systemPrompt = `你是一个专业的事实提取助手。你的任务是从对话中提取长期有价值的事实信息。
请遵循以下原则：
1. 只提取客观的、长期有价值的事实
2. 忽略临时性的、短期的信息
3. 确保描述简洁明了（不超过50个字）`;

            const extractPrompt = `请从以下压缩后的对话摘要中提取长期有价值的事实信息。如果没有需要记录的事实，返回 "NONE"。

压缩后的对话摘要：
${contentToAnalyze}

请以 JSON 格式返回提取的事实，格式如下：
\`\`\`json
{
  "facts": [
    {
      "name": "事实名称",
      "description": "事实简短说明（不超过50个字）",
      "content": "事实详细内容"
    }
  ]
}
\`\`\`

如果没有需要记录的事实，只返回：NONE`;

            const responseText = await fakeAgentToAsk(
                systemPrompt,
                extractPrompt,
                context,
                'FactExtractor',
                '事实提取助手'
            );

            const trimmedResponse = responseText.trim();

            if (trimmedResponse === 'NONE') {
                this.logger?.info('没有需要归档的事实记忆');
                return;
            }

            // 解析 JSON 响应
            const jsonMatch = trimmedResponse.match(/```json\s*(\{[\s\S]*?\})\s*```/);
            if (!jsonMatch) {
                this.logger?.warn('无法解析事实提取结果');
                return;
            }

            const extracted = JSON.parse(jsonMatch[1]);
            if (!extracted.facts || !Array.isArray(extracted.facts)) {
                this.logger?.warn('事实提取结果格式错误');
                return;
            }

            // 保存提取的事实
            for (const fact of extracted.facts) {
                if (fact.name && fact.description && fact.content) {
                    await this.saveFact(username, fact.name, fact.description, fact.content);
                }
            }

            this.logger?.info(`成功归档 ${extracted.facts.length} 条事实记忆 (来源: 压缩后的对话摘要)`);
        } catch (error) {
            this.logger?.error('归档记忆失败', error);
        }
    }

    /**
     * 读取用户偏好存储
     */
    private async readUserPreferenceStorage(username: string): Promise<UserPreferenceStorage> {
        const filePath = this.getPreferenceFilePath(username);
        try {
            const storage = await readJsonFile<UserPreferenceStorage>(filePath);
            return storage || { preferences: { like: [], dislike: [] } };
        } catch (error) {
            return { preferences: { like: [], dislike: [] } };
        }
    }

    /**
     * 写入用户偏好存储
     */
    private async writeUserPreferenceStorage(username: string, storage: UserPreferenceStorage): Promise<void> {
        const filePath = this.getPreferenceFilePath(username);
        await ensureDir(path.dirname(filePath));
        await writeJsonFile(filePath, storage);
    }

    /**
     * 计算偏好总数
     */
    private countPreferences(storage: UserPreferenceStorage): number {
        return storage.preferences.like.length + storage.preferences.dislike.length;
    }

    /**
     * 使用 LLM 整合用户偏好
     */
    private async compactUserPreferences(username: string, storage: UserPreferenceStorage, context: IAgentBuildMessageContext): Promise<UserPreferenceStorage> {
        this.logger?.info(`用户偏好数量超过限制，开始整合: ${username}`);

        const systemPrompt = `你是一个专业的偏好整合助手。你的任务是将用户的多个相似偏好项合并，减少冗余，同时保留所有重要信息。
请遵循以下原则：
1. 合并语义相似或相关的偏好项
2. 保留所有关键信息，不丢失重要内容
3. 确保合并后的理由清晰准确
4. 目标是将偏好数量减少到 150 条以内`;

        const compactPrompt = `请整合以下用户偏好，将相似或相关的项合并，减少冗余：

当前偏好数据：
${JSON.stringify(storage, null, 2)}

请返回整合后的偏好数据，格式与输入相同。目标是将总数量减少到 150 条以内，同时保留所有重要信息。

返回格式：
\`\`\`json
{
  "preferences": {
    "like": [...],
    "dislike": [...]
  }
}
\`\`\``;

        try {
            const responseText = await fakeAgentToAsk(
                systemPrompt,
                compactPrompt,
                context,
                'PreferenceCompactor',
                '偏好整合助手'
            );

            // 解析 JSON 响应
            const jsonMatch = responseText.match(/```json\s*(\{[\s\S]*?\})\s*```/);
            if (!jsonMatch) {
                this.logger?.warn('无法解析偏好整合结果，保持原样');
                return storage;
            }

            const compacted = JSON.parse(jsonMatch[1]) as UserPreferenceStorage;
            const compactedCount = this.countPreferences(compacted);

            this.logger?.info(`偏好整合完成: ${this.countPreferences(storage)} → ${compactedCount} 条`);

            return compacted;
        } catch (error) {
            this.logger?.error('偏好整合失败', error);
            return storage;
        }
    }

    async saveUserPreference(username: string, preference: UserPreference, context?: IAgentBuildMessageContext): Promise<void> {
        // 读取现有偏好
        const storage = await this.readUserPreferenceStorage(username);

        // 添加新偏好
        const newItem: UserPreferenceItem = {
            contents: preference.contents,
            reason: preference.reason
        };

        if (preference.islike) {
            storage.preferences.like.push(newItem);
        } else {
            storage.preferences.dislike.push(newItem);
        }

        // 检查是否需要整合
        let finalStorage = storage;
        const totalCount = this.countPreferences(storage);

        if (totalCount > 200 && context) {
            finalStorage = await this.compactUserPreferences(username, storage, context);

            // 如果整合后仍然超过 200，记录警告
            const finalCount = this.countPreferences(finalStorage);
            if (finalCount > 200) {
                this.logger?.warn(`偏好整合后仍超过限制: ${finalCount} 条`);
            }
        } else if (totalCount > 200) {
            this.logger?.warn(`偏好数量超过限制但未提供 context，无法整合: ${totalCount} 条`);
        }

        // 保存偏好
        await this.writeUserPreferenceStorage(username, finalStorage);
        this.logger?.info(`保存用户偏好: ${username}, 当前数量: ${this.countPreferences(finalStorage)}`);
    }

    async getUserPreference(username: string): Promise<string | undefined> {
        const storage = await this.readUserPreferenceStorage(username);

        // 如果没有任何偏好，返回 undefined
        if (storage.preferences.like.length === 0 && storage.preferences.dislike.length === 0) {
            this.logger?.debug(`用户偏好为空: ${username}`);
            return undefined;
        }

        // 格式化为 Markdown 文本
        const lines: string[] = [];

        if (storage.preferences.like.length > 0) {
            lines.push('### 喜欢的内容');
            storage.preferences.like.forEach((item, index) => {
                lines.push(`${index + 1}. ${item.contents.join('、')}`);
                lines.push(`   理由: ${item.reason}`);
            });
        }

        if (storage.preferences.dislike.length > 0) {
            if (lines.length > 0) lines.push('');
            lines.push('### 不喜欢的内容');
            storage.preferences.dislike.forEach((item, index) => {
                lines.push(`${index + 1}. ${item.contents.join('、')}`);
                lines.push(`   理由: ${item.reason}`);
            });
        }

        this.logger?.info(`读取用户偏好: ${username}, 喜欢: ${storage.preferences.like.length}, 不喜欢: ${storage.preferences.dislike.length}`);
        return lines.join('\n');
    }

    async saveFactMemory(name: string, describe: string, fact: string, context?: IAgentBuildMessageContext): Promise<void> {
        // 从 context 获取用户名
        if (!context?.workflowPromptContext?.username) {
            this.logger?.warn('无法获取用户名，跳过事实记忆保存');
            return;
        }

        const username = context.workflowPromptContext.username;

        try {
            // 检查是否存在相似的记忆（去重）
            const similarFact = await this.findSimilarFact(username, describe, 0.9);
            if (similarFact) {
                this.logger?.info(`发现相似的事实记忆，跳过保存: ${name} (相似于: ${similarFact.name})`);
                return;
            }

            // 保存新的事实记忆
            await this.saveFact(username, name, describe, fact);

            // 检查事实记忆总数
            const index = await this.readFactIndex(username);
            const totalCount = index.facts.length;

            this.logger?.info(`保存事实记忆成功: ${name}, 当前总数: ${totalCount}`);

            // 如果超过 1000 条，触发整合
            if (totalCount > 1000 && context) {
                this.logger?.info(`事实记忆数量超过 1000 条，触发整合: ${totalCount}`);
                await this.compactFactMemories(username, context);
            } else if (totalCount > 1000) {
                this.logger?.warn(`事实记忆数量超过 1000 条但未提供 context，无法整合: ${totalCount}`);
            }
        } catch (error) {
            this.logger?.error('保存事实记忆失败', error);
            throw error;
        }
    }


}
