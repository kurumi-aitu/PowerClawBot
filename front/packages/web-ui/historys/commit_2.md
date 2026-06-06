# 0.0.2 修改

## 提示
1. 如有必要，可以修改和查看 [后台项目](packages/gateway) 项目的代码，可以查看后台是否有问题

2. 不要每次连接都在聊天界面展示如下内容
``` txt
system
19:19:45
Connected to Power Claw Bot
```
把和后台的连接状态展示在 顶部状态栏，在版本号左侧，做成一个状态图标，同时使用定时心跳检测http 服务状态

1. 全局使用概览 组件页面 （主要信息来源结构 [上下文管理器](packages/common/interface/IWorkflowPromptContext.ts) 文件）
- 获取当前 session 下的所有对话记录
- 展示总消耗 tokens 数量 
- 展示开始时间
- 展示使用的模型信息 useModels 字段 
- 展示工作空间目录 workspaceDir 字段
- 展示 agentContexts 字段 下每个agent的具体消耗情况

1. 修复AI模型配置 组件界面问题
- 目前 PowerClawConfig 中至少配置了 kimi-k2.5 模型的信息，但是界面显示未配置 kimi-k2.5 模型
