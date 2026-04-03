# Commit 8: 修复和优化问题

## 问题列表

### 1. WebSocket 连接在路由切换时断开
- **问题描述**：前端和后端的 chat 聊天通信使用 WebSocket，但是从 chat 路由切换到别的路由时，WebSocket 连接会被断开,连接需要在用户登录之后，登录之前不能连接，因为需要传入token
- **期望行为**：路由切换时 WebSocket 连接保持活跃，不被断开

### 2. 知识库文件上传临时路径问题
- **问题描述**：以文件方式上传知识库时，临时文件存放路径有问题
- **期望路径**：PowerClawConfig.rootDir / .tmp / uploads

### 3. 日志路由界面问题
- **问题描述**：
  - 打开连接后默认生成 "Connected to log stream" 日志
  - 每条日志之间多了一个空行
- **期望行为**：
  - 去掉默认的 "Connected to log stream" 日志
  - 去掉日志之间的空行