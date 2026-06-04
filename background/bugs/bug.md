# 两个连接使用同一 SessionId 的风险分析报告

## 架构概述

```
WebSocketChannel (连接A) ──┐
                          ├──→ MessageMiddleware (消息池) ──→ 消息分发
WebSocketChannel (连接B) ──┘           ↑
                                       │
                          MessageRunner (会话运行时)
```

**关键数据结构：**
- `MessageMiddleware.sessions`: `map[sessionId]*messagePoolState`
- `messagePoolState.channels`: `map[channelId]IMessageChannel`（按 channelId 区分）
- `MessageRunner.sessionRuntimes`: `map[username:sessionId]ISessionRuntime`（按 username+sessionId 区分）

---

## 问题1: 消息重复分发

**位置**: `execute/message_middleware.go:100-111`

```go
// 获取通道列表
channels := make([]interfaces.IMessageChannel, 0, len(pool.channels))
for _, ch := range pool.channels {
    channels = append(channels, ch)
}

// 如果有消息，分发给所有通道
if event != nil {
    for _, ch := range channels {
        ch.OnEvent(*event)  // ← 两个连接都会收到
    }
}
```

**问题**：当两个连接注册到同一个 sessionId 时，消息池中的 `channels` map 会包含两个通道。每条消息都会被分发到**两个连接**，导致：
- 前端收到重复的消息
- 流式消息被重复拼接
- UI 显示异常

---

## 问题2: UnregisterMessageChannel 清空所有通道

**位置**: `execute/message_middleware.go:132-146`

```go
func (m *MessageOrientedMiddleware) UnregisterMessageChannel(sessionId string) {
    pool.mu.Lock()
    defer pool.mu.Unlock()

    pool.channels = make(map[string]IMessageChannel)  // ← 清空所有通道！
}
```

**问题**：当连接 A 断开时，调用 `UnregisterMessageChannel(sessionId)` 会**清空该 sessionId 下的所有通道**，包括连接 B 的通道。导致：
- 连接 B 无法再收到任何消息
- 连接 B 成为"僵尸连接"

---

## 问题3: 会话运行时竞争

**位置**: `execute/message_runner.go:72-116`

```go
func (mr *MessageRunner) StartSessionService(username string, sessionId string) error {
    key := mr.getSessionKey(username, sessionId)
    mr.acquireOperationLock(key)
    defer mr.releaseOperationLock(key)

    if _, ok := mr.sessionRuntimes[key]; ok {
        // 会话服务已存在，直接返回
        return nil
    }
    // ...
}
```

**问题**：两个连接使用同一个 sessionId 时，`MessageRunner` 的 key 相同（`username:sessionId`）。第二个连接调用 `StartSessionService` 时会发现已存在，直接返回。这意味着：
- 两个连接共享同一个 `SessionRuntime`
- 两个连接共享同一个 `Runner` 实例
- 状态管理混乱

---

## 问题4: 消息发送竞争条件

**位置**: `gateway/channel/ws_channel.go:234-297`

```go
func (ch *WebSocketChannel) handleFromWebUserMessage(...) {
    // ...
    go func() {
        if err := ch.messageRunner.RunSessionMessage(session); err != nil {
            // ...
        }
    }()
}
```

**问题**：如果两个连接同时发送消息，两个 goroutine 会并发调用 `RunSessionMessage`。虽然有操作锁，但：
- 消息会被排队处理，可能打乱顺序
- 两个消息可能交错执行，导致上下文混乱

---

## 问题5: 终止操作影响双方

**位置**: `gateway/channel/ws_channel.go:430-435`

```go
func (ch *WebSocketChannel) handleTerminateSession() {
    ch.messageRunner.TerminalRunner(ch.user.Username, ch.sessionId, ...)
}
```

**问题**：当连接 A 发送终止请求时，会影响共享的 `SessionRuntime`，导致：
- 连接 B 正在进行的对话被中断
- 连接 B 收不到 done 信号（因为 Runner 已被终止）

---

## 问题6: 新建会话导致连接 B 失效

**位置**: `gateway/channel/ws_channel.go:352-415`

```go
func (ch *WebSocketChannel) handleStartNewSession() {
    // 创建新会话上下文
    ch.sessionId = ctx.GetSessionId()

    // 注册新会话消息通道
    ch.messageMiddleware.RegisterMessageChannel(ch.sessionId, ch)

    // 注销旧会话消息通道
    ch.messageMiddleware.UnregisterMessageChannel(oldSessionId)  // ← 连接 B 的通道也被注销！
}
```

**问题**：当连接 A 创建新会话时，会注销旧 sessionId 的所有通道，导致连接 B 失效。

---

## 问题7: 连接关闭时的状态不一致

**位置**: `gateway/channel/ws_channel.go:529-545`

```go
func (ch *WebSocketChannel) onClose() {
    // 注销消息通道
    ch.messageMiddleware.UnregisterMessageChannel(ch.sessionId)
}
```

**问题**：连接 A 关闭时，会注销 sessionId 下的所有通道，影响连接 B。

---

## 问题8: 消息队列中的消息丢失风险

**位置**: `execute/message_middleware.go:84-90`

```go
// 如果没有注册的通道，丢弃队列中的消息并等待
if len(pool.channels) == 0 {
    pool.messageQueue = pool.messageQueue[:0]  // ← 丢弃所有消息
    // ...
}
```

**问题**：在连接 A 断开到连接 B 重新注册的间隙，如果有消息到达，消息会被丢弃。

---

## 总结

| 问题 | 影响 | 严重程度 |
|------|------|----------|
| 消息重复分发 | 前端收到重复消息，UI 异常 | 高 |
| Unregister 清空所有通道 | 连接 B 变成僵尸连接 | **严重** |
| 会话运行时共享 | 状态混乱，消息交错 | 高 |
| 消息发送竞争 | 消息顺序打乱 | 中 |
| 终止操作影响双方 | 连接 B 被意外中断 | 高 |
| 新建会话导致失效 | 连接 B 失去消息通道 | **严重** |
| 连接关闭影响对方 | 连接 B 失去消息通道 | **严重** |
| 消息丢失风险 | 部分消息可能丢失 | 中 |

---

## 根本原因

`UnregisterMessageChannel` 的实现有问题，它清空了整个 sessionId 下的所有通道，而不是只注销指定的通道。

**当前实现**：
```go
pool.channels = make(map[string]IMessageChannel)  // 清空所有
```

**应该改为**：
```go
delete(pool.channels, channelId)  // 只删除指定通道
```

但这需要修改接口定义，将 `UnregisterMessageChannel(sessionId)` 改为 `UnregisterMessageChannel(sessionId, channelId)`。

---

## 修复建议

### 1. 修改 UnregisterMessageChannel 接口

```go
// 修改前
UnregisterMessageChannel(sessionId string)

// 修改后
UnregisterMessageChannel(sessionId string, channelId string)
```

### 2. 修改实现

```go
func (m *MessageOrientedMiddleware) UnregisterMessageChannel(sessionId string, channelId string) {
    m.mu.RLock()
    pool, ok := m.sessions[sessionId]
    m.mu.RUnlock()

    if !ok {
        return
    }

    pool.mu.Lock()
    defer pool.mu.Unlock()

    delete(pool.channels, channelId)  // 只删除指定通道
}
```

### 3. 修改调用方

在 `WebSocketChannel.onClose()` 中传递 channelId：

```go
func (ch *WebSocketChannel) onClose() {
    ch.messageMiddleware.UnregisterMessageChannel(ch.sessionId, ch.id)
}
```
