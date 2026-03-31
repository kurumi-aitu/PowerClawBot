# Modelscope 使用说明

## 重要提示

`ModelscopeEmbed` 类目前存在限制，因为 Modelscope 上的大多数模型**没有提供 ONNX 格式**，而 `@xenova/transformers` 库只能加载 ONNX 模型。

## 当前状态

### ✅ 已实现的功能
- Modelscope API 路径配置
- 缓存目录设置
- 量化/非量化模型切换

### ❌ 当前限制
- Modelscope 上的原生中文模型（如 `damo/nlp_corom_sentence-embedding_chinese-base`）未提供 ONNX 格式
- Transformers.js 无法直接加载 PyTorch/TensorFlow 格式的模型

## 解决方案

### 方案1：使用 HuggingFace 已转换模型（推荐）

```typescript
import { HuggingFaceEmbed } from "@xyxandwxx/embed";

// 使用 HuggingFace 上已转换好的 ONNX 模型
const embed = new HuggingFaceEmbed({
    model: "Xenova/all-MiniLM-L6-v2",  // 英文模型
    // 或
    // model: "Xenova/multilingual-e5-small", // 多语言模型，支持中文
    quantized: true,
});

const vector = await embed.embed("测试文本");
```

### 方案2：手动转换 Modelscope 模型为 ONNX

如果你需要使用特定的 Modelscope 模型，可以先将其转换为 ONNX 格式：

```bash
# 安装转换工具
pip install transformers optimum onnx onnxruntime

# 转换模型
python -m optimum.exporters.onnx --model damo/nlp_corom_sentence-embedding_chinese-base ./onnx-model
```

然后使用本地路径加载：

```typescript
const embed = new HuggingFaceEmbed({
    model: "file:///path/to/onnx-model",
    cacheDir: "./cache",
});
```

### 方案3：使用 OpenAI API

如果需要高质量的中文嵌入，推荐使用 OpenAI API：

```typescript
import { OpenAIEmbed } from "@xyxandwxx/embed";

const embed = new OpenAIEmbed({
    apiKey: process.env.OPENAI_API_KEY,
    model: "text-embedding-3-small", // 或 text-embedding-3-large
});

const vector = await embed.embed("测试文本");
```

## 支持中文的推荐模型

### HuggingFace 上的 ONNX 中文模型
- `Xenova/multilingual-e5-small` - 多语言，包含中文
- `Xenova/multilingual-e5-base`
- `Xenova/multilingual-e5-large`

### OpenAI 模型（API）
- `text-embedding-3-small` - 高性价比
- `text-embedding-3-large` - 最高质量

## 未来改进

为了完整支持 Modelscope，需要：

1. **模型转换服务**：提供自动转换 Modelscope 模型到 ONNX 的工具
2. **ONNX 模型镜像**：在 Modelscope 上托管已转换的 ONNX 版本
3. **本地转换集成**：在 `ModelscopeEmbed` 中集成自动转换功能

## 参考链接

- [Transformers.js 文档](https://huggingface.co/docs/transformers.js)
- [ONNX 模型转换指南](https://huggingface.co/docs/optimum/exporters/onnx/usage_guides/export_a_model)
- [Modelscope 模型仓库](https://modelscope.cn/models)
