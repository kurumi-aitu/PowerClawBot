# Coding Agent Gateway

## 概述

`coding_agent_gateway` 是 Power Claw Bot 的 Coding Agent 后端网关服务，为 `coding-agent` 前端模块提供基于 git 的快照管理和提交历史功能。

## 技术栈

- Go 1.25.0
- gin（HTTP 网关）
- ore（依赖注入）
- os/exec（git 命令调用）

## 目录结构

```
coding_agent_gateway/
├── main.go                     # 入口：注册服务 → 初始化 → 启动服务器
├── server.go                   # GatewayServer：gin 引擎、中间件、CORS
├── inject.go                   # 服务注册（配置加载、GitService）
├── initializer.go              # 模块初始化（git 环境检测）
├── go.mod                      # 模块定义
├── config/
│   └── config.go               # 全局配置（环境变量读取）
├── gateway/
│   └── coding_agent_routes.go  # HTTP 路由处理器
├── service/
│   └── git_service.go          # git 命令封装
└── models/
    └── types.go                # 数据结构定义
```

## 启动流程

1. **git 环境检测** — 检查系统是否安装 git，未安装则拒绝启动
2. **注册服务** (`inject.go`) — 创建 GitService 实例
3. **初始化模块** (`initializer.go`) — 验证 git 环境可用性
4. **创建网关服务器** (`server.go`) — 初始化 Gin 引擎、CORS 中间件
5. **注册路由** — API 路由挂载到 `/api/coding-agent` 前缀
6. **启动服务器** — 监听 HTTP 请求
7. **优雅关闭** — 监听 SIGINT/SIGTERM 信号

## API 路由

### 快照管理（git tag）

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/api/coding-agent/snapshots` | 创建快照 | `{ workspacePath, name, message? }` |
| GET | `/api/coding-agent/snapshots` | 获取快照列表 | `?workspacePath=xxx` |
| DELETE | `/api/coding-agent/snapshots/:name` | 删除快照 | `?workspacePath=xxx` |

### 提交历史（git commit）

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/api/coding-agent/history` | 提交并推送 | `{ workspacePath, message }` |
| GET | `/api/coding-agent/history` | 获取提交历史 | `?workspacePath=xxx&limit=50` |

## 数据结构

### Snapshot（快照）

```go
type Snapshot struct {
    Name       string    // tag 名称
    Message    string    // tag 描述
    CreatedAt  time.Time // 创建时间
    CommitHash string    // 关联的 commit hash
}
```

### CommitHistory（提交历史）

```go
type CommitHistory struct {
    Hash      string    // commit hash（短格式）
    Message   string    // 提交消息
    Author    string    // 作者
    CreatedAt time.Time // 提交时间
}
```

## GitService 方法

| 方法 | git 命令 | 说明 |
|------|----------|------|
| `CreateTag(workspacePath, name, message)` | `git tag -a <name> -m <message>` | 创建带注释的 tag |
| `ListTags(workspacePath)` | `git tag -l --sort=-creatordate --format=...` | 列出所有 tag |
| `DeleteTag(workspacePath, name)` | `git tag -d <name>` | 删除 tag |
| `CommitAndPush(workspacePath, message)` | `git add -A && git commit -m <msg> && git push` | 提交并推送 |
| `GetHistory(workspacePath, limit)` | `git log --format=... -n <limit>` | 获取提交历史 |

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `CODING_AGENT_PORT` | 服务端口 | `3001` |
| `CODING_AGENT_HOST` | 服务主机 | `0.0.0.0` |
| `CODING_AGENT_CORS_ENABLED` | 是否启用 CORS | `true` |
| `GATEWAY_BASE_URL` | 主 gateway 服务地址 | `http://localhost:3000/api` |

配置通过 `config/config.go` 从环境变量加载，启动时打印完整配置信息。

## 依赖模块

- `power-claw-bot/common` — 公共接口（ILogger 等）
- `power-claw-bot/impls` — 配置实现
- `power-claw-bot/logger` — 日志实现
