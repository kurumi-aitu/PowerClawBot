# 0.0.1 优化

## 主要文件
- [消息中间件](packages/execute/src/messages/MessageOrientedMiddleware.ts)


## 最主要优化
- 对消息中间件的注册和注销方法添加线程安全保护
- 对消息中间件的清理方法添加线程安全保护
- 对消息中间件的发送消息方法添加线程安全保护


## 新增实现逻辑
- 针对每个 sessionId 维护一个消息池
- 消息池允许注册多个 IMessageChannel 实例
- 消息池允许注销 IMessageChannel 实例
- 当消息池接受到消息时，需要同时分发给所有的 IMessageChannel 实例
- 消息池不需要维护消息历史记录，如果没有注册的 IMessageChannel 实例，则直接丢弃消息。


