# 网关管理

## api接口规范
- 接口必须是 restful 风格的
- 接口必须是 http 方法
- 接口必须是 json 格式
- 接口必须是 utf-8 编码


## 数据结构信息来源
[通用数据结构库](@xyxandwxx/common)

## 项目注入和启动方式模仿 cli 项目
[cli项目入口](packages/cli/src/index.ts)

## 提供给 web-ui 的接口
1. 获取所有智能体列表 (agentManager)
2. 获取所有工具列表 (toolsManager)
3. 获取所有的skill列表 (skillManager)
4. 提供 sse 连接用于实时获取日志信息
- - [日志实现](packages/common/src/impls/logger/index.ts)
- - 可以添加注册日志输出回调函数，用于在 web-ui 中展示日志信息
5. 提供 websocket 连接来进行对话
- - [websocket 消息管道实现类](packages/gateway/src/channels/WebSocketMessageChannel.ts)
- - 实现 IMessageChannel 接口
- - 支持发送和接收消息
6. 获取当前对话的智能体列表，以及对话信息,接口
- - 可以从 [工作流上下文管理器](packages/common/src/interfaces/IWorkflowPromptContextManager.ts) 中获取当前 session 会话的上下文对话详情，包括所有 agent 的对话记录
7. 提供创建agent接口
8. 提供修改agent接口
9. 提供删除agent接口
10. 提供删除skill接口
11. 提供创建skill接口
12. 提供修改skill接口
13. 提供针对 [PowerConfig](packages/common/src/config/PowerClawConfig.ts) 的修改接口
14. 提供针对支持的模型的AI 模型配置管理接口 
- - [模型列表](packages/common/src/config/staticModelInfos.ts)
- - [模型使用配置](packages/common/src/config/PowerClawConfig.ts) 中的 useModelContext 字段
-