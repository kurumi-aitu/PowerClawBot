# @xyxandwxx/embed 使用指南

本包提供了文本向量转换和文档切割功能，用于实现 RAG（检索增强生成）系统。

## 功能特性

1. **文本向量转换 (TextEmbedding)**
   - 通过 JSON-RPC 协议调用 Python 后端
   - 支持多种嵌入模型（OpenAI, Local, HuggingFace, ModelScope）
   - 支持单个和批量文本向量化
   - 自动管理 Python 子进程生命周期

2. **文档数据切割 (ChunkSplice)**
   - 智能文本切割，支持多种分隔符
   - 可配置块大小和重叠度
   - 递归切割策略，优先使用段落、句子等自然边界
   - 支持中英文混合文本

## 安装

```bash
pnpm install @xyxandwxx/embed
```

## 快速开始

### 1. 文档切割

```typescript
import { ChunkSplice } from '@xyxandwxx/embed';

// 创建切割器
const splitter = new ChunkSplice({
    chunkSize: 1000,        // 每个块最大 1000 字符
    chunkOverlap: 200       // 块之间重叠 200 字符
});

// 切割文档
const document = '这是一个很长的文档...';
const chunks = splitter.split(document);

console.log(`切割成 ${chunks.length} 个块`);
chunks.forEach((chunk, index) => {
    console.log(`块 ${index + 1}: ${chunk.substring(0, 50)}...`);
});
```

### 2. 文本向量转换

```typescript
import { TextEmbedding } from '@xyxandwxx/embed';
import { PowerClawConfig } from '@xyxandwxx/common';
import path from 'path';

// 配置
const config = new PowerClawConfig(undefined);
config.knowledgeRagConfig = {
    chromaUrl: 'http://localhost:8000',
    embeddingMode: 'local',
    modelName: 'all-MiniLM-L6-v2',
    openaiApiKey: '',
    stdioConfig: {
        runAs: 'python',
        args: [],
        executePath: path.join(__dirname, '../python/main.py'),
        PATH: '/path/to/python.exe'  // Python 解释器路径
    }
};

// 创建实例
const embedding = new TextEmbedding(config);

// 单个文本向量化
const text = '这是一个测试文本';
const vector = await embedding.embed(text);
console.log(`向量维度: ${vector.length}`);

// 批量向量化
const texts = ['文本1', '文本2', '文本3'];
const vectors = await embedding.embeds(texts);

// 清理资源
embedding.destroy();
```

### 3. 组合使用

```typescript
import { TextEmbedding, ChunkSplice } from '@xyxandwxx/embed';
import { PowerClawConfig } from '@xyxandwxx/common';

// 创建切割器
const splitter = new ChunkSplice({
    chunkSize: 500,
    chunkOverlap: 100
});

// 创建向量转换器
const config = new PowerClawConfig(undefined);
// ... 配置省略
const embedding = new TextEmbedding(config);

// 处理长文档
const longDocument = '...很长的文档...';

// 1. 切割文档
const chunks = splitter.split(longDocument);

// 2. 向量化每个块
const vectors = await embedding.embeds(chunks);

// 3. 存储到向量数据库
for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const vector = vectors[i];
    // 存储 chunk 和 vector 到数据库...
}

// 清理
embedding.destroy();
```

## API 文档

### ChunkSplice

#### 构造函数

```typescript
constructor(config?: ChunkSpliceConfig)
```

配置选项：
- `chunkSize`: 每个块的最大字符数（默认: 1000）
- `chunkOverlap`: 块之间的重叠字符数（默认: 200）
- `separators`: 自定义分隔符优先级列表

#### 方法

##### split(text: string): string[]
切割文本为多个块。

##### splitBatch(texts: string[]): string[][]
批量切割多个文档。

##### estimateChunkCount(text: string): number
预估文本会被切割成多少个块。

##### getConfig(): ChunkSpliceConfig
获取当前配置。

### TextEmbedding

#### 构造函数

```typescript
constructor(config: PowerClawConfig)
```

需要在 `PowerClawConfig.knowledgeRagConfig` 中配置：
- `embeddingMode`: 嵌入模式（'local' | 'openai' | 'huggingface' | 'modelscope'）
- `modelName`: 模型名称
- `openaiApiKey`: OpenAI API Key（如果使用 OpenAI 模式）
- `stdioConfig`: Python 进程配置

#### 方法

##### embed(text: string): Promise<number[]>
将单个文本转换为向量。

##### embeds(texts: string[]): Promise<number[][]>
批量将多个文本转换为向量。

##### destroy(): void
清理资源，关闭 Python 子进程。

## Python 后端配置

文本向量转换需要 Python 后端支持。请确保：

1. Python 环境已安装（推荐 Python 3.11+）
2. 已安装依赖：
   ```bash
   cd packages/embed/python
   pip install -r requirements.txt
   ```
3. 在 `stdioConfig` 中正确配置 Python 解释器路径

## 嵌入模式说明

### local 模式
使用本地 sentence-transformers 模型，无需 API Key。

推荐模型：
- `all-MiniLM-L6-v2`: 384维，快速
- `paraphrase-multilingual-MiniLM-L12-v2`: 384维，多语言
- `all-mpnet-base-v2`: 768维，高质量

### openai 模式
使用 OpenAI API，需要有效的 API Key。

支持模型：
- `text-embedding-ada-002`: 1536维
- `text-embedding-3-small`: 1536维
- `text-embedding-3-large`: 3072维

### huggingface 模式
使用 Hugging Face 上的模型。

示例：
- `bert-base-chinese`: 中文 BERT
- `sentence-transformers/all-MiniLM-L6-v2`

### modelscope 模式
使用魔搭社区的模型。

示例：
- `damo/nlp_corom_sentence-embedding_chinese-base`

## 性能建议

1. **合理设置块大小**: 根据模型的最大输入长度设置 `chunkSize`
2. **重叠策略**: 设置 `chunkOverlap` 保证信息连贯性，通常为 `chunkSize` 的 10-20%
3. **批量处理**: 使用 `embeds()` 批量处理文本，而不是循环调用 `embed()`
4. **资源管理**: 使用完毕后调用 `destroy()` 清理资源
5. **错误处理**: 使用 try-catch 捕获异常

## 错误处理

```typescript
try {
    const embedding = new TextEmbedding(config);
    const vector = await embedding.embed(text);
    // 使用 vector...
} catch (error) {
    if (error.message.includes('timeout')) {
        console.error('请求超时，可能是模型加载时间过长');
    } else if (error.message.includes('Python process')) {
        console.error('Python 进程异常:', error);
    } else {
        console.error('未知错误:', error);
    }
}
```

## 示例代码

完整示例请查看 `examples/example.ts`。

运行示例：
```bash
cd packages/embed
pnpm run dev
```

## 许可证

ISC
