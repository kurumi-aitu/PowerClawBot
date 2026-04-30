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
} from '@xyxandwxx/common';
import { cosineSimilarity } from './utils/vectorUtils.js';
import { estimateTokens } from './utils/tokenUtils.js';
import { ensureDir, readJsonFile, writeJsonFile, readTextFile, writeTextFile, deleteFile } from './utils/fileUtils.js';
import { ContextAutoCompact } from './ContextAutoCompact.js';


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


    rememory(userMessage: string, context?: IAgentBuildMessageContext): Promise<string | undefined> {

    }
    archiveMemory(context: IAgentBuildMessageContext): Promise<void> {

    }
    saveUserPreference(username: string, preference: string): Promise<void> {

    }
    getUserPreference(username: string): Promise<string | undefined> {

    }
    

}
