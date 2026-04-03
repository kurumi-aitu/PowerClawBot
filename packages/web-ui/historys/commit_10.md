# 0.0.10 问题和优化

# bug [后台](packages/gateway)
1. websocket channels 连接后没有找到上下文内容导致连接失败

# 修改方向 
1. 当连接后没有找到当前用户的最新对话上下文的时候需要，调用IWorkflowPromptContextManager 创建一个新的上下文，并且保存和返回,新创建的sessionId 使用 <userName>+<timestamp> 的形式
2
