# HuggingFaceEmbed - 本地文本嵌入

使用 Hugging Face 模型在本地进行文本嵌入的实现。

## 特性

- ✅ **完全本地运行**：模型下载到本地，无需 API 密钥
- ✅ **自动下载**：首次使用时自动下载模型并缓存
- ✅ **量化支持**：默认使用量化模型，体积小速度快
- ✅ **懒加载**：只在首次调用时才初始化模型
- ✅ **批量处理**：支持单个和批量文本嵌入

## 安装依赖

```bash
pnpm install @xenova/transformers
```

## 使用方法

### 基本使用

```typescript
import { HuggingFaceEmbed } from "./HuggingFaceEmbed";

const embedder = new HuggingFaceEmbed();

// 单个文本
const embedding = await embedder.embed("Hello world");
console.log(embedding.length); // 384 (默认模型维度)

// 批量文本
const embeddings = await embedder.embeds([
    "First text",
    "Second text",
    "Third text"
]);
```

### 自定义配置

```typescript
const embedder = new HuggingFaceEmbed({
    // 使用不同的模型
    model: "Xenova/paraphrase-multilingual-MiniLM-L12-v2",

    // 禁用量化（更精确但更慢）
    quantized: false,

    // 自定义缓存目录
    cacheDir: "./my-models-cache"
});
```

### 资源清理

```typescript
// 使用完毕后清理资源
await embedder.dispose();
```

## 推荐模型

### 英文模型
- **Xenova/all-MiniLM-L6-v2**（默认）
  - 维度：384
  - 速度快，适合大多数场景

- **Xenova/all-mpnet-base-v2**
  - 维度：768
  - 更高精度，速度稍慢

### 多语言模型
- **Xenova/paraphrase-multilingual-MiniLM-L12-v2**
  - 维度：384
  - 支持50+种语言，包括中文

- **Xenova/multilingual-e5-small**
  - 维度：384
  - 优秀的多语言支持

## 工作原理

1. **模型下载**：首次运行时从 Hugging Face Hub 下载 ONNX 格式模型
2. **缓存**：模型会被缓存到本地（默认在 `~/.cache/huggingface`）
3. **推理**：使用 Transformers.js 在 Node.js 中直接运行模型
4. **池化**：自动进行平均池化和归一化

## 性能考虑

- **首次运行**：需要下载模型（~30-100MB），可能需要几分钟
- **后续运行**：直接使用缓存模型，速度很快
- **量化模型**：推荐使用（默认），体积小速度快，精度损失很小
- **批量处理**：当前实现是串行处理，大批量时可能需要优化

## 与 OpenAI Embed 对比

| 特性 | HuggingFaceEmbed | OpenAIEmbed |
|------|------------------|-------------|
| 运行环境 | 完全本地 | 需要联网 |
| 成本 | 免费 | 按使用量收费 |
| 隐私 | 数据不离开本地 | 数据发送到 OpenAI |
| 速度 | 中等（首次慢） | 快 |
| 精度 | 取决于模型 | 通常较高 |
| 模型选择 | 灵活自由 | 固定选项 |

## 故障排除

### 模型下载失败
如果网络不稳定，可以：
1. 手动下载模型到缓存目录
2. 使用镜像源
3. 设置更长的超时时间

### 内存不足
- 使用量化模型（`quantized: true`）
- 使用更小的模型（如 MiniLM 系列）
- 减少批量大小

### Node.js 版本要求
需要 Node.js >= 18
