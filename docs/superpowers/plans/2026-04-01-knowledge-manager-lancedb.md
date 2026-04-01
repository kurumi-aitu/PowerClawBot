# KnowledgeManager LanceDB 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 KnowledgeManager 从 ChromaDB 迁移到 LanceDB，实现基于向量数据库的知识库管理系统

**Architecture:** 采用双表架构（knowledge_bases 和 knowledge_slices），使用纯 TypeScript 实现文本分割器和智能差异更新逻辑，通过依赖注入使用 ITextEmbedding 进行向量化

**Tech Stack:** LanceDB (vectordb), TypeScript, Node.js crypto, @xyxandwxx/autofac

---

## 文件结构总览

**创建的文件：**
- `packages/rag/src/utils/RecursiveTextSplitter.ts` - 递归文本分割器
- `packages/rag/src/utils/hash.ts` - SHA256 哈希计算工具
- `packages/rag/src/errors/KnowledgeErrors.ts` - 自定义错误类型

**修改的文件：**
- `packages/common/src/config/KnowledgeRagConfig.ts` - 配置接口更新
- `packages/rag/src/KnowledgeManager.ts` - 核心实现类重写
- `packages/rag/package.json` - 依赖更新

---

## Task 1: 更新依赖配置

**Files:**
- Modify: `packages/rag/package.json`

- [ ] **步骤 1: 更新 package.json 依赖**

移除不需要的依赖，添加 LanceDB 支持：

```json
{
  "name": "@xyxandwxx/rag",
  "version": "1.0.0",
  "description": "Node.js implementation of RAG knowledge base system",
  "main": "dist/index.js",
  "scripts": {
    "build": "tsc --project tsconfig_build.json && tsc-alias --project tsconfig_build.json",
    "dev": "ts-node src/index.ts"
  },
  "keywords": [
    "rag",
    "knowledge-base",
    "nodejs",
    "typescript",
    "lancedb"
  ],
  "author": "xyxandwxx",
  "license": "ISC",
  "packageManager": "pnpm@10.31.0",
  "dependencies": {
    "openai": "^4.68.0",
    "uuid": "^9.0.0",
    "vectordb": "^0.4.0"
  },
  "devDependencies": {
    "tsc-alias": "^1.8.15",
    "@types/uuid": "^9.0.0",
    "@xyxandwxx/common": "file:../common",
    "ts-node": "^10.9.2",
    "typescript": "^5.9.3"
  }
}
```

- [ ] **步骤 2: 安装依赖**

运行：`cd packages/rag && pnpm install`

预期：vectordb 依赖成功安装

- [ ] **步骤 3: 提交依赖更新**

```bash
git add packages/rag/package.json packages/rag/pnpm-lock.yaml
git commit -m "chore(rag): 添加 LanceDB 依赖，移除 ChromaDB"
```

---

## Task 2: 更新配置接口

**Files:**
- Modify: `packages/common/src/config/KnowledgeRagConfig.ts`

- [ ] **步骤 1: 更新 KnowledgeRagConfig 接口**

```typescript

/**
 * 知识检索配置
 */
export interface KnowledgeRagConfig {
    /**
     * 向量数据库存储路径（原 chromaUrl）
     */
    dbPath: string;

    /**
     * 嵌入模式
     */
    embeddingMode : 'openai' | 'local' | 'modelscope' | 'huggingface';

    /**
     * 模型名称
     */
    modelName : string;

    /**
     * OpenAI API Key
     */
    openaiApiKey: string;

    /**
     * 检索时返回的最大结果数
     * @default 5
     */
    topK: number;

    /**
     * 置信度阈值 (0-1)
     * @default 0.7
     */
    confidenceThreshold: number;

    /**
     * 文档切割的块大小（字符数）
     * @default 1000
     */
    chunkSize: number;

    /**
     * 切块之间的重叠字符数
     * @default 200
     */
    chunkOverlap: number;

    /**
     * 外部 Stdio 程序配置
     */
    stdioConfig? : {
        /**
         * 运行方式
         */
        runAs : 'python' | 'node';
        /**
         * 运行参数
         */
        args : string[];
        /**
         * 可执行文件或者脚本入口文件路径
         */
        executePath : string;
        /**
         * 追加的环境变量路径 如 pyhthon.exe npm npx 等
         */
        PATH? : string;
    }
}
```

- [ ] **步骤 2: 重新构建 common 包**

运行：`cd packages/common && pnpm run build`

预期：构建成功，无类型错误

- [ ] **步骤 3: 提交配置更新**

```bash
git add packages/common/src/config/KnowledgeRagConfig.ts
git commit -m "feat(config): 更新 KnowledgeRagConfig 支持 LanceDB 和文本切割配置"
```

---

## Task 3: 实现哈希工具函数

**Files:**
- Create: `packages/rag/src/utils/hash.ts`

- [ ] **步骤 1: 创建 hash.ts 文件**

```typescript
import crypto from 'crypto';

/**
 * 计算字符串的 SHA256 哈希值
 * @param content 要计算哈希的内容
 * @returns 十六进制格式的哈希字符串
 */
export function computeHash(content: string): string {
    return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}
```

- [ ] **步骤 2: 验证工具函数**

创建临时测试文件：`packages/rag/test-hash.ts`

```typescript
import { computeHash } from './src/utils/hash';

const hash1 = computeHash('test content');
const hash2 = computeHash('test content');
const hash3 = computeHash('different content');

console.log('Same content produces same hash:', hash1 === hash2);
console.log('Different content produces different hash:', hash1 !== hash3);
console.log('Hash length is 64 chars:', hash1.length === 64);
```

运行：`cd packages/rag && npx ts-node test-hash.ts`

预期输出：
```
Same content produces same hash: true
Different content produces different hash: true
Hash length is 64 chars: true
```

- [ ] **步骤 3: 删除测试文件并提交**

```bash
rm packages/rag/test-hash.ts
git add packages/rag/src/utils/hash.ts
git commit -m "feat(rag): 添加 SHA256 哈希计算工具函数"
```

---

## Task 4: 实现自定义错误类型

**Files:**
- Create: `packages/rag/src/errors/KnowledgeErrors.ts`

- [ ] **步骤 1: 创建 KnowledgeErrors.ts 文件**

```typescript
/**
 * 知识库操作基础错误类
 */
export class KnowledgeError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'KnowledgeError';
        Object.setPrototypeOf(this, KnowledgeError.prototype);
    }
}

/**
 * 知识库不存在错误
 */
export class KnowledgeNotFoundError extends KnowledgeError {
    constructor(knowledgeId: string) {
        super(`Knowledge not found: ${knowledgeId}`);
        this.name = 'KnowledgeNotFoundError';
        Object.setPrototypeOf(this, KnowledgeNotFoundError.prototype);
    }
}

/**
 * 知识库数据无效错误
 */
export class InvalidKnowledgeError extends KnowledgeError {
    constructor(message: string) {
        super(`Invalid knowledge: ${message}`);
        this.name = 'InvalidKnowledgeError';
        Object.setPrototypeOf(this, InvalidKnowledgeError.prototype);
    }
}

/**
 * 向量化服务错误
 */
export class EmbeddingError extends KnowledgeError {
    constructor(message: string) {
        super(`Embedding error: ${message}`);
        this.name = 'EmbeddingError';
        Object.setPrototypeOf(this, EmbeddingError.prototype);
    }
}

/**
 * 数据库操作错误
 */
export class DatabaseError extends KnowledgeError {
    constructor(message: string) {
        super(`Database error: ${message}`);
        this.name = 'DatabaseError';
        Object.setPrototypeOf(this, DatabaseError.prototype);
    }
}
```

- [ ] **步骤 2: 验证错误类型**

创建临时测试文件：`packages/rag/test-errors.ts`

```typescript
import {
    KnowledgeError,
    KnowledgeNotFoundError,
    InvalidKnowledgeError,
    EmbeddingError,
    DatabaseError
} from './src/errors/KnowledgeErrors';

try {
    throw new KnowledgeNotFoundError('test-id');
} catch (e) {
    console.log('Error caught:', e instanceof KnowledgeError);
    console.log('Error name:', (e as Error).name);
    console.log('Error message:', (e as Error).message);
}
```

运行：`cd packages/rag && npx ts-node test-errors.ts`

预期输出：
```
Error caught: true
Error name: KnowledgeNotFoundError
Error message: Knowledge not found: test-id
```

- [ ] **步骤 3: 删除测试文件并提交**

```bash
rm packages/rag/test-errors.ts
git add packages/rag/src/errors/KnowledgeErrors.ts
git commit -m "feat(rag): 添加自定义知识库错误类型"
```

---

## Task 5: 实现递归文本分割器（第 1 部分：基础结构）

**Files:**
- Create: `packages/rag/src/utils/RecursiveTextSplitter.ts`

- [ ] **步骤 1: 创建 RecursiveTextSplitter 类框架**

```typescript
/**
 * 递归文本分割器
 * 使用多级分隔符递归切割文本，为相邻块添加重叠以保持上下文连续性
 */
export class RecursiveTextSplitter {
    private readonly chunkSize: number;
    private readonly chunkOverlap: number;
    private readonly separators: string[];

    /**
     * 构造递归文本分割器
     * @param chunkSize 每个块的目标大小（字符数）
     * @param chunkOverlap 相邻块之间的重叠字符数
     * @param separators 分隔符优先级列表（从高到低）
     */
    constructor(
        chunkSize: number,
        chunkOverlap: number,
        separators: string[] = ["\n\n", "\n", "。", ".", "!", "?", ";", " ", ""]
    ) {
        if (chunkSize <= 0) {
            throw new Error('chunkSize must be greater than 0');
        }
        if (chunkOverlap < 0) {
            throw new Error('chunkOverlap cannot be negative');
        }
        if (chunkOverlap >= chunkSize) {
            throw new Error('chunkOverlap must be less than chunkSize');
        }

        this.chunkSize = chunkSize;
        this.chunkOverlap = chunkOverlap;
        this.separators = separators;
    }

    /**
     * 分割文本为多个块
     * @param text 要分割的文本
     * @returns 分割后的文本块数组
     */
    splitText(text: string): string[] {
        if (!text || text.length === 0) {
            return [];
        }

        if (text.length <= this.chunkSize) {
            return [text];
        }

        // 递归分割
        const splits = this.recursiveSplit(text, this.separators);

        // 合并小块并添加重叠
        return this.mergeSplits(splits);
    }

    /**
     * 递归分割逻辑（待实现）
     */
    private recursiveSplit(text: string, separators: string[]): string[] {
        // 占位实现
        return [text];
    }

    /**
     * 合并小块并添加重叠（待实现）
     */
    private mergeSplits(splits: string[]): string[] {
        // 占位实现
        return splits;
    }
}
```

- [ ] **步骤 2: 验证构造函数和参数验证**

创建临时测试文件：`packages/rag/test-splitter-basic.ts`

```typescript
import { RecursiveTextSplitter } from './src/utils/RecursiveTextSplitter';

// 测试正常构造
const splitter = new RecursiveTextSplitter(1000, 200);
console.log('Normal construction: OK');

// 测试空文本
console.log('Empty text result:', splitter.splitText('').length === 0);

// 测试短文本
console.log('Short text result:', splitter.splitText('short').length === 1);

// 测试参数验证
try {
    new RecursiveTextSplitter(0, 100);
    console.log('Should throw for chunkSize <= 0: FAILED');
} catch (e) {
    console.log('Throws for chunkSize <= 0: OK');
}

try {
    new RecursiveTextSplitter(100, -1);
    console.log('Should throw for negative overlap: FAILED');
} catch (e) {
    console.log('Throws for negative overlap: OK');
}

try {
    new RecursiveTextSplitter(100, 100);
    console.log('Should throw for overlap >= chunkSize: FAILED');
} catch (e) {
    console.log('Throws for overlap >= chunkSize: OK');
}
```

运行：`cd packages/rag && npx ts-node test-splitter-basic.ts`

预期输出：
```
Normal construction: OK
Empty text result: true
Short text result: true
Throws for chunkSize <= 0: OK
Throws for negative overlap: OK
Throws for overlap >= chunkSize: OK
```

- [ ] **步骤 3: 删除测试文件并提交**

```bash
rm packages/rag/test-splitter-basic.ts
git add packages/rag/src/utils/RecursiveTextSplitter.ts
git commit -m "feat(rag): 添加 RecursiveTextSplitter 基础框架"
```

---

## Task 6: 实现递归文本分割器（第 2 部分：递归分割逻辑）

**Files:**
- Modify: `packages/rag/src/utils/RecursiveTextSplitter.ts`

- [ ] **步骤 1: 实现 recursiveSplit 方法**

替换占位实现：

```typescript
    /**
     * 递归分割逻辑
     * @param text 要分割的文本
     * @param separators 可用的分隔符列表
     * @returns 分割后的文本片段
     */
    private recursiveSplit(text: string, separators: string[]): string[] {
        // 如果文本足够小，直接返回
        if (text.length <= this.chunkSize) {
            return [text];
        }

        // 如果没有更多分隔符，按字符硬切
        if (separators.length === 0) {
            const result: string[] = [];
            for (let i = 0; i < text.length; i += this.chunkSize) {
                result.push(text.slice(i, i + this.chunkSize));
            }
            return result;
        }

        // 尝试当前分隔符
        const separator = separators[0];
        const remainingSeparators = separators.slice(1);

        // 如果分隔符为空字符串，按字符切割
        if (separator === '') {
            return this.recursiveSplit(text, []);
        }

        // 使用当前分隔符切割
        const parts = text.split(separator);

        // 如果切割失败（只有一个部分），尝试下一个分隔符
        if (parts.length === 1) {
            return this.recursiveSplit(text, remainingSeparators);
        }

        // 合并部分，确保不超过 chunkSize
        const result: string[] = [];
        let currentChunk = '';

        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            const partWithSep = i < parts.length - 1 ? part + separator : part;

            // 如果单个部分就超过了 chunkSize，需要递归切割
            if (partWithSep.length > this.chunkSize) {
                // 先保存当前累积的块
                if (currentChunk.length > 0) {
                    result.push(currentChunk);
                    currentChunk = '';
                }
                // 递归切割这个大部分
                const subSplits = this.recursiveSplit(partWithSep, remainingSeparators);
                result.push(...subSplits);
                continue;
            }

            // 检查添加这部分是否会超过 chunkSize
            if (currentChunk.length + partWithSep.length > this.chunkSize) {
                // 保存当前块，开始新块
                if (currentChunk.length > 0) {
                    result.push(currentChunk);
                }
                currentChunk = partWithSep;
            } else {
                // 添加到当前块
                currentChunk += partWithSep;
            }
        }

        // 保存最后一个块
        if (currentChunk.length > 0) {
            result.push(currentChunk);
        }

        return result;
    }
```

- [ ] **步骤 2: 验证递归分割逻辑**

创建临时测试文件：`packages/rag/test-recursive-split.ts`

```typescript
import { RecursiveTextSplitter } from './src/utils/RecursiveTextSplitter';

const splitter = new RecursiveTextSplitter(20, 0); // 小 chunkSize 便于测试

// 测试段落分割
const text1 = "First paragraph.\n\nSecond paragraph.\n\nThird paragraph that is quite long.";
const result1 = splitter.splitText(text1);
console.log('Paragraph split count:', result1.length);
console.log('All chunks <= 20 chars:', result1.every(c => c.length <= 20));

// 测试句子分割
const text2 = "Short.Another sentence.Yet another one.";
const result2 = splitter.splitText(text2);
console.log('Sentence split count:', result2.length);
console.log('All chunks <= 20 chars:', result2.every(c => c.length <= 20));

// 测试硬切割（没有分隔符）
const text3 = "a".repeat(50);
const result3 = splitter.splitText(text3);
console.log('Hard split count:', result3.length);
console.log('All chunks <= 20 chars:', result3.every(c => c.length <= 20));
```

运行：`cd packages/rag && npx ts-node test-recursive-split.ts`

预期：所有测试显示 `true`，分割后的块都不超过 20 字符

- [ ] **步骤 3: 删除测试文件并提交**

```bash
rm packages/rag/test-recursive-split.ts
git add packages/rag/src/utils/RecursiveTextSplitter.ts
git commit -m "feat(rag): 实现 RecursiveTextSplitter 递归分割逻辑"
```

---

## Task 7: 实现递归文本分割器（第 3 部分：添加重叠）

**Files:**
- Modify: `packages/rag/src/utils/RecursiveTextSplitter.ts`

- [ ] **步骤 1: 实现 mergeSplits 方法**

替换占位实现：

```typescript
    /**
     * 合并小块并添加重叠
     * @param splits 初始分割结果
     * @returns 添加重叠后的文本块
     */
    private mergeSplits(splits: string[]): string[] {
        if (splits.length === 0) {
            return [];
        }

        if (this.chunkOverlap === 0) {
            return splits;
        }

        const result: string[] = [];

        for (let i = 0; i < splits.length; i++) {
            let chunk = splits[i];

            // 如果不是第一个块，添加前一个块的尾部作为重叠
            if (i > 0 && this.chunkOverlap > 0) {
                const prevChunk = splits[i - 1];
                const overlapStart = Math.max(0, prevChunk.length - this.chunkOverlap);
                const overlap = prevChunk.slice(overlapStart);
                chunk = overlap + chunk;
            }

            result.push(chunk);
        }

        return result;
    }
```

- [ ] **步骤 2: 验证重叠功能**

创建临时测试文件：`packages/rag/test-overlap.ts`

```typescript
import { RecursiveTextSplitter } from './src/utils/RecursiveTextSplitter';

// 测试带重叠的分割
const splitter = new RecursiveTextSplitter(20, 5);

const text = "First paragraph.\n\nSecond paragraph.\n\nThird paragraph.";
const result = splitter.splitText(text);

console.log('Split count:', result.length);
console.log('Chunks:');
result.forEach((chunk, i) => {
    console.log(`  ${i}: "${chunk}" (${chunk.length} chars)`);
});

// 验证重叠：检查相邻块是否有共同内容
if (result.length > 1) {
    const hasOverlap = result.slice(1).some((chunk, i) => {
        const prevChunk = result[i];
        const prevEnd = prevChunk.slice(-5);
        return chunk.startsWith(prevEnd) || chunk.includes(prevEnd.slice(-3));
    });
    console.log('Has overlap between chunks:', hasOverlap);
}

// 测试无重叠
const splitterNoOverlap = new RecursiveTextSplitter(20, 0);
const resultNoOverlap = splitterNoOverlap.splitText(text);
console.log('No overlap split count:', resultNoOverlap.length);
```

运行：`cd packages/rag && npx ts-node test-overlap.ts`

预期：显示分割结果，并确认有重叠

- [ ] **步骤 3: 删除测试文件并提交**

```bash
rm packages/rag/test-overlap.ts
git add packages/rag/src/utils/RecursiveTextSplitter.ts
git commit -m "feat(rag): 实现 RecursiveTextSplitter 重叠功能"
```

---

## Task 8: 实现 KnowledgeManager（第 1 部分：基础结构和初始化）

**Files:**
- Modify: `packages/rag/src/KnowledgeManager.ts`

- [ ] **步骤 1: 更新导入和移除旧代码**

```typescript
import { KnowledgeRagConfig } from './../../common/src/config/KnowledgeRagConfig';
import {
    IKnowledgeManager,
    IKnowledgeMate,
    IKnowledgeMateSlice,
    ITextEmbedding,
    textEmbeddingId,
    PowerClawConfig,
    powerClawConfigId
} from "@xyxandwxx/common";
import { autoWired, paramInject } from '@xyxandwxx/autofac';
import { v4 as uuidv4 } from "uuid";
import { connect, Connection, Table } from "vectordb";
import { RecursiveTextSplitter } from "./utils/RecursiveTextSplitter";
import { computeHash } from "./utils/hash";
import {
    KnowledgeNotFoundError,
    InvalidKnowledgeError,
    EmbeddingError,
    DatabaseError
} from "./errors/KnowledgeErrors";

const KNOWLEDGE_COLLECTION = "knowledge_bases";
const SLICE_COLLECTION = "knowledge_slices";
```

- [ ] **步骤 2: 定义类成员和构造函数**

```typescript
export class KnowledgeManager implements IKnowledgeManager {
    /**
     * 知识库配置信息
     */
    private knowledgeRagConfig: KnowledgeRagConfig;

    /**
     * 文本嵌入器
     */
    @autoWired(textEmbeddingId)
    private textEmbedding: ITextEmbedding | undefined;

    /**
     * LanceDB 数据库连接
     */
    private db: Connection | null = null;

    /**
     * 知识库表
     */
    private knowledgeTable: Table | null = null;

    /**
     * 切片表
     */
    private sliceTable: Table | null = null;

    /**
     * 文本分割器
     */
    private textSplitter: RecursiveTextSplitter;

    /**
     * 初始化标志
     */
    private initialized: boolean = false;

    /**
     * 知识库管理器
     * @param config PowerClaw 配置信息
     */
    constructor(@paramInject(powerClawConfigId) private config: PowerClawConfig) {
        this.knowledgeRagConfig = this.config.knowledgeRagConfig;

        // 验证配置
        this.validateConfig();

        // 创建文本分割器
        this.textSplitter = new RecursiveTextSplitter(
            this.knowledgeRagConfig.chunkSize,
            this.knowledgeRagConfig.chunkOverlap
        );
    }

    /**
     * 验证配置参数
     */
    private validateConfig(): void {
        if (this.knowledgeRagConfig.topK <= 0) {
            throw new InvalidKnowledgeError('topK must be greater than 0');
        }
        if (this.knowledgeRagConfig.confidenceThreshold < 0 ||
            this.knowledgeRagConfig.confidenceThreshold > 1) {
            throw new InvalidKnowledgeError('confidenceThreshold must be between 0 and 1');
        }
        if (this.knowledgeRagConfig.chunkSize <= 0) {
            throw new InvalidKnowledgeError('chunkSize must be greater than 0');
        }
        if (this.knowledgeRagConfig.chunkOverlap < 0) {
            throw new InvalidKnowledgeError('chunkOverlap cannot be negative');
        }
    }

    // 方法实现占位
    async addKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        throw new Error('Method not implemented.');
    }
    async listKnowledge(): Promise<IKnowledgeMate[]> {
        throw new Error('Method not implemented.');
    }
    async deleteKnowledge(knowledgeId: string): Promise<void> {
        throw new Error('Method not implemented.');
    }
    async updateKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        throw new Error('Method not implemented.');
    }
    async getKnowledge(knowledgeId: string): Promise<IKnowledgeMate> {
        throw new Error('Method not implemented.');
    }
    async queryKnowledges(query: string): Promise<IKnowledgeMateSlice[]> {
        throw new Error('Method not implemented.');
    }
}
```

- [ ] **步骤 3: 实现初始化方法**

在类中添加：

```typescript
    /**
     * 初始化数据库连接和表
     */
    private async init(): Promise<void> {
        if (this.initialized) {
            return;
        }

        try {
            // 连接 LanceDB
            this.db = await connect(this.knowledgeRagConfig.dbPath);

            // 获取现有表列表
            const tableNames = await this.db.tableNames();

            // 创建或打开 knowledge_bases 表
            if (tableNames.includes(KNOWLEDGE_COLLECTION)) {
                this.knowledgeTable = await this.db.openTable(KNOWLEDGE_COLLECTION);
            } else {
                // 创建空表，schema 将在第一次插入时推断
                this.knowledgeTable = await this.db.createTable(KNOWLEDGE_COLLECTION, []);
            }

            // 创建或打开 knowledge_slices 表
            if (tableNames.includes(SLICE_COLLECTION)) {
                this.sliceTable = await this.db.openTable(SLICE_COLLECTION);
            } else {
                this.sliceTable = await this.db.createTable(SLICE_COLLECTION, []);
            }

            this.initialized = true;
        } catch (error) {
            throw new DatabaseError(`Failed to initialize database: ${error}`);
        }
    }
```

- [ ] **步骤 4: 提交基础结构**

```bash
git add packages/rag/src/KnowledgeManager.ts
git commit -m "feat(rag): 重构 KnowledgeManager 基础结构和初始化"
```

---

## Task 9: 实现 KnowledgeManager（第 2 部分：辅助方法）

**Files:**
- Modify: `packages/rag/src/KnowledgeManager.ts`

- [ ] **步骤 1: 实现参数验证方法**

在类中添加：

```typescript
    /**
     * 验证知识库数据
     */
    private validateKnowledge(knowledge: IKnowledgeMate): void {
        if (!knowledge.name || knowledge.name.trim() === '') {
            throw new InvalidKnowledgeError('Name is required');
        }
        if (!knowledge.documentUrl || knowledge.documentUrl.trim() === '') {
            throw new InvalidKnowledgeError('Document URL is required');
        }
    }

    /**
     * 验证向量化服务是否可用
     */
    private validateEmbedding(): void {
        if (!this.textEmbedding) {
            throw new EmbeddingError('Text embedding service is not available');
        }
    }
```

- [ ] **步骤 2: 实现数据转换方法**

在类中添加：

```typescript
    /**
     * 将数据库记录转换为 IKnowledgeMate
     */
    private parseKnowledgeRecord(record: any): IKnowledgeMate {
        return {
            id: String(record.id || ''),
            name: String(record.name || ''),
            description: String(record.description || ''),
            tags: JSON.parse(String(record.tags || '[]')),
            createdAt: Number(record.createdAt || 0),
            updatedAt: Number(record.updatedAt || 0),
            documentUrl: String(record.documentUrl || '')
        };
    }

    /**
     * 将数据库记录转换为 IKnowledgeMateSlice
     */
    private parseSliceRecord(record: any, distance: number): IKnowledgeMateSlice {
        const confidence = Math.max(0, Math.min(1, 1 - distance));

        return {
            id: String(record.id || ''),
            knowledgeId: String(record.knowledgeId || ''),
            content: String(record.content || ''),
            createdAt: Number(record.createdAt || 0),
            updatedAt: Number(record.updatedAt || 0),
            tags: JSON.parse(String(record.tags || '[]')),
            confidence: confidence
        };
    }
```

- [ ] **步骤 3: 提交辅助方法**

```bash
git add packages/rag/src/KnowledgeManager.ts
git commit -m "feat(rag): 添加 KnowledgeManager 辅助验证和转换方法"
```

---

## Task 10: 实现 addKnowledge 方法

**Files:**
- Modify: `packages/rag/src/KnowledgeManager.ts`

- [ ] **步骤 1: 实现 addKnowledge 方法**

替换占位实现：

```typescript
    async addKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        // 初始化数据库
        await this.init();

        // 验证输入
        this.validateKnowledge(knowledge);
        this.validateEmbedding();

        // 生成 ID（如果需要）
        if (!knowledge.id || knowledge.id.trim() === '') {
            knowledge.id = uuidv4();
        }

        // 检查 ID 是否已存在
        try {
            const existing = await this.knowledgeTable!
                .search()
                .filter(`id = '${knowledge.id}'`)
                .limit(1)
                .execute();

            if (existing && existing.length > 0) {
                throw new InvalidKnowledgeError(`Knowledge with ID ${knowledge.id} already exists`);
            }
        } catch (error) {
            if (!(error instanceof InvalidKnowledgeError)) {
                // 表可能为空，忽略查询错误
            } else {
                throw error;
            }
        }

        // 获取文档内容（假设 documentUrl 包含文本内容）
        const documentContent = knowledge.documentUrl;
        if (!documentContent || documentContent.trim() === '') {
            throw new InvalidKnowledgeError('Document content is empty');
        }

        // 计算文档内容哈希
        const contentHash = computeHash(documentContent);

        // 切割文档
        const chunks = this.textSplitter.splitText(documentContent);
        if (chunks.length === 0) {
            throw new InvalidKnowledgeError('Document splitting resulted in no chunks');
        }

        // 生成向量
        let vectors: number[][];
        try {
            vectors = await this.textEmbedding!.embeds(chunks);
        } catch (error) {
            throw new EmbeddingError(`Failed to generate embeddings: ${error}`);
        }

        // 设置时间戳
        const now = Date.now();
        knowledge.createdAt = now;
        knowledge.updatedAt = now;

        // 插入知识库记录
        const knowledgeRecord = {
            id: knowledge.id,
            name: knowledge.name,
            description: knowledge.description,
            tags: JSON.stringify(knowledge.tags),
            createdAt: knowledge.createdAt,
            updatedAt: knowledge.updatedAt,
            documentUrl: knowledge.documentUrl,
            contentHash: contentHash
        };

        try {
            await this.knowledgeTable!.add([knowledgeRecord]);
        } catch (error) {
            throw new DatabaseError(`Failed to insert knowledge: ${error}`);
        }

        // 插入切片记录
        const sliceRecords = chunks.map((chunk, index) => ({
            id: uuidv4(),
            knowledgeId: knowledge.id,
            content: chunk,
            contentHash: computeHash(chunk),
            vector: vectors[index],
            tags: JSON.stringify(knowledge.tags),
            createdAt: now,
            updatedAt: now
        }));

        try {
            await this.sliceTable!.add(sliceRecords);
        } catch (error) {
            // 回滚：删除已插入的知识库记录
            try {
                await this.knowledgeTable!.delete(`id = '${knowledge.id}'`);
            } catch (rollbackError) {
                // 记录但不抛出回滚错误
                console.error('Failed to rollback knowledge record:', rollbackError);
            }
            throw new DatabaseError(`Failed to insert slices: ${error}`);
        }

        return knowledge;
    }
```

- [ ] **步骤 2: 提交 addKnowledge 实现**

```bash
git add packages/rag/src/KnowledgeManager.ts
git commit -m "feat(rag): 实现 addKnowledge 方法"
```

---

## Task 11: 实现 getKnowledge 和 listKnowledge 方法

**Files:**
- Modify: `packages/rag/src/KnowledgeManager.ts`

- [ ] **步骤 1: 实现 getKnowledge 方法**

替换占位实现：

```typescript
    async getKnowledge(knowledgeId: string): Promise<IKnowledgeMate> {
        // 初始化数据库
        await this.init();

        if (!knowledgeId || knowledgeId.trim() === '') {
            throw new InvalidKnowledgeError('Knowledge ID is required');
        }

        try {
            const results = await this.knowledgeTable!
                .search()
                .filter(`id = '${knowledgeId}'`)
                .limit(1)
                .execute();

            if (!results || results.length === 0) {
                throw new KnowledgeNotFoundError(knowledgeId);
            }

            return this.parseKnowledgeRecord(results[0]);
        } catch (error) {
            if (error instanceof KnowledgeNotFoundError) {
                throw error;
            }
            throw new DatabaseError(`Failed to get knowledge: ${error}`);
        }
    }
```

- [ ] **步骤 2: 实现 listKnowledge 方法**

替换占位实现：

```typescript
    async listKnowledge(): Promise<IKnowledgeMate[]> {
        // 初始化数据库
        await this.init();

        try {
            const results = await this.knowledgeTable!
                .search()
                .limit(1000) // 限制返回数量
                .execute();

            if (!results || results.length === 0) {
                return [];
            }

            // 转换并按 updatedAt 降序排序
            const knowledges = results.map(record => this.parseKnowledgeRecord(record));
            knowledges.sort((a, b) => b.updatedAt - a.updatedAt);

            return knowledges;
        } catch (error) {
            throw new DatabaseError(`Failed to list knowledge: ${error}`);
        }
    }
```

- [ ] **步骤 3: 提交查询方法实现**

```bash
git add packages/rag/src/KnowledgeManager.ts
git commit -m "feat(rag): 实现 getKnowledge 和 listKnowledge 方法"
```

---

## Task 12: 实现 deleteKnowledge 方法

**Files:**
- Modify: `packages/rag/src/KnowledgeManager.ts`

- [ ] **步骤 1: 实现 deleteKnowledge 方法**

替换占位实现：

```typescript
    async deleteKnowledge(knowledgeId: string): Promise<void> {
        // 初始化数据库
        await this.init();

        if (!knowledgeId || knowledgeId.trim() === '') {
            throw new InvalidKnowledgeError('Knowledge ID is required');
        }

        // 验证知识库是否存在
        try {
            await this.getKnowledge(knowledgeId);
        } catch (error) {
            if (error instanceof KnowledgeNotFoundError) {
                throw error;
            }
            throw new DatabaseError(`Failed to verify knowledge existence: ${error}`);
        }

        // 先删除切片
        try {
            await this.sliceTable!.delete(`knowledgeId = '${knowledgeId}'`);
        } catch (error) {
            throw new DatabaseError(`Failed to delete slices: ${error}`);
        }

        // 再删除知识库
        try {
            await this.knowledgeTable!.delete(`id = '${knowledgeId}'`);
        } catch (error) {
            throw new DatabaseError(`Failed to delete knowledge: ${error}`);
        }
    }
```

- [ ] **步骤 2: 提交 deleteKnowledge 实现**

```bash
git add packages/rag/src/KnowledgeManager.ts
git commit -m "feat(rag): 实现 deleteKnowledge 方法"
```

---

## Task 13: 实现 queryKnowledges 方法

**Files:**
- Modify: `packages/rag/src/KnowledgeManager.ts`

- [ ] **步骤 1: 实现 queryKnowledges 方法**

替换占位实现：

```typescript
    async queryKnowledges(query: string): Promise<IKnowledgeMateSlice[]> {
        // 初始化数据库
        await this.init();

        // 验证输入和向量化服务
        if (!query || query.trim() === '') {
            return [];
        }
        this.validateEmbedding();

        // 生成查询向量
        let queryVector: number[];
        try {
            queryVector = await this.textEmbedding!.embed(query);
        } catch (error) {
            throw new EmbeddingError(`Failed to generate query embedding: ${error}`);
        }

        // 执行向量搜索
        try {
            const results = await this.sliceTable!
                .search(queryVector)
                .limit(this.knowledgeRagConfig.topK)
                .execute();

            if (!results || results.length === 0) {
                return [];
            }

            // 转换结果并过滤低置信度
            const slices = results
                .map(record => {
                    const distance = record._distance || 0;
                    return this.parseSliceRecord(record, distance);
                })
                .filter(slice => slice.confidence >= this.knowledgeRagConfig.confidenceThreshold);

            return slices;
        } catch (error) {
            throw new DatabaseError(`Failed to query knowledge: ${error}`);
        }
    }
```

- [ ] **步骤 2: 提交 queryKnowledges 实现**

```bash
git add packages/rag/src/KnowledgeManager.ts
git commit -m "feat(rag): 实现 queryKnowledges 向量检索方法"
```

---

## Task 14: 实现 updateKnowledge 方法（智能差异更新）

**Files:**
- Modify: `packages/rag/src/KnowledgeManager.ts`

- [ ] **步骤 1: 实现 updateKnowledge 方法**

替换占位实现：

```typescript
    async updateKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        // 初始化数据库
        await this.init();

        // 验证输入
        this.validateKnowledge(knowledge);

        if (!knowledge.id || knowledge.id.trim() === '') {
            throw new InvalidKnowledgeError('Knowledge ID is required for update');
        }

        // 获取现有知识库记录
        let existingKnowledge: IKnowledgeMate;
        let existingRecord: any;
        try {
            const results = await this.knowledgeTable!
                .search()
                .filter(`id = '${knowledge.id}'`)
                .limit(1)
                .execute();

            if (!results || results.length === 0) {
                throw new KnowledgeNotFoundError(knowledge.id);
            }

            existingRecord = results[0];
            existingKnowledge = this.parseKnowledgeRecord(existingRecord);
        } catch (error) {
            if (error instanceof KnowledgeNotFoundError) {
                throw error;
            }
            throw new DatabaseError(`Failed to get existing knowledge: ${error}`);
        }

        // 获取新文档内容
        const newContent = knowledge.documentUrl;
        if (!newContent || newContent.trim() === '') {
            throw new InvalidKnowledgeError('Document content is empty');
        }

        // 计算新内容哈希
        const newContentHash = computeHash(newContent);
        const oldContentHash = existingRecord.contentHash || '';

        // 更新时间戳
        knowledge.updatedAt = Date.now();
        knowledge.createdAt = existingKnowledge.createdAt; // 保留原创建时间

        // 如果内容未变，只更新元数据
        if (newContentHash === oldContentHash) {
            const updateRecord = {
                id: knowledge.id,
                name: knowledge.name,
                description: knowledge.description,
                tags: JSON.stringify(knowledge.tags),
                createdAt: knowledge.createdAt,
                updatedAt: knowledge.updatedAt,
                documentUrl: knowledge.documentUrl,
                contentHash: oldContentHash
            };

            try {
                // LanceDB 不支持直接更新，需要删除后重新插入
                await this.knowledgeTable!.delete(`id = '${knowledge.id}'`);
                await this.knowledgeTable!.add([updateRecord]);
            } catch (error) {
                throw new DatabaseError(`Failed to update knowledge metadata: ${error}`);
            }

            return knowledge;
        }

        // 内容已变，执行智能差异更新
        this.validateEmbedding();

        // 切割新文档
        const newChunks = this.textSplitter.splitText(newContent);
        if (newChunks.length === 0) {
            throw new InvalidKnowledgeError('Document splitting resulted in no chunks');
        }

        // 计算新切片的哈希
        const newChunkHashes = new Map<string, string>();
        newChunks.forEach(chunk => {
            const hash = computeHash(chunk);
            newChunkHashes.set(hash, chunk);
        });

        // 获取现有切片
        let existingSlices: any[];
        try {
            existingSlices = await this.sliceTable!
                .search()
                .filter(`knowledgeId = '${knowledge.id}'`)
                .limit(10000)
                .execute();
        } catch (error) {
            existingSlices = [];
        }

        // 构建旧切片哈希集合
        const oldChunkHashes = new Set<string>();
        const oldSlicesByHash = new Map<string, any>();
        existingSlices.forEach(slice => {
            const hash = slice.contentHash || '';
            oldChunkHashes.add(hash);
            oldSlicesByHash.set(hash, slice);
        });

        // 计算差异
        const hashesToDelete: string[] = [];
        const hashesToAdd: string[] = [];

        // 找出要删除的（旧有但新无）
        oldChunkHashes.forEach(hash => {
            if (!newChunkHashes.has(hash)) {
                hashesToDelete.push(hash);
            }
        });

        // 找出要添加的（新有但旧无）
        newChunkHashes.forEach((chunk, hash) => {
            if (!oldChunkHashes.has(hash)) {
                hashesToAdd.push(hash);
            }
        });

        // 删除过时切片
        if (hashesToDelete.length > 0) {
            try {
                for (const hash of hashesToDelete) {
                    const slice = oldSlicesByHash.get(hash);
                    if (slice && slice.id) {
                        await this.sliceTable!.delete(`id = '${slice.id}'`);
                    }
                }
            } catch (error) {
                throw new DatabaseError(`Failed to delete old slices: ${error}`);
            }
        }

        // 添加新切片
        if (hashesToAdd.length > 0) {
            const chunksToAdd = hashesToAdd.map(hash => newChunkHashes.get(hash)!);

            // 生成向量
            let vectors: number[][];
            try {
                vectors = await this.textEmbedding!.embeds(chunksToAdd);
            } catch (error) {
                throw new EmbeddingError(`Failed to generate embeddings for new chunks: ${error}`);
            }

            // 插入新切片
            const now = Date.now();
            const newSliceRecords = chunksToAdd.map((chunk, index) => ({
                id: uuidv4(),
                knowledgeId: knowledge.id,
                content: chunk,
                contentHash: computeHash(chunk),
                vector: vectors[index],
                tags: JSON.stringify(knowledge.tags),
                createdAt: now,
                updatedAt: now
            }));

            try {
                await this.sliceTable!.add(newSliceRecords);
            } catch (error) {
                throw new DatabaseError(`Failed to insert new slices: ${error}`);
            }
        }

        // 更新知识库元数据
        const updateRecord = {
            id: knowledge.id,
            name: knowledge.name,
            description: knowledge.description,
            tags: JSON.stringify(knowledge.tags),
            createdAt: knowledge.createdAt,
            updatedAt: knowledge.updatedAt,
            documentUrl: knowledge.documentUrl,
            contentHash: newContentHash
        };

        try {
            await this.knowledgeTable!.delete(`id = '${knowledge.id}'`);
            await this.knowledgeTable!.add([updateRecord]);
        } catch (error) {
            throw new DatabaseError(`Failed to update knowledge record: ${error}`);
        }

        return knowledge;
    }
```

- [ ] **步骤 2: 提交 updateKnowledge 实现**

```bash
git add packages/rag/src/KnowledgeManager.ts
git commit -m "feat(rag): 实现 updateKnowledge 智能差异更新方法"
```

---

## Task 15: 清理和最终验证

**Files:**
- Modify: `packages/rag/src/KnowledgeManager.ts`

- [ ] **步骤 1: 移除旧的辅助函数**

删除不再需要的旧函数（如果存在）：
- 旧的 `parseKnowledgeMetadata` 和 `parseSliceMetadata` 已被新方法替代

- [ ] **步骤 2: 更新 README.MD**

更新 `packages/rag/README.MD`：

```markdown
# nodejs 实现 RAG 知识库体系

## 技术栈
- nodejs
- typescript
- LanceDB 向量数据库

## 功能
- 知识库体系
- 知识库检索（基于向量相似度）
- 知识库更新（智能差异检测）
- 知识库删除（级联删除切片）
- 知识库查询（元数据查询）
- 知识库排序

## 配置

在 `KnowledgeRagConfig` 中配置以下参数：
- `dbPath`: LanceDB 存储路径
- `topK`: 检索返回的最大结果数（默认 5）
- `confidenceThreshold`: 置信度阈值 0-1（默认 0.7）
- `chunkSize`: 文档切块大小（默认 1000 字符）
- `chunkOverlap`: 切块重叠大小（默认 200 字符）

## 注意
- 使用 `ITextEmbedding` 接口进行文本到向量的映射
- 文档内容通过 `documentUrl` 字段传递（当前为文本内容，可扩展为 URL）
- 智能更新通过 SHA256 哈希对比实现差异检测
```

- [ ] **步骤 3: 编译验证**

运行：`cd packages/rag && pnpm run build`

预期：编译成功，无类型错误

- [ ] **步骤 4: 提交清理和文档更新**

```bash
git add packages/rag/README.MD packages/rag/src/KnowledgeManager.ts
git commit -m "docs(rag): 更新 README 并清理旧代码"
```

---

## Task 16: 最终提交

**Files:**
- 所有修改的文件

- [ ] **步骤 1: 检查所有更改**

运行：`cd F:\workspace\nodejs\power-claw-bot && git status`

预期：显示所有已修改和新增的文件

- [ ] **步骤 2: 运行最终构建**

运行：`cd packages/rag && pnpm run build`

预期：构建成功

- [ ] **步骤 3: 创建最终提交（如有遗漏文件）**

```bash
git add .
git commit -m "feat(rag): 完成 KnowledgeManager LanceDB 迁移

- 实现双表架构（knowledge_bases 和 knowledge_slices）
- 添加纯 TypeScript 递归文本分割器
- 实现智能差异更新逻辑
- 完整实现所有 CRUD 和检索方法
- 添加完善的错误处理

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 完成检查清单

完成后验证以下内容：

- [ ] 所有依赖已正确安装（`pnpm install` 成功）
- [ ] TypeScript 编译无错误（`pnpm run build` 成功）
- [ ] 所有方法都有实现（无 `throw new Error('Method not implemented.')`）
- [ ] 所有新文件已创建
  - `packages/rag/src/utils/RecursiveTextSplitter.ts`
  - `packages/rag/src/utils/hash.ts`
  - `packages/rag/src/errors/KnowledgeErrors.ts`
- [ ] 配置接口已更新（`KnowledgeRagConfig`）
- [ ] README 已更新
- [ ] 所有更改已提交到 git

## 后续步骤

实现完成后，建议进行以下测试：

1. **单元测试**：为 RecursiveTextSplitter 和 hash 函数编写测试
2. **集成测试**：测试完整的知识库增删改查流程
3. **性能测试**：测试大文档和大量知识库的性能

## 已知限制

- `documentUrl` 字段当前假定为文本内容，未来可扩展为支持从 URL 或文件读取
- 批处理逻辑未实现（切片超过 1000 时分批处理）
- 无并发控制（依赖 LanceDB 的文件锁）
