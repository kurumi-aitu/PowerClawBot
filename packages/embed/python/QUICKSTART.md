# 快速入门指南

本文档帮助你快速设置和运行 Python 文本向量映射服务。

## 前置要求

- Python 3.8+ (推荐 3.11+)
- [uv](https://github.com/astral-sh/uv) 包管理器

### 安装 uv

```bash
# Windows (PowerShell)
powershell -c "irm https://astral.sh/uv/install.ps1 | iex"

# macOS/Linux
curl -LsSf https://astral.sh/uv/install.sh | sh
```

## 快速开始

### 1. 安装依赖

使用 uv 安装项目依赖（会自动读取 uv.lock）：

```bash
uv sync
```

这会：

- 自动创建虚拟环境（`.venv/`）
- 安装所有项目依赖
- 锁定依赖版本确保一致性

### 2. 安装开发依赖（可选）

如果你需要运行测试或格式化代码：

```bash
uv sync --all-extras
```

### 3. 运行服务

#### 方式 1: 使用 uv run

```bash
# 本地模式（sentence-transformers）
uv run python main.py --embedding-mode local --model-name all-MiniLM-L6-v2

# OpenAI 模式
uv run python main.py --embedding-mode openai --api-key YOUR_API_KEY

# ModelScope 模式
uv run python main.py --embedding-mode modelscope --model-name damo/nlp_corom_sentence-embedding_chinese-base
```

#### 方式 2: 使用 PowerShell 脚本（Windows）

```powershell
# 查看所有命令
.\run.ps1 help

# 安装依赖
.\run.ps1 install

# 运行服务
.\run.ps1 run
```

#### 方式 3: 使用 Makefile（Linux/macOS）

```bash
# 查看所有命令
make help

# 安装依赖
make install

# 运行服务
make run
```

#### 方式 4: 激活虚拟环境后直接运行

```bash
# Windows
.venv\Scripts\activate

# Linux/macOS
source .venv/bin/activate

# 运行
python main.py --embedding-mode local
```

## 测试服务

### 使用 echo 测试

```bash
# Windows PowerShell
echo '{"jsonrpc":"2.0","method":"embed","params":{"text":"测试文本"},"id":1}' | uv run python main.py --embedding-mode local

# Linux/macOS
echo '{"jsonrpc":"2.0","method":"embed","params":{"text":"测试文本"},"id":1}' | uv run python main.py --embedding-mode local
```

### 使用 Python 脚本测试

```python
import subprocess
import json

# 启动服务
process = subprocess.Popen(
    ["uv", "run", "python", "main.py", "--embedding-mode", "local"],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
    text=True
)

# 发送请求
request = {
    "jsonrpc": "2.0",
    "method": "embed",
    "params": {"text": "这是测试文本"},
    "id": 1
}

process.stdin.write(json.dumps(request) + "\n")
process.stdin.flush()

# 读取响应
response = process.stdout.readline()
result = json.loads(response)

print(f"向量维度: {len(result['result']['embedding'])}")

# 关闭
process.stdin.close()
process.terminate()
```

## 常用命令

### 使用 PowerShell 脚本（Windows）

```powershell
.\run.ps1 install    # 安装依赖
.\run.ps1 dev        # 安装开发依赖
.\run.ps1 test       # 运行测试
.\run.ps1 format     # 格式化代码
.\run.ps1 lint       # 代码检查
.\run.ps1 clean      # 清理缓存
.\run.ps1 lock       # 更新 uv.lock
.\run.ps1 check      # 查看依赖树
```

### 使用 Makefile（Linux/macOS）

```bash
make install    # 安装依赖
make dev        # 安装开发依赖
make test       # 运行测试
make format     # 格式化代码
make lint       # 代码检查
make clean      # 清理缓存
make lock       # 更新 uv.lock
make check      # 查看依赖树
```

### 直接使用 uv

```bash
uv sync              # 安装依赖
uv sync --all-extras # 安装所有额外依赖
uv run pytest        # 运行测试
uv run black .       # 格式化代码
uv run ruff check .  # 代码检查
uv lock              # 更新锁文件
uv lock --upgrade    # 升级所有依赖
uv tree              # 查看依赖树
uv pip list          # 查看已安装包
```

## 配置说明

### 命令行参数

| 参数                 | 说明                                           | 默认值                |
| -------------------- | ---------------------------------------------- | --------------------- |
| `--embedding-mode` | 嵌入模式 (local/openai/huggingface/modelscope) | local                 |
| `--model-name`     | 模型名称                                       | all-MiniLM-L6-v2      |
| `--api-key`        | API 密钥（OpenAI 等）                          | -                     |
| `--log-level`      | 日志级别 (DEBUG/INFO/WARNING/ERROR/CRITICAL)   | INFO                  |
| `--log-file`       | 日志文件路径                                   | embedding_service.log |
| `--root-dir`       | 根目录（缓存和日志）                           | .cache                |

### 环境变量

```bash
# 设置 OpenAI API Key
export OPENAI_API_KEY="sk-..."

# 设置 Hugging Face 镜像（国内加速）
export HF_ENDPOINT="https://hf-mirror.com"

# 设置 PyPI 镜像（国内加速）
export UV_INDEX_URL="https://pypi.tuna.tsinghua.edu.cn/simple"
```

## 依赖管理

### 添加新依赖

编辑 `pyproject.toml`：

```toml
dependencies = [
    "sentence-transformers>=2.2.0",
    "your-new-package>=1.0.0",  # 添加这行
]
```

然后更新锁文件：

```bash
uv lock
uv sync
```

### 更新依赖

```bash
# 更新所有依赖到最新版本
uv lock --upgrade

# 更新特定包
uv lock --upgrade-package package-name

# 同步到虚拟环境
uv sync
```

### 查看依赖

```bash
# 查看依赖树
uv tree

# 查看已安装包
uv pip list

# 查看过时的包
uv pip list --outdated
```

## 故障排查

### 问题 1: uv 命令未找到

**解决方案**：

```bash
# 重新安装 uv
curl -LsSf https://astral.sh/uv/install.sh | sh

# 或者使用 pip 安装
pip install uv
```

### 问题 2: 虚拟环境未激活

uv 会自动管理虚拟环境，无需手动激活。直接使用 `uv run` 即可。

### 问题 3: 依赖安装失败

**解决方案**：

```bash
# 清理缓存
uv cache clean

# 使用国内镜像
uv sync --index-url https://pypi.tuna.tsinghua.edu.cn/simple
```

### 问题 4: 模型下载失败

**解决方案**：

```bash
# 设置 Hugging Face 镜像
export HF_ENDPOINT="https://hf-mirror.com"

# 或在 Python 代码中设置
os.environ['HF_ENDPOINT'] = 'https://hf-mirror.com'
```

## 开发工作流

### 1. 克隆项目

```bash
git clone <repo-url>
cd packages/embed/python
```

### 2. 安装依赖

```bash
uv sync --all-extras
```

### 3. 开发代码

编辑源码...

### 4. 格式化和检查

```bash
uv run black .
uv run ruff check --fix .
```

### 5. 运行测试

```bash
uv run pytest
```

### 6. 添加新依赖

编辑 `pyproject.toml`，然后：

```bash
uv lock
uv sync
```

### 7. 提交代码

```bash
git add .
git commit -m "your message"
git push
```

## 性能优化

### 使用 GPU 加速

安装 CUDA 版本的 PyTorch：

```bash
# 添加到 pyproject.toml
dependencies = [
    "torch>=2.0.0; sys_platform == 'linux'",
    # Windows/macOS 使用 CPU 版本
]

# 或直接安装
uv pip install torch --index-url https://download.pytorch.org/whl/cu118
```

### 模型缓存

模型会自动缓存到 `--root-dir` 指定的目录（默认 `.cache/`）。首次运行会下载模型，后续运行会使用缓存。

## 与 Node.js 集成

参考 `packages/embed/USAGE.md` 了解如何在 Node.js 项目中使用此服务。

## 更多信息

- 完整文档: `README.MD`
- API 文档: `README.MD` 中的 "JSON-RPC API" 部分
- 示例代码: `packages/embed/examples/example.ts`
- 项目配置: `pyproject.toml`
- 依赖锁定: `uv.lock`

## 许可证

ISC
