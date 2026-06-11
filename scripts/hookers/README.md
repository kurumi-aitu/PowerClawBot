# Hook 插件构建脚本

## build.js

编译 `hookers/` 目录下的 Go plugin 插件。

### 用法

```bash
# 编译所有插件
node scripts/hookers/build.js

# 只编译指定插件
node scripts/hookers/build.js --name=token_usage

# 指定输出目录
node scripts/hookers/build.js --output=publish/hooks

# 编译前清理旧产物
node scripts/hookers/build.js --clean

# 列出所有可用插件
node scripts/hookers/build.js --list
```

### 参数

| 参数 | 说明 |
|------|------|
| `--name=<name>` | 只编译指定名称的插件（可多次指定） |
| `--output=<dir>` | 输出目录（默认 `hooks/`） |
| `--clean` | 编译前清理输出目录中的旧 `.so` 文件 |
| `--list` | 列出所有可用的插件 |
| `--help, -h` | 显示帮助信息 |

### 环境要求

- **Go 1.22+**（需支持 `buildmode=plugin`）
- **CGO_ENABLED=1**（Go plugin 需要 CGO）
- **Linux 或 macOS**（Go plugin 不支持 Windows）

> Windows 用户请在 WSL 或 Linux 环境下执行此脚本。

### 插件目录结构

每个插件目录需要包含：

```
hookers/<plugin_name>/
├── go.mod        # Go 模块定义（必需）
├── main.go       # 插件实现，导出 HandleHook 函数（必需）
├── hook.yaml     # 插件配置（建议）
└── build.sh      # 独立编译脚本（可选）
```

### 编译产物

编译后输出到 `hooks/<plugin_name>/` 目录：

```
hooks/<plugin_name>/
├── hook.so       # 编译后的 Go plugin
└── hook.yaml     # 从源目录复制的配置文件
```
