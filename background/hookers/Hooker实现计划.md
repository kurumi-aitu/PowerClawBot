# Hooker 实现计划

## 各端的介绍
- [服务端](background\hookers)
- [客户端](hookers)

## 核心的变更
> 目前 `background\hookers` 被当作了客户端,`hookers` 作为服务端。
> 变更为 `background\hookers` 作为服务端,`hookers` 作为客户端。

## 服务端
1. 2 个 `HookManager` 实现
   - `MessageHookManager` 用于处理消息相关的 hook
   - `TenantHookManager` 用于处理租户相关的 hook
2. 启动一个服务器，监听指定端口，等待客户端连接。
3. `MessageHookManager` 扫描 
   - config.rootDir / hooks / message / <hookName> / hook.yaml
   - 加载 hook 配置文件, 读取 `hook` 客户端程序的启动命令, `command` 字段.
4. `TenantHookManager` 扫描 
   - config.rootDir / hooks / tenant / <hookName> / hook.yaml
   - 加载 hook 配置文件, 读取 `hook` 客户端程序的启动命令, `command` 字段. 
5. 每个 `manager` 维护各自管理的 `hooker` 客户端
6. `IPowerClawConfig` 中维护 `HookServer` 的监听端口


## 客户端
1. [消息hooker客户端的实现](hookers\message_hooks\token_usage_grpc)
2. [租户hooker客户端的实现](hookers\tenant_hooks\token_usage_grpc)
3. 客户端，其他保持现有的实现，主要就是，需要把自己当作客户端来连接服务端。


