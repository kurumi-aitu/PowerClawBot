# 0.0.15

## 项目
- [前端](packages/web-ui)
- [后端](packages/gateway)
- [通用接口定义](packages/common)

## 前端优化
1. `前端` 需要根据 `通用接口定义` 中的 `ChannelMessageEvent` 定义，类型定义消息事件的结构和 `后端的` 中的 [通信层](packages/gateway/src/channels/WebsocketMessageChannel) 中新增的 `AskAgentMessage` 事件，添加前端的处理
- `前端` 原先展示 `智能体A` -> `智能体B`的消息，是走通道 `userMessage`，现在需要根据 `AskAgentMessage` 通道进行处理
- `前端` 需要保持在 `群聊` 的气泡中展示 `智能体A` -> `智能体B` 的消息气泡特殊处理，一般的气泡，顶部都是展示 `AgentName`， 这个交互气泡需要强调 `智能体A` -> `智能体B` 这样的调用关系，目前应该是有这个特殊展示的，如果有不需要再修改样式。

2. 历史消息展示优化
- `前端` 需要把多次调用工具而导致分成一个一个独立的消息的 同一个`智能体`消息，放到同一个气泡中展示。
1. 需要针对 `AskUserMessage` 消息, 进行着重展示，包括历史消息中包含这个

## 后端优化
1. [消息接口](packages/gateway/src/routes/messages.ts) 中对拿到的
