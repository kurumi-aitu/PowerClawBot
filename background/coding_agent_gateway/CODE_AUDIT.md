# `coding_agent_gateway` 代码审核报告

## 一、BUG 类

### BUG-1：`IGitService` 接口定义重复 ✅ 已修复

- `interfaces/services.go:152-177` 和 `service/igit_service.go:5-73` **都定义了** `IGitService` 接口
- `inject.go:73` 注册的是 `interfaces.IGitService`，`igit_service.go` 中的定义完全没被使用
- 且两者的 `IGitService` 方法集不一致（`interfaces` 版本多了 `PushTag`），容易造成维护混乱

### BUG-2：`generatePreviewId` 函数重复定义 ✅ 已修复

- `utils/preview_id.go:9-14` 和 `preview_service.go:234-239` 功能完全相同，重复代码

### BUG-3：`runInitTask` 中 `cleanWorkspace` 调用后未标记失败步骤 ✅ 已修复

- `template_service.go:421` 安装依赖失败时调用了 `t.cleanWorkspace(workspacePath)`，但函数体内 `.git` 目录被跳过（`692` 行），且清理后没有向用户说明原因
- 更严重的是：`cleanWorkspace` 在 `685` 行定义，但 `runInitTask` 在 `421` 行实际使用它时，如果清理本身失败会静默忽略

### BUG-4：SSE 初始化路由绕过认证中间件 ✅ 已修复

- `coding_agent_routes.go:489-500` 中 `/workspace/init-sse` 路由手动从 Header 获取 token 并调用 `userSvc.GetUserInfoByToken`
- 但该路由在 `agentRouter`（无 auth 中间件）下，与其他需要认证的路由（`authRouter`）认证方式不一致
- 如果 `userSvc.GetUserInfoByToken` 失败，返回的错误信息直接暴露给客户端

### BUG-5：`InitStatus.Mu` 并发安全问题 ✅ 已修复

- `models/types.go:244` 中 `InitStatus.Mu` 是值类型 `sync.Mutex`
- `template_service.go:346-370` 中 `emitStep` 方法加锁后操作 `task.Steps`，然后 `t.tasks.Store(sessionId, task)` 存储的是同一个指针
- 但 `runInitTask` 中 `391-394` 行也加锁修改 `task.Status` 后调用 `t.tasks.Store`
- 虽然用的是同一指针，但 `sync.Map` 不保证指针语义的原子性，存在数据竞争风险

### BUG-6：`ListTags` 时间解析静默丢弃错误 ✅ 已修复

- `base_git_service.go:119`：`createdAt, _ := time.Parse(time.RFC3339, parts[1])`
- 解析失败时 `createdAt` 为零值，前端会显示错误的时间

### BUG-7：路由文档与实际路径严重不一致 ✅ 已修复

- AGENTS.md 文档中写的是 `POST /api/coding-agent/repo/create`、`DELETE /api/coding-agent/repo`
- 实际代码中是 `POST /repos`（`coding_agent_routes.go:605`）和 `DELETE /repos/:sessionId`（`coding_agent_routes.go:633`）
- 文档中写 `GET /api/coding-agent/template?userId=xxx`，实际是 `GET /templates`（需认证）

### BUG-8：`history` 路由中 `userId` 被获取但未使用 ✅ 已修复

- `coding_agent_routes.go:816` 获取了 `userId`，`885` 行用 `_ = userId` 消除编译警告
- 说明该路由设计上应该需要用户信息但实际未使用

---

## 二、性能类

### PERF-1：`GetHistory` 每次请求都执行 `git fetch` + 逐提交检查推送状态

- `base_git_service.go:188`：每次获取历史都执行 `git fetch origin`（网络请求）
- `base_git_service.go:231`：每个 commit 调用 `IsCommitPushed`，内部执行 `git merge-base --is-ancestor` 和 `git branch -r --contains` 两条命令
- **复杂度 O(2n)**，当提交记录多时非常慢

### PERF-2：`ListTags` 每次都执行 `git ls-remote --tags origin`

- `base_git_service.go:87`：这是一个网络请求，会显著增加响应时间
- 应该缓存远程 tag 列表

### PERF-3：HTTP Client 未复用 ✅ 已修复

- `session_service.go:130`：每次请求创建新 `http.Client`
- `application_service.go:91`：每次请求创建新 `http.Client`
- 应该在服务结构体中复用 `*http.Client`

### PERF-4：正则表达式未预编译 ✅ 已修复

- `utils/repo_name.go:18` 和 `47`：每次调用 `SanitizeRepoName`/`GenerateRepoName` 都重新编译正则
- 应该预编译为包级变量

### PERF-5：`html_injector.go` 全量缓冲响应体 ✅ 已修复

- `html_injector.go:46-60`：将整个响应体读入 `bytes.Buffer`
- 对大文件（如图片、JS bundle）会占用大量内存

---

## 三、逻辑问题

### LOGIC-1：`CreateTag` 自动推送到远程但失败只 warn ✅ 已修复

- `base_git_service.go:66-69`：创建 tag 后自动 push，失败只记录 warn
- 调用方（`coding_agent_routes.go:694`）不知道 push 是否成功
- 应该让调用方决定是否推送

### LOGIC-2：`DeleteTag` 只删本地不删远程 ✅ 已修复

- `base_git_service.go:137-143`：只执行 `git tag -d`
- 远程 tag 永远不会被清理，导致本地/远程状态不一致

### LOGIC-3：`cleanExpiredCache` goroutine 无法退出 ✅ 已修复

- `session_service.go:45-60`：使用 `for range ticker.C` 循环，没有退出信号
- `token_cache_service.go:50-57`：同样问题
- 服务关闭时这些 goroutine 会泄漏

### LOGIC-4：认证错误信息泄露内部细节

- `middleware/auth.go:44-48`：`"认证失败: " + err.Error()` 直接暴露内部错误
- `err` 可能包含网络错误、数据库错误等敏感信息

### LOGIC-5：`UpdateProject` 无法清空字段 ✅ 已修复

- `project_service.go:71-76`：只在 `name != ""` 和 `description != ""` 时更新
- 用户无法将名称或描述清空

### LOGIC-6：`DeleteApplication` 不清理工作空间和远程仓库 ✅ 已修复

- `application_service.go:138-154`：只删除数据库记录
- 工作空间目录和远程仓库都不会被清理，造成资源泄漏

### LOGIC-7：`CreateApplication` 创建会话失败时不回滚 ✅ 已修复

- `application_service.go:35-75`：如果 `createSessionFromGateway` 成功但后续步骤失败，已创建的会话不会被清理

---

## 四、代码重复

### DUP-1：三个 Git 平台服务的 `CommitAndPush`、`Push` 方法完全相同 ✅ 已修复

- `github_git_service.go:78-85`
- `gitee_git_service.go:77-84`
- `cnb_git_service.go:77-84`
- 都是调用 `CommitAndPushHelper`/`PushHelper`，应该在 `BaseGitService` 中统一实现

### DUP-2：`getOwner`/`getOrgSlug` 方法重复 ✅ 已修复

- `github_git_service.go:117-125`（`getOwner`）
- `gitee_git_service.go:116-124`（`getOwner`）
- `cnb_git_service.go:128-136`（`getOrgSlug`）
- 逻辑完全相同

### DUP-3：`repoExists`、`createRepo`、`isUserOwner` 三个平台高度相似 ✅ 已修复

- GitHub 和 Gitee 的实现几乎一模一样，只是 URL 和认证方式不同
- 应该抽象为通用方法

### DUP-4：路由中的错误响应模式重复 ✅ 已修复

- `coding_agent_routes.go` 中大量重复的错误处理代码：
  ```go
  c.JSON(http.StatusBadRequest, gin.H{
      "success": false,
      "error":   "sessionId 参数不能为空",
  })
  ```
- 已有 `respondBadRequest` 等辅助函数但未统一使用

### DUP-5：`generatePreviewId` 重复定义

- `utils/preview_id.go:9` 和 `preview_service.go:234`

---

## 五、架构问题

### ARCH-1：`IConfigService` 接口定义但未实现/使用 ✅ 已修复

- `interfaces/services.go:20-27` 定义了 `IConfigService`
- `serverids/index.go:19-23` 有 `GetConfigService` 方法
- 但从未注册实现，也没有任何地方调用

### ARCH-2：全局变量过多 ✅ 已修复

- `inject.go:18-24`：`appConfig`、`gitService`、`sqliteDB` 三个包级全局变量
- 这些变量在 `shutdownModules` 等函数中被直接访问，绕过了依赖注入

### ARCH-3：`TemplateService` 直接依赖 `*UserService`（具体类型） ✅ 已修复

- `template_service.go:29`：`userService *UserService`
- 应该依赖 `interfaces.IUserService` 接口

### ARCH-4：`TokenCacheService.SetUserService` 接受具体类型 ✅ 已修复

- `token_cache_service.go:45`：`func (s *TokenCacheService) SetUserService(userService *UserService)`
- 应该接受接口类型

### ARCH-5：`serverids` 中忽略 ore 容器的错误 ✅ 已修复

- `serverids/index.go` 中所有 `GetXxx` 函数都忽略了 `ore.Get` 的 error 返回值
- 如果服务未注册，返回 nil 会导致运行时 panic

### ARCH-6：SQLite 连接池未配置 ✅ 已修复

- `db.go` 中没有调用 `db.SetMaxOpenConns`、`db.SetMaxIdleConns`
- 默认无限制，在高并发下可能耗尽系统资源

---

## 六、指针/并发问题

### PTR-1：`sync.Map` + `sync.Mutex` 混用导致竞态风险

- `template_service.go` 中 `InitStatus` 既通过 `sync.Map` 存储，内部又有 `sync.Mutex`
- `emitStep` 中先加锁修改 `task.Steps`，然后 `t.tasks.Store(sessionId, task)` 存储同一指针
- 但 `GetInitStatus` 从 `sync.Map` 加载后直接返回指针，其他 goroutine 可能同时修改

### PTR-2：`sessionCacheItem` 类型断言无防御

- `session_service.go:52`：`item := value.(*sessionCacheItem)`
- `session_service.go:67`：`item := cached.(*sessionCacheItem)`
- 如果 `sync.Map` 被错误存入其他类型，会直接 panic

### PTR-3：数据库不可用时服务注册 nil

- `inject.go:166-171`：`projectService` 可能为 nil，但仍注册到 ore 容器
- 调用方通过 `serverids.GetProjectService()` 获取后直接调用方法会 panic

---

## 七、其他问题

### OTHER-1：文件上传无大小限制 ✅ 已修复

- `template_service.go:78`：`io.Copy(file, reader)` 没有限制大小
- 恶意用户可上传超大文件耗尽磁盘

### OTHER-2：`extractTemplate` 的 60 秒超时对大模板不够

- `template_service.go:489`：`context.WithTimeout(ctx, 60*time.Second)`
- 大模板解压可能超过 60 秒

### OTHER-3：`exec.Command` 无超时控制 ✅ 已修复

- `template_service.go:569-592`（`installDependencies`）、`645-682`（`buildProject`）
- `bun install`、`npm run build` 等命令可能长时间运行
- 应该使用 `context.WithTimeout` 或 `exec.CommandContext`

### OTHER-4：敏感信息可能出现在日志中

- `base_git_service.go:349`：记录 git 命令输出，可能包含认证 URL
- `GetAuthPushURL` 返回的 URL 包含 token（如 `https://x-access-token:ghp_xxx@github.com/...`）

### OTHER-5：`.env` 文件安全性

- `config/config.go:68`：`godotenv.Load(envPath)` 加载 `.env` 文件
- `.env` 文件可能包含 `GIT_PASSWORD` 等敏感信息
- 应该确保 `.env` 文件在 `.gitignore` 中

### OTHER-6：SQLite WAL 模式在 Windows 上的行为

- `db.go:49`：`PRAGMA journal_mode=WAL`
- Windows 上的 SQLite WAL 模式与 Linux 行为不同，可能在多进程访问时出问题

### OTHER-7：`DeleteApplication` 未删除预览挂载 ✅ 已修复（LOGIC-6 中一并处理）

- `application_service.go:138-154`：删除应用时不调用 `previewSvc.DeletePreview(sessionId)`
- 预览服务中的挂载点会残留，占用内存

### OTHER-8：`GetWorkspace` 缓存过期后可能引发并发请求风暴

- `session_service.go:66-74`：缓存过期时先删除再请求
- 多个并发请求同时发现缓存过期，会同时发起多次远程请求
- 应该使用 `singleflight` 模式

---

## 总结建议

| 优先级 | 类别 | 建议 |
|--------|------|------|
| **高** | BUG | 统一 `IGitService` 接口定义到 `interfaces/` 目录，删除 `service/igit_service.go` |
| **高** | 性能 | `GetHistory` 中缓存远程分支状态，避免每次请求都 fetch + 逐 commit 检查 |
| **高** | 并发 | 为 `InitStatus` 操作添加统一的锁保护，避免 `sync.Map` 和 `sync.Mutex` 混用 |
| **高** | 安全 | 文件上传添加大小限制，敏感 URL 不记录到日志 |
| **中** | 架构 | 为 goroutine 添加退出信号（`context.WithCancel`），防止泄漏 |
| **中** | 重复 | 抽象 Git 平台差异到配置，减少三个平台服务的重复代码 |
| **中** | 性能 | 复用 `http.Client`，预编译正则表达式 |
| **低** | 文档 | 更新 AGENTS.md 中的 API 路由文档，与实际代码保持一致 |
