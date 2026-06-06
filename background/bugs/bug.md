# 双连接共享 SessionId 风险分析

## 问题场景

当两个 WebSocket 连接使用相同的 `sessionId` 连接时，由于系统设计中 `MessageRunner` 使用 `username:sessionId` 作为唯一键，会导致多个严重问题。

---

## 1. 连接注册覆盖问题

### 风险描述
`WebsocketChannel` 注册时使用 `connectionId` 作为唯一标识，但 `MessageOrientedMiddleware` 的 `RegisterMessageChannel` 方法会将同一个 `sessionId` 的多个通道注册到同一个 `pool.channels` 映射表中。

```go
// ws_channel.go:120-129
pool.channels[messageChannel.GetId()] = messageChannel
```

### 潜在问题
- 虽然 `connectionId` 不同，但两个连接共享同一个消息池
- 当一个连接发送消息时，两个连接都会收到响应
- **消息泄露风险**：用户 A 的消息可能被用户 B 的连接接收到

---

## 2. 会话状态竞争条件

### 风险描述
`SessionRuntime` 中的 `isMessageRunning` 标志使用 `sync.Mutex` 保护，但两个连接可以同时调用 `Run` 方法：

```go
// session_runtime.go:156-164
sr.mu.Lock()
if sr.isMessageRunning {
    sr.mu.Unlock()
    return fmt.Errorf("会话 %s 正在运行中...")
}
sr.isMessageRunning = true
sr.mu.Unlock()
```

### 潜在问题
- **并发执行**：两个连接可能同时触发智能体运行
- **状态不一致**：一个连接终止会话，另一个连接仍在运行
- **资源竞争**：共享的 `workflowContext` 可能被并发修改

---

## 3. 会话终止不完整

### 风险描述
当一个连接调用 `onWeb/terminateSession` 时，只会停止 `SessionRuntime`，但不会清理另一个连接：

```go
// ws_channel.go:407-417
case "onWeb/terminateSession":
    messageRunner := serverids.GetMessageRunner()
    if sessionRuntime != nil {
        sessionRuntime.StopSession()
    }
```

### 潜在问题
- **残留连接**：连接 A 终止会话后，连接 B 仍然存在
- **消息黑洞**：连接 B 继续发送消息到已终止的会话
- **资源泄漏**：`pool.channels` 中的连接未被清理

---

## 4. 认证状态混乱

### 风险描述
`authUserId` 使用 `atomic.Value` 存储，但两个连接共享同一个 `WebsocketChannel` 实例：

```go
// ws_channel.go:111
authUserId atomic.Value
```

### 潜在问题
- **认证覆盖**：连接 A 认证后，连接 B 的认证状态被覆盖
- **权限混乱**：不同用户使用同一个 `sessionId` 可能导致权限错误
- **注销不完整**：注销时只清理 `authUserId`，不清理消息池

---

## 5. 消息广播重复

### 风险描述
`MessageOrientedMiddleware` 的消费线程会将消息广播给所有注册的通道：

```go
// message_middleware.go:107-111
for _, ch := range channels {
    ch.OnEvent(*event)
}
```

### 潜在问题
- **重复消息**：两个连接都收到相同的消息
- **消息顺序混乱**：两个连接可能以不同顺序处理消息
- **带宽浪费**：相同消息被发送两次

---

## 6. 工作流上下文共享冲突

### 风险描述
`SessionRuntime` 中的 `workflowContext` 是共享的：

```go
// session_runtime.go:21
workflowContext interfaces.IUserWorkflowSessionContext
```

### 潜在问题
- **并发修改**：两个连接可能同时修改上下文
- **状态不一致**：一个连接的修改可能被另一个连接覆盖
- **数据丢失**：未同步的修改可能丢失

---

## 7. 问题看板 Runner 泄漏

### 风险描述
`issueBoardRunners` 映射表存储多个 Runner 实例：

```go
// session_runtime.go:42
issueBoardRunners map[string][]*Runner
```

### 潜在问题
- **Runner 泄漏**：终止会话时可能遗漏某些 Runner
- **重复注册**：两个连接可能注册同一个问题看板的多个 Runner
- **终止不完整**：只终止部分 Runner，其他继续运行

---

## 建议修复方案

### 方案一：连接级别隔离
```go
// 使用 connectionId 而非 sessionId 作为唯一键
func (mr *MessageRunner) getSessionKey(connectionId string) string {
    return connectionId
}
```

### 方案二：会话所有权验证
```go
// 在运行消息前验证连接所有权
func (sr *SessionRuntime) Run(message interfaces.IMessageSession) error {
    if message.GetConnectionId() != sr.ownerConnectionId {
        return fmt.Errorf("连接无权操作此会话")
    }
    // ...
}
```

### 方案三：连接互斥
```go
// 同一 sessionId 只允许一个活跃连接
func (m *MessageOrientedMiddleware) RegisterMessageChannel(sessionId string, channel interfaces.IMessageChannel) error {
    pool := m.getOrCreatePool(sessionId)
    pool.mu.Lock()
    defer pool.mu.Unlock()

    // 断开旧连接
    for id, ch := range pool.channels {
        if id != channel.GetId() {
            ch.Disconnect()
            delete(pool.channels, id)
        }
    }

    pool.channels[channel.GetId()] = channel
    return nil
}
```

### 方案四：会话状态同步
```go
// 使用原子操作同步会话状态
type SessionRuntime struct {
    state atomic.Int32  // 使用原子操作而非普通字段
    // ...
}
```

---

## 优先级排序

| 优先级 | 问题 | 影响 | 修复难度 |
|--------|------|------|----------|
| P0 | 消息泄露 | 高 | 中 |
| P0 | 并发执行 | 高 | 中 |
| P1 | 会话终止不完整 | 中 | 低 |
| P1 | 认证状态混乱 | 中 | 低 |
| P2 | 消息重复 | 低 | 低 |
| P2 | 上下文共享冲突 | 中 | 高 |
| P3 | Runner 泄漏 | 低 | 中 |

---

## 测试建议

1. **并发测试**：同时打开两个连接使用相同 `sessionId`
2. **终止测试**：一个连接终止会话，观察另一个连接的行为
3. **认证测试**：两个不同用户使用相同 `sessionId`
4. **消息隔离测试**：验证消息是否正确隔离
