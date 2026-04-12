# commit 0.0.6

## 主要目标
- 实现允许用户终止当前的整体对话流程

## 项目
- [接口](packages/common/src/interfaces/IMessageChannel.ts)
- [网关实现](packages/gateway/src/channels/WebSocketMessageChannel.ts)
- [命令行实现](packages/cli/src/channels/ConsoleMessageChannel.ts)
- [前端实现](packages/web-ui/src/stores/chat.ts) 
- [执行端](packages/execute/src/AgentRuntime.ts)

## 实现细节
- `接口` 添加接口一个 `terminateSession` 方法，用于终止当前的整体对话流程
- `接口` 添加一个 `registerOnTerminateSession` 方法，用户其他流程中可以被通知到当前的整体对话流程被终止
- `网关实现` 实现 `terminateSession` 方法，用于终止当前的整体对话流程，`transport` 注册 `onWeb/terminateSession` 事件
- `命令行实现` 实现 `terminateSession` 方法，用于终止当前的整体对话流程
- `前端实现` 实现 `terminateSession` 方法，用于终止当前的整体对话流程
- `执行端` 实现 注册 `onTerminateSession` 事件，当接受到 `onTerminateSession` 事件时，终止当前的整体对话流程
- [前端聊天](packages/web-ui/src/views/chat/index.vue) 当发送用户消息后，发送按钮变成 `终止对话` 按钮，点击后调用 `terminateSession` 方法，终止当前的整体对话流程,等待后台流程退出后再恢复成可以再次发送的状态
