# 快速开始演示

## 1. 启动服务

### 本地模式（推荐用于测试）

```bash
cd packages/rag/python
.venv/Scripts/python.exe main.py --embedding-mode local --model-name all-MiniLM-L6-v2
```

首次运行会自动下载模型（约 90MB），大约需要 1-2 分钟。

### 指定缓存目录（可选）

默认情况下，所有下载的模型和日志文件会保存在 `packages/rag/python/.cache` 目录。你可以通过 `--root-dir` 参数自定义存储位置：

```bash
# 使用自定义缓存目录
.venv/Scripts/python.exe main.py --embedding-mode local --root-dir /path/to/cache

# Windows 示例
.venv/Scripts/python.exe main.py --embedding-mode local --root-dir "C:\ai-cache"

# 相对路径示例
.venv/Scripts/python.exe main.py --embedding-mode local --root-dir "./my-models"
```

**优势：**
- 统一管理所有模型和缓存文件
- 便于备份和迁移
- 可以多个项目共享同一个缓存目录

## 2. 发送请求

### 方法 1: 使用 Python 脚本

创建 `test_client.py`:

```python
import subprocess
import json

# 启动服务
process = subprocess.Popen(
    [".venv/Scripts/python.exe", "main.py", "--embedding-mode", "local"],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    text=True
)

# 发送请求
request = {
    "jsonrpc": "2.0",
    "method": "embed",
    "params": {"text": "你好，世界！"},
    "id": 1
}

process.stdin.write(json.dumps(request) + "\n")
process.stdin.flush()

# 读取响应
response = json.loads(process.stdout.readline())
print(f"向量维度: {len(response['result']['embedding'])}")
print(f"前5个值: {response['result']['embedding'][:5]}")

# 关闭
process.terminate()
```

### 方法 2: 命令行测试（Linux/Mac）

```bash
echo '{"jsonrpc":"2.0","method":"embed","params":{"text":"hello"},"id":1}' | \
  python main.py --embedding-mode local
```

### 方法 3: 使用 Node.js（RAG 系统集成）

```typescript
import { LocalPythonStdioEmbeddingsQuery } from '@/impls/LocalPythonStdioEmbeddingsQuery';
import { KnowledgeRagConfig } from '@xyxandwxx/common';

const config: KnowledgeRagConfig = {
    chromaUrl: 'http://localhost:8000',
    embeddingMode: 'local',
    modelName: 'all-MiniLM-L6-v2',
    openaiApiKey: '',
    stdioConfig: {
        runAs: 'python',
        args: [],
        executePath: './packages/rag/python/main.py',
        PATH: './packages/rag/python/.venv/Scripts/python.exe'
    }
};

const embeddings = new LocalPythonStdioEmbeddingsQuery(config);
const vector = await embeddings.embedQuery("测试文本");
console.log(`向量维度: ${vector.length}`);
```

## 3. 多种嵌入模式

### OpenAI 模式

```bash
python main.py --embedding-mode openai --api-key sk-YOUR_KEY --root-dir ./cache
```

请求示例：
```json
{"jsonrpc":"2.0","method":"embed","params":{"text":"AI technology"},"id":1}
```

### Hugging Face 模式

```bash
python main.py --embedding-mode huggingface --model-name bert-base-chinese --root-dir ./cache
```

### ModelScope 模式（中文优化）

```bash
python main.py --embedding-mode modelscope --model-name damo/nlp_corom_sentence-embedding_chinese-base --root-dir ./cache
```

## 4. 性能对比

| 模式 | 模型 | 维度 | 速度 | 适用场景 |
|------|------|------|------|---------|
| local | all-MiniLM-L6-v2 | 384 | 快 | 英文、开发测试 |
| local | paraphrase-multilingual | 384 | 中等 | 多语言 |
| openai | text-embedding-ada-002 | 1536 | 快 | 生产环境、高质量 |
| huggingface | bert-base-chinese | 768 | 中等 | 中文、自托管 |
| modelscope | nlp_corom | 768 | 中等 | 中文、国内网络 |

## 5. 常见问题

### Q: 首次启动很慢？
A: 正在下载模型。默认下载到 `.cache` 目录（可通过 `--root-dir` 自定义），只需下载一次。

### Q: 模型文件保存在哪里？
A:
- 未指定 `--root-dir`：保存在 `packages/rag/python/.cache` 目录
- 指定了 `--root-dir`：保存在你指定的目录中
- 日志文件也会保存在同一根目录下

### Q: 如何共享缓存，避免重复下载？
A: 在所有启动命令中使用相同的 `--root-dir` 路径：
```bash
# 多个项目共享缓存
--root-dir /shared/ai-models
```

### Q: 如何加速？
A: 使用 GPU 版本的 PyTorch：
```bash
pip install torch --index-url https://download.pytorch.org/whl/cu118
```

### Q: OpenAI 模式报错？
A: 检查 API Key 是否正确，账户是否有余额。

### Q: Hugging Face 下载失败？
A: 设置镜像：
```bash
export HF_ENDPOINT=https://hf-mirror.com
```

### Q: 如何清理缓存？
A: 直接删除 root-dir 目录：
```bash
# 删除默认缓存
rm -rf packages/rag/python/.cache

# 删除自定义缓存
rm -rf /path/to/your/cache
```

## 6. 日志查看

日志文件位置取决于 `--root-dir` 设置：

```bash
# 默认位置（未指定 --root-dir）
tail -n 20 .cache/embedding_service.log

# 自定义位置
tail -n 20 /path/to/cache/embedding_service.log

# 实时查看日志
tail -f .cache/embedding_service.log
```

日志文件名可通过 `--log-file` 参数自定义：
```bash
python main.py --embedding-mode local --log-file my-service.log --root-dir ./cache
# 日志将保存为 ./cache/my-service.log
```

## 7. 进阶用法

### 批量处理

```python
texts = ["文本1", "文本2", "文本3"]
embeddings = []

for i, text in enumerate(texts):
    request = {
        "jsonrpc": "2.0",
        "method": "embed",
        "params": {"text": text},
        "id": i
    }
    process.stdin.write(json.dumps(request) + "\n")
    process.stdin.flush()
    response = json.loads(process.stdout.readline())
    embeddings.append(response["result"]["embedding"])

print(f"生成了 {len(embeddings)} 个向量")
```

### 向量相似度计算

```python
from vector import cosine_similarity

# 生成两个向量
v1 = [...]  # 文本1的向量
v2 = [...]  # 文本2的向量

# 计算相似度
similarity = cosine_similarity(v1, v2)
print(f"相似度: {similarity:.4f}")  # 值越接近1越相似
```

## 8. 生产部署建议

1. **使用进程管理器**（如 PM2、supervisord）
2. **配置日志轮转**避免日志文件过大
3. **监控服务健康**（进程存活、响应时间）
4. **使用 GPU**加速（如果有大量请求）
5. **考虑批量接口**减少启动开销
6. **缓存常见查询**提高响应速度
7. **指定固定的 root-dir**便于备份和管理
   ```bash
   # 生产环境示例
   python main.py \
     --embedding-mode local \
     --model-name all-MiniLM-L6-v2 \
     --root-dir /var/lib/embedding-service \
     --log-level WARNING
   ```

## 9. 与其他系统集成

### 与 Chroma 集成

本服务已集成到 `@xyxandwxx/rag` 包中，通过 `KnowledgeManager` 自动调用。

### 独立使用

也可以作为独立的嵌入服务，为任何需要文本向量化的系统提供服务。

## 10. 故障排查

### 服务无响应
1. 检查进程是否存活：`ps aux | grep main.py`
2. 查看日志（注意检查 root-dir 位置）：
   ```bash
   # 默认位置
   tail .cache/embedding_service.log
   # 或自定义位置
   tail /your/root/dir/embedding_service.log
   ```
3. 检查模型是否下载完整（在 root-dir 中查找）

### 磁盘空间不足
1. 检查 root-dir 所在磁盘的可用空间
2. 模型文件可能较大（几百MB到几GB）
3. 考虑将 root-dir 指向空间更大的磁盘

### 内存不足
1. 使用更小的模型（如 all-MiniLM-L6-v2）
2. 增加系统交换空间
3. 使用 GPU 模式释放 CPU 内存

### 编码错误
1. 确保文本使用 UTF-8 编码
2. Windows 用户注意控制台编码设置

### 权限错误
1. 确保对 root-dir 有读写权限
2. Linux/Mac 可能需要：`chmod 755 /path/to/root-dir`

## 支持

如有问题，请查看：
- README.MD - 完整文档
- embedding_service.log - 服务日志
- GitHub Issues - 提交问题
