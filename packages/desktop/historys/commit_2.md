# commit_2 问题看板消息界面实现 和 cron 任务界面实现

## 问题看板实现
### 项目
- [桌面](@packages/desktop)


### 功能
- 实现 `todolist` 的消息面板列表
- 每个 `问题看板` 参考数据结构 [问题看板](@packages/common/src/interfaces/IMessageBus.ts)
- 每个 `问题看板` 允许订阅多个 `智能体` 或 `智能体组`，可以作为一个延生项展开显示订阅的 `智能体` 或 `智能体组`
- 每个 `问题看板` 显示消息历史记录,允许点击单独订阅的 `智能体` 或 `智能体组` 查看其详细的消息历史记录


### cron 任务列表实现

## 项目
- [接口中间件](@packages/api-gateway)
- [桌面](@packages/desktop)
- [后端](@packages/gateway)

## 实现位置
- [view](@packages/desktop/src/components/views/JobTimelineView.tsx)

## 核心接口和数据结构文件路径
- [核心文件](@packages/common/src/interfaces/ITaskManager.ts)

## 功能
- 展示 `cron` 任务列表

## 添加注入依赖
- [注入文件](@packages/gateway/src/start/register.ts)
