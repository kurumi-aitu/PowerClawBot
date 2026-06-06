# 变更日志

本文档记录项目的重要变更。

## [0.1.0] - 2026-04-01

### 新增

#### 项目配置
- ✅ 添加完整的 `pyproject.toml` 配置文件
  - 项目元数据（名称、版本、描述、作者）
  - 依赖管理（使用 dependency-groups 新格式）
  - 开发依赖配置（pytest, black, ruff）
  - 构建系统配置（hatchling）
  - 工具配置（black, ruff, pytest）

- ✅ 生成 `uv.lock` 锁文件
  - 锁定 190 个包的精确版本
  - 确保跨环境一致性
  - 支持清华大学 PyPI 镜像

#### 开发工具
- ✅ 添加 `.python-version` 文件（推荐 Python 3.11）
- ✅ 添加 `.gitignore` 文件（忽略缓存、虚拟环境等）
- ✅ 添加 `Makefile`（Linux/macOS 快捷命令）
- ✅ 添加 `run.ps1` PowerShell 脚本（Windows 快捷命令）

#### 文档
- ✅ 添加 `QUICKSTART.md`（快速入门指南）
  - 环境准备说明
  - 安装和运行步骤
  - 测试示例
  - 常用命令参考
  - 故障排查指南
  - 开发工作流

- ✅ 添加 `CHANGELOG.md`（变更日志）

### 改进

#### 依赖管理
- 🔧 使用 `dependency-groups` 替代已弃用的 `tool.uv.dev-dependencies`
- 🔧 添加 `oslash>=0.6.3` 依赖（JSON-RPC 需要）
- 🔧 配置 PyPI 镜像源以加速国内下载
- 🔧 添加项目分类标签和关键词

#### 代码质量
- 🔧 配置 Black 代码格式化工具（行长度 100）
- 🔧 配置 Ruff 代码检查工具
- 🔧 配置 Pytest 测试框架
- 🔧 支持 Python 3.8-3.12 多版本

### 兼容性

- Python 3.8+ （推荐 3.11+）
- 支持 Windows、Linux、macOS
- 使用 uv 0.10+ 包管理器

## 快速命令

### 新增的快捷命令

**Windows (PowerShell):**
```powershell
.\run.ps1 install   # 安装依赖
.\run.ps1 dev       # 安装开发依赖
.\run.ps1 test      # 运行测试
.\run.ps1 format    # 格式化代码
.\run.ps1 lint      # 代码检查
.\run.ps1 run       # 运行服务
.\run.ps1 clean     # 清理缓存
.\run.ps1 lock      # 更新锁文件
```

**Linux/macOS (Makefile):**
```bash
make install   # 安装依赖
make dev       # 安装开发依赖
make test      # 运行测试
make format    # 格式化代码
make lint      # 代码检查
make run       # 运行服务
make clean     # 清理缓存
make lock      # 更新锁文件
```

### 迁移指南

#### 从 pip/requirements.txt 迁移到 uv

**旧方式:**
```bash
pip install -r requirements.txt
python main.py
```

**新方式:**
```bash
uv sync
uv run python main.py
```

#### 优势
- ⚡ 更快的依赖解析和安装
- 🔒 自动生成和管理锁文件
- 🎯 更好的依赖冲突检测
- 📦 内置虚拟环境管理
- 🌍 跨平台一致性

## 依赖版本

### 核心依赖
- sentence-transformers >= 2.2.0
- openai >= 1.0.0
- transformers >= 4.30.0
- torch >= 2.0.0
- modelscope >= 1.9.0
- jsonrpcserver >= 5.0.0
- oslash >= 0.6.3
- numpy >= 1.24.0
- requests >= 2.28.0

### 开发依赖
- pytest >= 7.0.0
- pytest-asyncio >= 0.21.0
- black >= 23.0.0
- ruff >= 0.1.0

## 未来计划

### v0.2.0 (计划中)
- [ ] 添加批量嵌入 API
- [ ] 添加嵌入缓存功能
- [ ] 添加更多测试用例
- [ ] 性能优化
- [ ] 添加监控和指标收集

### v0.3.0 (计划中)
- [ ] 支持更多嵌入模型
- [ ] 添加模型自动选择
- [ ] 添加 Docker 支持
- [ ] 添加 API 文档（OpenAPI）

## 反馈与贡献

如有问题或建议，欢迎提交 Issue 或 Pull Request。

## 许可证

ISC
