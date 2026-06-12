# Coding Agent Gateway

## 概述

`coding_agent_gateway` 是 Power Claw Bot 的 Coding Agent 后端网关服务，为 `coding-agent` 前端模块提供：
- 基于 git 的快照管理和提交历史功能
- 多 Git 平台支持（GitHub、Gitee、CNB）
- 会话工作空间管理
- 仓库创建和删除
- 所有会话相关内容只能从 `gateway` 服务中获取

## 技术栈

- Go 1.25.0
- gin（HTTP 网关）
- ore（依赖注入）
- os/exec（git 命令调用）
- net/http（Git 平台 API 调用）

## 目录结构

```
coding_agent_gateway/
├── main.go                     # 入口：注册服务 → 初始化 → 启动服务器
├── server.go                   # GatewayServer：gin 引擎、中间件、CORS
├── inject.go                   # 服务注册（配置加载、GitService 根据 GIT_TYPE 选择）
├── initializer.go              # 模块初始化（git 环境检测）
├── go.mod                      # 模块定义
├── config/
│   └── config.go               # 全局配置（环境变量读取）
├── gateway/
│   └── coding_agent_routes.go  # HTTP 路由处理器
├── service/
│   ├── igit_service.go         # IGitService 接口定义
│   ├── github_git_service.go   # GitHub 平台实现
│   ├── gitee_git_service.go    # Gitee 平台实现
│   ├── cnb_git_service.go      # CNB 平台实现
│   ├── git_service.go          # 通用实现（旧版）
│   ├── session_service.go      # 会话工作空间服务
│   └── template_service.go     # 模板管理服务
└── models/
    └── types.go                # 数据结构定义
```

## 启动流程

1. **git 环境检测** — 检查系统是否安装 git，未安装则拒绝启动
2. **注册服务** (`inject.go`) — 根据 `GIT_TYPE` 环境变量创建对应的 GitService 实例
3. **初始化模块** (`initializer.go`) — 验证 git 环境可用性
4. **创建网关服务器** (`server.go`) — 初始化 Gin 引擎、CORS 中间件
5. **注册路由** — API 路由挂载到 `/api/coding-agent` 前缀
6. **启动服务器** — 监听 HTTP 请求
7. **优雅关闭** — 监听 SIGINT/SIGTERM 信号

## API 路由

### 会话管理

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/api/coding-agent/session/init` | 初始化会话，获取工作空间信息 | `{ sessionId, token }` |

### 模板管理

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/api/coding-agent/template/upload` | 上传模板文件 | FormData: `userId`, `file` |
| GET | `/api/coding-agent/template` | 获取用户模板信息 | `?userId=xxx` |
| DELETE | `/api/coding-agent/template` | 删除用户模板 | `?userId=xxx` |
| GET | `/api/coding-agent/workspace/init-status` | 检查工作空间初始化状态 | `?sessionId=xxx` |
| POST | `/api/coding-agent/workspace/init` | 启动工作空间初始化任务 | `{ sessionId, userId }` |
| GET | `/api/coding-agent/workspace/init-task` | 获取初始化任务状态 | `?sessionId=xxx` |

### 仓库管理

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/api/coding-agent/repo/create` | 创建仓库（远程+本地） | `{ sessionId, repoName }` |
| DELETE | `/api/coding-agent/repo` | 删除仓库 | `?sessionId=xxx` |

### 快照管理（git tag）

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/api/coding-agent/snapshots` | 创建快照 | `{ sessionId, name, message? }` |
| GET | `/api/coding-agent/snapshots` | 获取快照列表 | `?sessionId=xxx` |
| DELETE | `/api/coding-agent/snapshots/:name` | 删除快照 | `?sessionId=xxx` |

### 提交历史（git commit）

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/api/coding-agent/history` | 提交并推送 | `{ sessionId, message }` |
| GET | `/api/coding-agent/history` | 获取提交历史 | `?sessionId=xxx&limit=50` |

## IGitService 接口

```go
type IGitService interface {
    // 仓库管理
    InitWorkspace(workspacePath, repoName string) error
    DeleteWorkspace(workspacePath string) error
    GetRemoteURL(workspacePath string) (string, error)
    
    // 快照管理（Tag）
    CreateTag(workspacePath, name, message string) error
    ListTags(workspacePath string) ([]models.Snapshot, error)
    DeleteTag(workspacePath, name string) error
    
    // 提交管理
    CommitAll(workspacePath, message string) error
    HasChanges(workspacePath string) (bool, error)
    CommitAndPush(workspacePath, message string) error
    
    // 历史记录
    GetHistory(workspacePath string, limit int) ([]models.CommitHistory, error)
}
```

## 多 Git 平台支持

通过 `GIT_TYPE` 环境变量选择 Git 平台实现：

| GIT_TYPE | 实现 | 说明 |
|----------|------|------|
| `github` | GitHubGitService | GitHub 平台（默认） |
| `gitee` | GiteeGitService | Gitee 平台 |
| `cnb` | CnbGitService | CNB 平台 |

### 平台 API 调用

| 平台 | 创建仓库 | 删除仓库 | 认证方式 |
|------|----------|----------|----------|
| GitHub | `POST /user/repos` 或 `POST /orgs/{org}/repos` | `DELETE /repos/{owner}/{repo}` | `Bearer {token}` |
| Gitee | `POST /api/v5/user/repos` 或 `POST /api/v5/orgs/{org}/repos` | `DELETE /api/v5/repos/{owner}/{repo}` | `access_token` 参数 |
| CNB | `POST /{slug}/-/repos` | `DELETE /{repo}` | `Bearer {token}` |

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

### InitSessionResponse（会话初始化响应）

```go
type InitSessionResponse struct {
    WorkspaceDir string // 工作空间目录路径
}
```

### TemplateInfo（模板信息）

```go
type TemplateInfo struct {
    FileName   string    // 模板文件名
    Size       int64     // 文件大小（字节）
    UploadedAt time.Time // 上传时间
}
```

### InitStatus（初始化任务状态）

```go
type InitStatus struct {
    TaskId      string     // 任务 ID（与 sessionId 相同）
    SessionId   string     // 会话 ID
    Status      string     // 任务状态: pending, running, completed, failed
    Error       string     // 错误信息（失败时）
    CreatedAt   time.Time  // 创建时间
    CompletedAt *time.Time // 完成时间
}
```

### WorkspaceInitStatus（工作空间初始化状态）

```go
type WorkspaceInitStatus struct {
    IsInited       bool        // 是否已初始化
    HasRunningTask bool        // 是否有正在运行的初始化任务
    RunningTask    *InitStatus // 运行中的任务信息
}
```

## SessionService 会话服务

管理会话的工作空间信息缓存，通过 sessionId 从主 gateway 获取工作空间目录。

| 方法 | 说明 |
|------|------|
| `GetWorkspace(sessionId, token)` | 获取工作空间信息（优先缓存，缓存未命中则调用主 gateway） |
| `GetWorkspaceFromCache(sessionId)` | 仅从缓存获取，不触发远程请求 |
| `InvalidateCache(sessionId)` | 清除指定会话的缓存 |

## TemplateService 模板服务

管理用户模板上传和工作空间初始化。

### 存储结构

```
<exe_dir>/users/
├── <userId1>/
│   └── template.rar    # 用户上传的模板文件
├── <userId2>/
│   └── template.rar
└── ...
```

### 工作空间初始化流程

1. 检查工作空间是否已初始化（`.inited` 文件）
2. 如果未初始化，用户选择模板并启动初始化任务
3. 异步任务执行：
   - 解压模板到工作空间
   - 运行 `bun install` 安装依赖
   - 创建 `.inited` 标记文件
4. 前端轮询任务状态，显示进度

### 方法

| 方法 | 说明 |
|------|------|
| `SaveTemplate(userId, fileName, reader)` | 保存用户上传的模板 |
| `GetTemplate(userId)` | 获取用户模板信息 |
| `HasTemplate(userId)` | 检查用户是否有模板 |
| `DeleteTemplate(userId)` | 删除用户模板 |
| `CheckWorkspaceInit(workspacePath)` | 检查工作空间是否已初始化 |
| `GetInitStatus(sessionId)` | 获取初始化任务状态 |
| `StartInitTask(sessionId, userId, workspacePath)` | 启动初始化任务 |

## 环境变量

### 服务配置

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `CODING_AGENT_PORT` | 服务端口 | `3001` |
| `CODING_AGENT_HOST` | 服务主机 | `0.0.0.0` |
| `CODING_AGENT_CORS_ENABLED` | 是否启用 CORS | `true` |
| `GATEWAY_BASE_URL` | 主 gateway 服务地址 | `http://localhost:3000/api` |

### Git 配置

| 变量 | 说明 | 示例 |
|------|------|------|
| `GIT_TYPE` | Git 平台类型 | `github` / `gitee` / `cnb` |
| `GIT_BASE_URL` | Git 仓库基础地址（含用户名/组织） | `https://github.com/myorg` |
| `GIT_USER_NAME` | Git 用户名 | `admin` |
| `GIT_EMAIL` | Git 邮箱 | `admin@example.com` |
| `GIT_PASSWORD` | Git 访问令牌 | `ghp_xxxx` 或 `your-token` |

配置通过 `config/config.go` 从环境变量加载，启动时打印完整配置信息（密码不输出）。

## 依赖模块

- `power-claw-bot/common` — 公共接口（ILogger 等）
- `power-claw-bot/impls` — 配置实现
- `power-claw-bot/logger` — 日志实现

## 使用示例

### 环境变量配置

```bash
# 服务配置
export CODING_AGENT_PORT=3001
export GATEWAY_BASE_URL=http://localhost:3000/api

# Git 配置（以 GitHub 为例）
export GIT_TYPE=github
export GIT_BASE_URL=https://github.com/myorg
export GIT_USER_NAME=admin
export GIT_EMAIL=admin@example.com
export GIT_PASSWORD=ghp_xxxxxxxxxxxxxxxxxxxx
```

### API 调用示例

```bash
# 初始化会话
curl -X POST http://localhost:3001/api/coding-agent/session/init \
  -H "Content-Type: application/json" \
  -d '{"sessionId": "xxx", "token": "your-token"}'

# 创建仓库
curl -X POST http://localhost:3001/api/coding-agent/repo/create \
  -H "Content-Type: application/json" \
  -d '{"sessionId": "xxx", "repoName": "my-project"}'

# 创建快照
curl -X POST http://localhost:3001/api/coding-agent/snapshots \
  -H "Content-Type: application/json" \
  -d '{"sessionId": "xxx", "name": "v1.0", "message": "初始版本"}'

# 提交并推送
curl -X POST http://localhost:3001/api/coding-agent/history \
  -H "Content-Type: application/json" \
  -d '{"sessionId": "xxx", "message": "feat: 新增功能"}'
```
