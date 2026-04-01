# Python 文本向量映射服务

基于 Python 实现的文本向量映射服务，提供 JSON-RPC 接口，支持多种向量化模型。

## 技术栈

1. Python 3.11+
2. OpenAI API
3. Transformers (Hugging Face)
4. Sentence Transformers
5. ModelScope (魔搭社区)

## 功能特性

1. 从本地路径、魔搭社区、Hugging Face、OpenAI 来搭建一个文本向量映射
2. 提供一个 stdio 的接口来提供输入文本返回向量
3. 基于 JSON-RPC 的接口协议
4. 只进行文本到向量映射的功能
5. 支持多种模型下载源（本地缓存、Hugging Face Hub、ModelScope）
6. 模块化设计，易于扩展和维护
7. 完善的错误处理和日志记录
8. 支持批量文本向量化（通过多次调用 embed 方法）

## 架构设计

```
main.py                    # 入口文件：参数解析、服务启动
├── embedding.py           # 嵌入提供者抽象和实现
│   ├── EmbeddingProvider (ABC)
│   ├── LocalEmbedding
│   ├── OpenAIEmbedding
│   ├── HuggingFaceEmbedding
│   └── ModelScopeEmbedding
├── vector.py             # 向量工具函数
│   ├── normalize_vector
│   ├── cosine_similarity
│   ├── validate_embedding
│   ├── euclidean_distance
│   └── dot_product
└── jsonrpc_server.py     # JSON-RPC 服务封装
    ├── EmbeddingService
    └── start_stdio_server
```

## 安装指南

### 1. 环境要求

- Python 3.11 或更高版本
- pip 或 uv（推荐使用 uv）

### 2. 安装依赖

使用 pip：
```bash
cd packages/rag/python
pip install -r requirements.txt
```

使用 uv（推荐）：
```bash
cd packages/rag/python
uv pip install -r requirements.txt
```

### 3. 模型下载

根据不同的嵌入模式，可能需要预先下载模型：

**本地模式（local）**：
```bash
# 第一次运行时会自动下载模型到 ~/.cache/huggingface/
python main.py --embedding-mode local --model-name all-MiniLM-L6-v2
```

**Hugging Face 模式（huggingface）**：
```bash
# 确保有网络连接，首次运行会下载模型
python main.py --embedding-mode huggingface --model-name bert-base-chinese
```

**ModelScope 模式（modelscope）**：
```bash
# 安装 modelscope
pip install modelscope

# 运行服务
python main.py --embedding-mode modelscope --model-name damo/nlp_corom_sentence-embedding_chinese-base
```

**OpenAI 模式（openai）**：
```bash
# 需要有效的 OpenAI API Key
python main.py --embedding-mode openai --api-key YOUR_API_KEY
```

## 使用说明

### 启动参数

```bash
python main.py [OPTIONS]

选项:
  --embedding-mode {local,openai,huggingface,modelscope}
                        嵌入模式（默认: local）
  --model-name MODEL    模型名称（默认: all-MiniLM-L6-v2）
  --api-key KEY         API 密钥（用于 OpenAI 等服务）
  --log-level {DEBUG,INFO,WARNING,ERROR,CRITICAL}
                        日志级别（默认: INFO）
  --log-file PATH       日志文件路径（默认: embedding_service.log）
```

### 启动示例

#### 1. 本地模式（sentence-transformers）

```bash
# 使用默认模型
python main.py --embedding-mode local

# 指定模型
python main.py --embedding-mode local --model-name all-MiniLM-L6-v2

# 使用更大的模型
python main.py --embedding-mode local --model-name paraphrase-multilingual-MiniLM-L12-v2
```

常用本地模型：
- `all-MiniLM-L6-v2`：384 维，英文，快速
- `paraphrase-multilingual-MiniLM-L12-v2`：384 维，多语言
- `all-mpnet-base-v2`：768 维，英文，高质量

#### 2. OpenAI 模式

```bash
# 使用默认 text-embedding-ada-002 模型
python main.py --embedding-mode openai --api-key sk-...

# 使用其他模型
python main.py --embedding-mode openai --model-name text-embedding-3-small --api-key sk-...
```

支持的 OpenAI 模型：
- `text-embedding-ada-002`：1536 维
- `text-embedding-3-small`：1536 维
- `text-embedding-3-large`：3072 维

#### 3. Hugging Face 模式

```bash
# 使用中文 BERT 模型
python main.py --embedding-mode huggingface --model-name bert-base-chinese

# 使用其他 Hugging Face 模型
python main.py --embedding-mode huggingface --model-name sentence-transformers/all-MiniLM-L6-v2
```

#### 4. ModelScope 模式

```bash
# 使用魔搭社区的中文嵌入模型
python main.py --embedding-mode modelscope --model-name damo/nlp_corom_sentence-embedding_chinese-base

# 使用其他魔搭模型
python main.py --embedding-mode modelscope --model-name damo/nlp_structbert_sentence-similarity_chinese-base
```

### JSON-RPC API

服务通过 stdin/stdout 提供 JSON-RPC 接口。

#### 请求格式

```json
{
  "jsonrpc": "2.0",
  "method": "embed",
  "params": {
    "text": "这是要转换为向量的文本"
  },
  "id": 1
}
```

#### 响应格式（成功）

```json
{
  "jsonrpc": "2.0",
  "result": {
    "embedding": [0.123, -0.456, 0.789, ...]
  },
  "id": 1
}
```

#### 响应格式（错误）

```json
{
  "jsonrpc": "2.0",
  "error": {
    "code": -32602,
    "message": "文本不能为空"
  },
  "id": 1
}
```

### 测试示例

使用 echo 和管道测试：

```bash
# Linux/macOS
echo '{"jsonrpc":"2.0","method":"embed","params":{"text":"测试文本"},"id":1}' | python main.py --embedding-mode local

# Windows (PowerShell)
'{"jsonrpc":"2.0","method":"embed","params":{"text":"测试文本"},"id":1}' | python main.py --embedding-mode local
```

使用 Python 脚本测试：

```python
import subprocess
import json

# 启动服务
process = subprocess.Popen(
    ["python", "main.py", "--embedding-mode", "local"],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
    text=True
)

# 发送请求
request = {
    "jsonrpc": "2.0",
    "method": "embed",
    "params": {"text": "测试文本"},
    "id": 1
}

process.stdin.write(json.dumps(request) + "\n")
process.stdin.flush()

# 读取响应
response = process.stdout.readline()
result = json.loads(response)

print(f"向量维度: {len(result['result']['embedding'])}")
print(f"向量前5个值: {result['result']['embedding'][:5]}")

# 关闭服务
process.stdin.close()
process.terminate()
```

## 与 Node.js 集成

本服务已集成到 Node.js RAG 系统中，通过 `LocalPythonStdioEmbeddingsQuery` 类调用。

配置示例（TypeScript）：

```typescript
import { KnowledgeManager } from './KnowledgeManager';
import { KnowledgeRagConfig } from '@xyxandwxx/common';
import path from 'path';

const config: KnowledgeRagConfig = {
    chromaUrl: 'http://localhost:8000',
    embeddingMode: 'local',
    modelName: 'all-MiniLM-L6-v2',
    openaiApiKey: '',
    stdioConfig: {
        runAs: 'python',
        args: [],
        executePath: path.join(__dirname, '../python/main.py'),
        PATH: 'F:\\workspace\\nodejs\\power-claw-bot\\packages\\rag\\python\\.venv\\Scripts\\python.exe'
    }
};

const knowledgeManager = new KnowledgeManager(config);
```

## 错误代码

| 代码 | 说明 |
|------|------|
| -32700 | JSON 解析错误 |
| -32600 | 无效的请求 |
| -32601 | 方法不存在 |
| -32602 | 无效的参数 |
| -32603 | 内部错误 |

## 性能优化建议

1. **模型选择**：根据需求选择合适大小的模型
   - 快速响应：使用小模型（all-MiniLM-L6-v2）
   - 高精度：使用大模型（all-mpnet-base-v2）

2. **批量处理**：如果需要处理大量文本，建议实现批量接口

3. **模型缓存**：本地模型会缓存到 `~/.cache/huggingface/`，首次运行较慢

4. **GPU 加速**：安装 CUDA 版本的 PyTorch 可显著提升性能
   ```bash
   pip install torch --index-url https://download.pytorch.org/whl/cu118
   ```

## 故障排查

### 1. 模型下载失败

**问题**：无法从 Hugging Face 下载模型

**解决方案**：
- 设置镜像：`export HF_ENDPOINT=https://hf-mirror.com`
- 或手动下载模型到 `~/.cache/huggingface/hub/`

### 2. OpenAI API 调用失败

**问题**：`openai.error.AuthenticationError`

**解决方案**：
- 检查 API Key 是否有效
- 确认账户有足够的余额

### 3. 内存不足

**问题**：加载大模型时内存溢出

**解决方案**：
- 使用更小的模型
- 增加系统交换空间
- 使用 GPU 模式

## 开发指南

### 添加新的嵌入提供者

1. 在 `embedding.py` 中创建新类，继承 `EmbeddingProvider`
2. 实现 `embed()` 和 `get_dimension()` 方法
3. 在 `create_embedding_provider()` 工厂函数中添加新模式

示例：

```python
class CustomEmbedding(EmbeddingProvider):
    def __init__(self, model_name: str, api_key: Optional[str] = None):
        super().__init__(model_name, api_key)
        # 初始化自定义模型

    def embed(self, text: str) -> List[float]:
        # 实现嵌入逻辑
        pass

    def get_dimension(self) -> int:
        # 返回向量维度
        pass
```

## 许可证

ISC

## 作者

xyxandwxx
