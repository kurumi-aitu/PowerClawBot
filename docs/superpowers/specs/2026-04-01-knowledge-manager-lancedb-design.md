# KnowledgeManager LanceDB 实现设计

## 项目概述

将 KnowledgeManager 从 ChromaDB 迁移到 LanceDB，实现基于向量数据库的知识库管理系统。系统支持知识库的增删改查、智能更新和向量检索功能。

## 目标

1. 完全移除 ChromaDB 和 LangChain 依赖
2. 使用 LanceDB 作为向量数据库
3. 实现纯 TypeScript 的文本分割器
4. 支持智能差异更新（只更新变化的切片）
5. 提供高效的向量检索能力

## 技术栈

- **数据库**：LanceDB（本地文件存储的向量数据库）
- **语言**：TypeScript
- **向量化**：ITextEmbedding 接口（已有实现）
- **依赖注入**：@xyxandwxx/autofac

## 1. 配置更新

### 1.1 KnowledgeRagConfig 接口变更

路径：`packages/common/src/config/KnowledgeRagConfig.ts`

**字段修改：**
- 重命名：`chromaUrl` → `dbPath`（LanceDB 存储路径）

**新增字段：**
```typescript
export interface KnowledgeRagConfig {
    /**
     * 向量数据库存储路径
     */
    dbPath: string;

    /**
     * 嵌入模式
     */
    embeddingMode: 'openai' | 'local' | 'modelscope' | 'huggingface';

    /**
     * 模型名称
     */
    modelName: string;

    /**
     * OpenAI API Key
     */
    openaiApiKey: string;

    /**
     * 检索时返回的最大结果数
     */
    topK: number;

    /**
     * 置信度阈值 (0-1)
     */
    confidenceThreshold: number;

    /**
     * 文档切割的块大小（字符数）
     */
    chunkSize: number;

    /**
     * 切块之间的重叠字符数
     */
    chunkOverlap: number;

    /**
     * 外部 Stdio 程序配置
     */
    stdioConfig?: {
        runAs: 'python' | 'node';
        args: string[];
        executePath: string;
        PATH?: string;
    }
}
```

**默认值建议：**
- `topK`: 5
- `confidenceThreshold`: 0.7
- `chunkSize`: 1000
- `chunkOverlap`: 200

## 2. 数据架构

### 2.1 双表设计

采用双表架构，清晰分离元数据和向量数据。

#### 表 1: knowledge_bases

存储知识库元数据。

**Schema：**
```typescript
{
  id: string;           // UUID，知识库唯一标识
  name: string;         // 知识库名称
  description: string;  // 描述信息
  tags: string;         // JSON 序列化的标签数组
  createdAt: number;    // 创建时间戳
  updatedAt: number;    // 更新时间戳
  documentUrl: string;  // 文档来源 URL
  contentHash: string;  // 文档内容的 MD5/SHA256 哈希
}
```

#### 表 2: knowledge_slices

存储文档切片和向量数据。

**Schema：**
```typescript
{
  id: string;           // UUID，切片唯一标识
  knowledgeId: string;  // 关联的知识库 ID
  content: string;      // 切片文本内容
  contentHash: string;  // 切片内容的哈希值
  vector: number[];     // 向量表示（由 ITextEmbedding 生成）
  tags: string;         // JSON 序列化的标签数组
  createdAt: number;    // 创建时间戳
  updatedAt: number;    // 更新时间戳
}
```

### 2.2 关联关系

- **一对多关系**：一个 knowledge_bases 记录对应多个 knowledge_slices 记录
- **外键关联**：通过 `knowledgeId` 字段关联
- **级联删除**：删除知识库时自动删除所有关联切片

### 2.3 索引设计

- `knowledge_bases.id`: 主键索引
- `knowledge_slices.id`: 主键索引
- `knowledge_slices.knowledgeId`: 普通索引（加速关联查询）
- `knowledge_slices.vector`: 向量索引（LanceDB 自动创建）

## 3. 核心组件

### 3.1 RecursiveTextSplitter

纯 TypeScript 实现的递归文本分割器，替代 LangChain 依赖。

**位置**：`packages/rag/src/utils/RecursiveTextSplitter.ts`

**分割策略：**
1. 使用分隔符优先级列表：`["\n\n", "\n", "。", ".", "!", "?", ";", " ", ""]`
2. 从优先级最高的分隔符开始尝试切割
3. 如果切割后的块仍超过 `chunkSize`，递归使用下一个分隔符
4. 无法继续切割时按字符硬切
5. 为相邻块添加 `chunkOverlap` 字符的重叠区域

**接口定义：**
```typescript
export class RecursiveTextSplitter {
  constructor(
    private chunkSize: number,
    private chunkOverlap: number,
    private separators: string[] = ["\n\n", "\n", "。", ".", "!", "?", ";", " ", ""]
  ) {}

  /**
   * 分割文本为多个块
   */
  splitText(text: string): string[];

  /**
   * 递归分割逻辑
   */
  private recursiveSplit(text: string, separators: string[]): string[];

  /**
   * 合并小块并添加重叠
   */
  private mergeSplits(splits: string[]): string[];
}
```

**实现细节：**
- `splitText()`: 入口方法，调用递归分割并合并结果
- `recursiveSplit()`: 递归尝试不同分隔符进行切割
- `mergeSplits()`: 合并过小的块，添加重叠区域

### 3.2 KnowledgeManager 类

**位置**：`packages/rag/src/KnowledgeManager.ts`

**类成员：**
```typescript
export class KnowledgeManager implements IKnowledgeManager {
  // 配置信息
  private knowledgeRagConfig: KnowledgeRagConfig;

  // 依赖注入的向量化服务
  @autoWired(textEmbeddingId)
  private textEmbedding: ITextEmbedding | undefined;

  // LanceDB 实例和表引用
  private db: Database | null = null;
  private knowledgeTable: Table | null = null;
  private sliceTable: Table | null = null;

  // 文本分割器
  private textSplitter: RecursiveTextSplitter;

  // 初始化标志
  private initialized: boolean = false;

  constructor(@paramInject(powerClawConfigId) private config: PowerClawConfig) {
    this.knowledgeRagConfig = this.config.knowledgeRagConfig;
    this.textSplitter = new RecursiveTextSplitter(
      this.knowledgeRagConfig.chunkSize,
      this.knowledgeRagConfig.chunkOverlap
    );
  }

  // 实现接口方法...
}
```

**初始化流程：**
```typescript
private async init(): Promise<void> {
  if (this.initialized) return;

  // 1. 连接 LanceDB
  this.db = await connect(this.knowledgeRagConfig.dbPath);

  // 2. 创建或打开 knowledge_bases 表
  const knowledgeTableExists = await this.db.tableNames().includes('knowledge_bases');
  if (!knowledgeTableExists) {
    this.knowledgeTable = await this.db.createTable('knowledge_bases', []);
  } else {
    this.knowledgeTable = await this.db.openTable('knowledge_bases');
  }

  // 3. 创建或打开 knowledge_slices 表
  const sliceTableExists = await this.db.tableNames().includes('knowledge_slices');
  if (!sliceTableExists) {
    this.sliceTable = await this.db.createTable('knowledge_slices', []);
  } else {
    this.sliceTable = await this.db.openTable('knowledge_slices');
  }

  this.initialized = true;
}
```

## 4. 方法实现逻辑

### 4.1 addKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate>

添加新的知识库。

**流程：**
1. 调用 `init()` 确保数据库已初始化
2. 验证必需字段（name, documentUrl）
3. 如果 `knowledge.id` 为空，生成新 UUID
4. 检查 ID 是否已存在，如果存在则抛出 `InvalidKnowledgeError`
5. 文档内容获取：`documentUrl` 字段在本阶段假定为已包含的文本内容（不是真实 URL）。后续可扩展为支持从 URL 或文件路径读取
6. 计算文档内容的哈希值（使用 crypto 模块的 SHA256）
7. 使用 `textSplitter.splitText()` 切割文档
8. 批量调用 `textEmbedding.embeds()` 生成所有切片的向量
9. 设置 `createdAt` 和 `updatedAt` 为当前时间戳（`Date.now()`）
10. 插入知识库记录到 `knowledge_bases` 表
11. 批量插入切片记录到 `knowledge_slices` 表
12. 返回完整的 `IKnowledgeMate` 对象

**错误处理：**
- 文档内容为空：抛出 `InvalidKnowledgeError`
- 向量化失败：抛出 `EmbeddingError`
- ID 已存在：抛出 `InvalidKnowledgeError`

### 4.2 updateKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate>

更新现有知识库，使用智能差异检测。

**流程：**
1. 调用 `init()` 确保数据库已初始化
2. 查询现有知识库记录，如果不存在则抛出 `KnowledgeNotFoundError`
3. 获取旧记录的 `contentHash`
4. 计算新文档内容的哈希值
5. **如果哈希值相同（内容未变）：**
   - 仅更新元数据字段（name, description, tags, updatedAt）
   - 更新 `knowledge_bases` 表
   - 返回更新后的对象
6. **如果哈希值不同（内容已变）：**
   - 使用 `textSplitter` 切割新文档
   - 计算每个新切片的哈希值
   - 查询该知识库的所有现有切片及其哈希值
   - 进行差异对比：
     - **保留**：新旧哈希都存在的切片
     - **删除**：只在旧哈希中存在的切片
     - **新增**：只在新哈希中存在的切片
   - 删除需要移除的切片记录
   - 为新增切片生成向量
   - 插入新切片记录
   - 更新 `knowledge_bases` 表的元数据和 `contentHash`
   - 更新 `updatedAt` 时间戳
7. 返回更新后的 `IKnowledgeMate` 对象

**差异检测算法：**
```typescript
// 伪代码
const oldHashes = new Set(oldSlices.map(s => s.contentHash));
const newHashes = new Set(newSlices.map(s => computeHash(s)));

const toDelete = oldSlices.filter(s => !newHashes.has(s.contentHash));
const toAdd = newSlices.filter(s => !oldHashes.has(computeHash(s)));
const toKeep = oldSlices.filter(s => newHashes.has(s.contentHash));
```

**性能优化：**
- 如果切片数量超过 1000 个，分批处理向量生成（每批 100 个）
- 使用事务保证数据一致性（如果 LanceDB 支持）

**错误处理：**
- 知识库不存在：抛出 `KnowledgeNotFoundError`
- 向量化失败：抛出 `EmbeddingError`

### 4.3 deleteKnowledge(knowledgeId: string): Promise<void>

删除知识库及其所有切片。

**流程：**
1. 调用 `init()` 确保数据库已初始化
2. 验证知识库是否存在，不存在则抛出 `KnowledgeNotFoundError`
3. 删除 `knowledge_slices` 表中所有 `knowledgeId` 匹配的记录
4. 删除 `knowledge_bases` 表中的知识库记录
5. 返回（void）

**级联删除顺序：**先删除切片，再删除知识库（保证引用完整性）

**错误处理：**
- 知识库不存在：抛出 `KnowledgeNotFoundError`

### 4.4 getKnowledge(knowledgeId: string): Promise<IKnowledgeMate>

获取单个知识库的详细信息。

**流程：**
1. 调用 `init()` 确保数据库已初始化
2. 从 `knowledge_bases` 表查询指定 ID 的记录
3. 如果记录不存在，抛出 `KnowledgeNotFoundError`
4. 解析 JSON 字段（tags）
5. 转换为 `IKnowledgeMate` 对象并返回

**错误处理：**
- 知识库不存在：抛出 `KnowledgeNotFoundError`

### 4.5 listKnowledge(): Promise<IKnowledgeMate[]>

列出所有知识库。

**流程：**
1. 调用 `init()` 确保数据库已初始化
2. 查询 `knowledge_bases` 表的所有记录
3. 遍历每条记录，解析 JSON 字段（tags）
4. 转换为 `IKnowledgeMate[]` 数组并返回

**排序：**按 `updatedAt` 降序排列（最近更新的在前）

### 4.6 queryKnowledges(query: string): Promise<IKnowledgeMateSlice[]>

基于向量相似度检索知识库切片。

**流程：**
1. 调用 `init()` 确保数据库已初始化
2. 验证 `textEmbedding` 已注入，否则抛出 `EmbeddingError`
3. 调用 `textEmbedding.embed(query)` 将查询文本转换为向量
4. 在 `knowledge_slices` 表中执行向量相似度搜索：
   - 使用 LanceDB 的 `search()` API
   - 指定返回 `topK` 条结果
   - 使用余弦相似度或 L2 距离度量
5. 计算每个结果的置信度：`confidence = max(0, min(1, 1 - distance))`
6. 过滤掉置信度低于 `confidenceThreshold` 的结果
7. 解析每条记录的 JSON 字段（tags）
8. 转换为 `IKnowledgeMateSlice[]` 数组并返回

**LanceDB 查询示例：**
```typescript
const results = await this.sliceTable
  .search(queryVector)
  .limit(this.knowledgeRagConfig.topK)
  .execute();
```

**置信度计算：**
```typescript
const confidence = Math.max(0, Math.min(1, 1 - result._distance));
```

**错误处理：**
- 向量化服务未注入：抛出 `EmbeddingError`
- 向量化失败：抛出 `EmbeddingError`

## 5. 错误处理

### 5.1 自定义错误类型

**位置**：`packages/rag/src/errors/KnowledgeErrors.ts`

```typescript
export class KnowledgeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KnowledgeError';
  }
}

export class KnowledgeNotFoundError extends KnowledgeError {
  constructor(knowledgeId: string) {
    super(`Knowledge not found: ${knowledgeId}`);
    this.name = 'KnowledgeNotFoundError';
  }
}

export class InvalidKnowledgeError extends KnowledgeError {
  constructor(message: string) {
    super(`Invalid knowledge: ${message}`);
    this.name = 'InvalidKnowledgeError';
  }
}

export class EmbeddingError extends KnowledgeError {
  constructor(message: string) {
    super(`Embedding error: ${message}`);
    this.name = 'EmbeddingError';
  }
}

export class DatabaseError extends KnowledgeError {
  constructor(message: string) {
    super(`Database error: ${message}`);
    this.name = 'DatabaseError';
  }
}
```

### 5.2 边界条件处理

| 场景 | 处理方式 |
|------|---------|
| 空文档内容 | 抛出 `InvalidKnowledgeError` |
| 向量化服务未注入 | 抛出 `EmbeddingError` |
| 重复知识库 ID | 抛出 `InvalidKnowledgeError` |
| 知识库不存在 | 抛出 `KnowledgeNotFoundError` |
| 文档过大（切片 > 1000） | 分批处理向量生成 |
| 配置参数无效 | 构造时抛出错误 |

### 5.3 参数验证

在所有公共方法中进行输入验证：

```typescript
private validateKnowledge(knowledge: IKnowledgeMate): void {
  if (!knowledge.name || knowledge.name.trim() === '') {
    throw new InvalidKnowledgeError('Name is required');
  }
  if (!knowledge.documentUrl || knowledge.documentUrl.trim() === '') {
    throw new InvalidKnowledgeError('Document URL is required');
  }
}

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
```

## 6. 依赖管理

### 6.1 新增依赖

**生产依赖：**
```json
{
  "dependencies": {
    "openai": "^4.68.0",
    "uuid": "^9.0.0",
    "vectordb": "^0.4.0"
  }
}
```

**说明：**
- `vectordb`: LanceDB 的官方 Node.js 客户端
- `uuid`: UUID 生成（已有）
- `openai`: 保留用于其他功能（已有）

### 6.2 移除依赖

以下依赖将被移除：
- `chromadb`: 不再使用
- `@langchain/textsplitters`: 用自实现的 RecursiveTextSplitter 替代

### 6.3 package.json 完整更新

**位置**：`packages/rag/package.json`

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

## 7. 工具函数

### 7.1 哈希计算

**位置**：`packages/rag/src/utils/hash.ts`

```typescript
import crypto from 'crypto';

/**
 * 计算字符串的 SHA256 哈希值
 */
export function computeHash(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}
```

### 7.2 辅助函数保留

保留现有的解析函数（已实现）：
- `parseKnowledgeMetadata(metadata: Metadata): IKnowledgeMate`
- `parseSliceMetadata(metadata: Metadata, content: string, distance: number): IKnowledgeMateSlice`

需要调整以适配 LanceDB 的数据格式。

## 8. 文件结构

```
packages/rag/
├── src/
│   ├── KnowledgeManager.ts         # 主实现类
│   ├── utils/
│   │   ├── RecursiveTextSplitter.ts  # 文本分割器
│   │   └── hash.ts                   # 哈希工具函数
│   ├── errors/
│   │   └── KnowledgeErrors.ts        # 自定义错误类型
│   └── index.ts                      # 导出入口
├── package.json
├── tsconfig.json
└── README.MD
```

## 9. 测试策略

### 9.1 单元测试

- 测试 `RecursiveTextSplitter` 的各种分割场景
- 测试哈希计算的一致性
- 测试错误类型的正确抛出

### 9.2 集成测试

- 测试完整的知识库增删改查流程
- 测试智能更新的差异检测逻辑
- 测试向量检索的准确性和置信度计算

### 9.3 性能测试

- 测试大文档（10000+ 字符）的切割和向量化性能
- 测试大量知识库（100+）的检索性能
- 测试并发操作的安全性

## 10. 实施计划

### 阶段 1：基础设施
1. 更新 `KnowledgeRagConfig` 接口
2. 实现 `RecursiveTextSplitter`
3. 实现哈希工具函数
4. 定义自定义错误类型

### 阶段 2：核心实现
1. 实现 KnowledgeManager 的初始化逻辑
2. 实现 `addKnowledge` 方法
3. 实现 `listKnowledge` 和 `getKnowledge` 方法
4. 实现 `deleteKnowledge` 方法

### 阶段 3：高级功能
1. 实现 `queryKnowledges` 向量检索
2. 实现 `updateKnowledge` 智能差异更新
3. 优化性能和错误处理

### 阶段 4：测试与优化
1. 编写单元测试
2. 编写集成测试
3. 性能调优
4. 文档完善

## 11. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| LanceDB API 不稳定 | 高 | 使用稳定版本，做好错误处理 |
| 向量化服务不可用 | 高 | 提前验证依赖注入，清晰错误提示 |
| 大文档性能问题 | 中 | 分批处理，异步操作 |
| 哈希冲突 | 低 | 使用 SHA256，冲突概率极低 |
| 数据迁移问题 | 中 | 提供迁移脚本或工具 |

## 12. 后续优化方向

1. **增量索引**：支持增量添加切片而不重建整个索引
2. **混合检索**：结合关键词和向量检索
3. **多模态支持**：支持图片、表格等非文本内容
4. **分布式存储**：支持远程 LanceDB 部署
5. **缓存优化**：缓存频繁查询的向量结果

## 13. 总结

本设计采用双表架构和智能差异更新策略，在保证功能完整性的同时优化了性能和存储效率。通过纯 TypeScript 实现核心功能，移除了外部重依赖，提升了系统的可维护性和可控性。LanceDB 作为本地向量数据库，提供了高效的向量检索能力，满足知识库管理系统的需求。
