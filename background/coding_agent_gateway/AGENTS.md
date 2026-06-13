# Coding Agent Gateway

## 概述

`coding_agent_gateway` 是 Power Claw Bot 的 Coding Agent 后端网关服务，为 `coding-agent` 前端模块提供：
- 基于 git 的快照管理和提交历史功能
- 多 Git 平台支持（GitHub、Gitee、CNB）
- 会话工作空间管理
- 仓库创建和删除
- 项目和应用管理（CRUD 操作）
- 用户信息查询和 Token 验证
- 预览管理和项目构建
- 统计数据查询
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
│   ├── template_service.go     # 模板管理服务
│   ├── user_service.go         # 用户服务（token 验证、用户信息缓存）
│   ├── project_service.go      # 项目管理服务
│   ├── application_service.go  # 应用管理服务
│   └── preview_service.go      # 预览管理服务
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

> 所有路由前缀为 `/api/coding-agent`，下表省略此前缀。
> 标注 `🔐` 的路由需要 Bearer Token 认证（`Authorization: Bearer <token>`）。

### 认证

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/auth/login` | 登录（转发到主 gateway） | `{ username, password }` |

### 会话管理

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/session/init` | 初始化会话，获取工作空间信息 | `{ sessionId, token }` |

### 模板管理 🔐

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/template/upload` | 上传模板文件 | FormData: `file`, `remark` |
| GET | `/templates` | 获取当前用户的模板列表 | — |
| DELETE | `/templates/:templateId` | 删除指定模板 | — |

### 工作空间管理

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| GET | `/workspace/init-status` | 检查工作空间初始化状态 | `?sessionId=xxx` |
| POST | `/workspace/init` | 启动工作空间初始化任务 | `{ sessionId }` 🔐 |
| POST | `/workspace/init-sse` | SSE 方式启动初始化（流式推送步骤进度） | `{ sessionId }` 🔐 |
| GET | `/workspace/init-task` | 获取初始化任务状态 | `?sessionId=xxx` |

### 仓库管理 🔐

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/repos` | 创建仓库（远程+本地） | `{ sessionId, repoName }` |
| DELETE | `/repos/:sessionId` | 删除仓库 | — |

### 快照管理（git tag）🔐

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/snapshots` | 创建快照 | `{ sessionId, name, message? }` |
| GET | `/snapshots` | 获取快照列表 | `?sessionId=xxx` |
| DELETE | `/snapshots/:name` | 删除快照 | `?sessionId=xxx` |
| POST | `/snapshots/:name/push` | 推送快照到远程 | `{ sessionId }` |

### 提交历史（git commit）🔐

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| POST | `/history` | 提交并推送 | `{ sessionId, message }` |
| GET | `/history` | 获取提交历史 | `?sessionId=xxx&limit=50` |
| POST | `/history/push` | 推送本地提交到远程 | `{ sessionId }` |

### 项目管理 🔐

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| GET | `/projects` | 获取用户项目列表 | — |
| POST | `/projects` | 创建项目 | `{ name, description }` |
| GET | `/projects/:projectId` | 获取项目详情 | — |
| PUT | `/projects/:projectId` | 更新项目 | `{ name, description }` |
| DELETE | `/projects/:projectId` | 删除项目 | `?force=true/false` |

### 应用管理 🔐

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| GET | `/projects/:projectId/apps` | 获取项目下的应用列表 | — |
| POST | `/projects/:projectId/apps` | 创建应用 | `{ name, remark }` |
| DELETE | `/projects/:projectId/apps/:appId` | 删除应用 | — |
| PATCH | `/projects/:projectId/apps/:appId/token-usage` | 更新 Token 用量 | `{ tokenUsage }` |

### 用户管理 🔐

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| GET | `/users/me` | 获取当前用户信息 | — |
| GET | `/users/me/stats` | 获取当前用户统计数据 | — |

### 预览管理 🔐

| 方法 | 路径 | 说明 | 请求体/参数 |
|------|------|------|------------|
| GET | `/preview` | 获取预览地址 | `?sessionId=xxx` |
| DELETE | `/preview` | 删除预览 | `?sessionId=xxx` |
| POST | `/build` | 构建项目 | `{ sessionId, packageManager? }` |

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
    PushTag(workspacePath, name string) error

    // 提交管理
    CommitAll(workspacePath, message string) error
    HasChanges(workspacePath string) (bool, error)
    CommitAndPush(workspacePath, message string) error
    Push(workspacePath string) error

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
    Name       string    `json:"name"`       // tag 名称
    Message    string    `json:"message"`    // tag 描述
    CreatedAt  time.Time `json:"createdAt"`  // 创建时间
    CommitHash string    `json:"commitHash"` // 关联的 commit hash
    IsPushed   bool      `json:"isPushed"`   // 是否已推送到远程
}
```

### CommitHistory（提交历史）

```go
type CommitHistory struct {
    Hash      string    `json:"hash"`      // commit hash（短格式）
    FullHash  string    `json:"fullHash"`  // 完整 commit hash
    Message   string    `json:"message"`   // 提交消息
    Author    string    `json:"author"`    // 作者
    CreatedAt time.Time `json:"createdAt"` // 提交时间
    IsPushed  bool      `json:"isPushed"`  // 是否已推送到远程
}
```

### InitSessionResponse（会话初始化响应）

```go
type InitSessionResponse struct {
    WorkspaceDir string `json:"workspaceDir"` // 工作空间目录路径
}
```

### TemplateInfo（模板信息）

```go
type TemplateInfo struct {
    TemplateId  string    `json:"templateId"`  // 模板 ID
    Name        string    `json:"name"`        // 模板名称
    Description string    `json:"description"` // 模板描述
    FileName    string    `json:"fileName"`    // 模板文件名
    Size        int64     `json:"size"`        // 文件大小（字节）
    UploadedAt  time.Time `json:"uploadedAt"`  // 上传时间
}
```

### InitStep（初始化步骤）

```go
type InitStep struct {
    Step      string    `json:"step"`                // 步骤名称
    Status    string    `json:"status"`              // 步骤状态: pending, running, completed, failed
    Message   string    `json:"message,omitempty"`   // 步骤消息
    Error     string    `json:"error,omitempty"`     // 错误信息（失败时）
    Timestamp time.Time `json:"timestamp"`           // 时间戳
}
```

### InitStatus（初始化任务状态）

```go
type InitStatus struct {
    TaskId      string     `json:"taskId"`              // 任务 ID（与 sessionId 相同）
    SessionId   string     `json:"sessionId"`           // 会话 ID
    Status      string     `json:"status"`              // 任务状态: pending, running, completed, failed
    Error       string     `json:"error,omitempty"`     // 错误信息（失败时）
    Steps       []InitStep `json:"steps,omitempty"`     // 初始化步骤列表
    CreatedAt   time.Time  `json:"createdAt"`           // 创建时间
    CompletedAt *time.Time `json:"completedAt,omitempty"` // 完成时间
}
```

### WorkspaceInitStatus（工作空间初始化状态）

```go
type WorkspaceInitStatus struct {
    IsInited       bool        `json:"isInited"`                 // 是否已初始化
    HasRunningTask bool        `json:"hasRunningTask"`           // 是否有正在运行的初始化任务
    RunningTask    *InitStatus `json:"runningTask,omitempty"`    // 运行中的任务信息
}
```

### User（用户信息）

```go
type User struct {
    UserId       string    `json:"userId"`       // 用户 ID
    Username     string    `json:"username"`     // 用户名
    Role         string    `json:"role"`         // 角色（admin/user）
    LastActiveAt time.Time `json:"lastActiveAt"` // 最后活跃时间
}
```

### Project（项目信息）

```go
type Project struct {
    ProjectId   string    `json:"projectId"`   // 项目 ID
    UserId      string    `json:"userId"`      // 用户 ID
    Name        string    `json:"name"`        // 项目名称
    Description string    `json:"description"` // 项目描述
    CreatedAt   time.Time `json:"createdAt"`   // 创建时间
    UpdatedAt   time.Time `json:"updatedAt"`   // 更新时间
}
```

### Application（应用信息）

```go
type Application struct {
    AppId       string    `json:"appId"`       // 应用 ID
    ProjectId   string    `json:"projectId"`   // 项目 ID
    UserId      string    `json:"userId"`      // 用户 ID
    Name        string    `json:"name"`        // 应用名称
    Remark      string    `json:"remark"`      // 备注
    SessionId   string    `json:"sessionId"`   // 会话 ID
    PreviewUrl  string    `json:"previewUrl"`  // 预览地址
    TokenUsage  int64     `json:"tokenUsage"`  // Token 使用量
    CreatedAt   time.Time `json:"createdAt"`   // 创建时间
    UpdatedAt   time.Time `json:"updatedAt"`   // 更新时间
}
```

### StatsResponse（统计响应）

```go
type StatsResponse struct {
    TotalTokenUsage int64          `json:"totalTokenUsage"` // Token 总用量
    RecentActivity  []*Application `json:"recentActivity"`  // 最近活跃应用列表
    ProjectCount    int            `json:"projectCount"`    // 项目数
    AppCount        int            `json:"appCount"`        // 应用数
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

## UserService 用户服务

管理用户信息查询和 Token 验证，支持缓存机制。

| 方法 | 说明 |
|------|------|
| `GetUserInfoByToken(token)` | 通过 Token 获取用户信息（带缓存） |
| `GetUserInfo(userId)` | 通过用户 ID 获取用户信息 |

## ProjectService 项目服务

管理用户的项目 CRUD 操作。

| 方法 | 说明 |
|------|------|
| `ListProjects(userId)` | 获取用户的项目列表 |
| `CreateProject(userId, name, description)` | 创建项目 |
| `GetProject(userId, projectId)` | 获取项目详情 |
| `UpdateProject(userId, projectId, name, description)` | 更新项目信息 |
| `DeleteProject(userId, projectId, force)` | 删除项目（force=true 级联删除应用） |

## ApplicationService 应用服务

管理项目下的应用 CRUD 操作。

| 方法 | 说明 |
|------|------|
| `ListApplications(userId, projectId)` | 获取项目下的应用列表 |
| `CreateApplication(userId, projectId, name, remark, sessionId)` | 创建应用 |
| `DeleteApplication(userId, projectId, appId)` | 删除应用 |
| `UpdateTokenUsage(userId, projectId, appId, tokenUsage)` | 更新应用的 Token 用量 |

## PreviewService 预览服务

管理项目的预览和构建功能。

| 方法 | 说明 |
|------|------|
| `GetPreviewUrl(sessionId)` | 获取预览地址 |
| `DeletePreview(sessionId)` | 删除预览 |
| `BuildProject(sessionId, packageManager)` | 构建项目 |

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
