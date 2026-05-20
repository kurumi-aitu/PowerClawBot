# 0.0.11 优化

# 主要项目
- [前端](packages/web-ui)
- [后端](packages/gateway)

# 新添加的库
- [transport](@xyxandwxx/transport) 已经分别添加到项目

# 已经手动更改部分
- 删除了 [WebSocketMessageChannel](packages/gateway/src/channels/WebSocketMessageChannel.ts) 类的内容, 添加了使用`transport` 库的新的示例
- 前端在 [chat.ts](packages/web-ui/src/stores/chat.ts) 中使用了 `transport` 库
``` typescript
// transport 本身就具备了重连的功能，所以这里不需要继续考虑重新连接
    const transport = new WebSocketTransport('fromWeb', 'localhost', 3000, 'ws', WS_CONFIG.RECONNECT_DELAY);
```

# 优化内容
- `后端` 根据示例重新实现之前的代码逻辑，使用新的库和方法优化 `WebSocketMessageChannel` 的实现
- `前端` 使用 `transport` 库优化 `chat.ts` 的整体实现，不需要再直接使用 websocket 可以直接使用transport 来实现所有逻辑
``` typescript
// 前端 transport 的使用逻辑 示例

// 启动 transport 连接 ，启动后如果断开连接会继续自动连接
transport.start();

// 注册一个处理方法，用于处理 Ping 消息 ，这个是注册一个新的接受函数的示例
transport.registerHandleMethod('webController/onPing', () => {
    console.trace('[WebSocket] Ping received');
    transport.send('webController/onPong');
});
// 这个是请求后端函数的示例
transport.request('<后端WebSocketMessageChannel的函数Path>', [参数1, 参数2, ...]);

```
