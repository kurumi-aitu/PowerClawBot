# Hook 模块构建脚本

## build.js

编译 `hookers/` 目录下的所有模块。根据模块类型自动选择编译方式。

### 模块类型

| 类型 | 说明 | 编译方式 |
|------|------|----------|
| `goPlugin` | Go 插件 | `go build -buildmode=plugin -o hook.so` |
| `grpc` | gRPC 服务 | `go build -o <name>` |
| `library` | 普通库 | `go build ./...` |

### 用法

```bash
# 编译所有模块
node scripts/hookers/build.js

# 只编译指定模块
node scripts/hookers/build.js --name=proto
node scripts/hookers/build.js --name=token_usage_grpc

# 编译多个指定模块
node scripts/hookers/build.js --name=proto --name=token_usage_grpc

# 指定输出目录
node scripts/hookers/build.js --output=publish/hooks

# 编译前清理旧产物
node scripts/hookers/build.js --clean

# 列出所有可用模块
node scripts/hookers/build.js --list
```

### 参数

| 参数 | 说明 |
|------|------|
| `--name=<name>` | 只编译指定名称的模块（可多次指定） |
| `--output=<dir>` | 输出目录（默认 `hooks/`） |
| `--clean` | 编译前清理输出目录中的旧产物 |
| `--list` | 列出所有可用的模块 |
| `--help, -h` | 显示帮助信息 |

### 错误处理

- 某个模块编译失败时**跳过**，继续编译其他模块
- 编译结束后汇总显示成功/失败数量和失败模块列表

### 环境要求

- Go 1.22+
- goPlugin 类型需要 Linux/macOS + CGO_ENABLED=1
- grpc/library 类型支持所有平台

### 模块目录结构

```
hookers/
├── proto/                # library 类型（共享类型定义）
│   └── go.mod
├── token_usage/          # goPlugin 类型
│   ├── go.mod
│   ├── main.go
│   └── hook.yaml
└── token_usage_grpc/     # grpc 类型
    ├── go.mod
    ├── main.go
    └── hook.yaml
```
