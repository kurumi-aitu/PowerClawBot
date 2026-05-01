# 任务会话管理

## 概述

CronTaskManager 在执行任务时会自动管理用户会话，通过 `workContextManager` 获取用户的最新 sessionId，确保任务消息能够加入到用户的会话上下文中。

## 会话复用机制

### 获取最新 Session

```typescript
// 获取用户的最新 sessionId
let sessionId = await this.workContextManager.getUserLatestSession(task.username);

if (!sessionId) {
    // 用户没有现有会话，创建新的
    sessionId = uuidv4();
    console.log(`User ${task.username} has no existing session, created new sessionId`);
} else {
    // 使用现有会话
    console.log(`Using existing sessionId for user ${task.username}: ${sessionId}`);
}
```

### 为什么要复用会话？

1. **上下文连续性**
   - 任务消息会加入到用户的会话历史中
   - 智能体可以访问之前的对话内容
   - 保持工作流状态的连续性

2. **智能化交互**
   - 任务可以引用之前的对话内容
   - 智能体能够基于历史上下文做出更好的决策
   - 避免重复询问用户已提供的信息

3. **统一的用户体验**
   - 任务触发的消息和用户手动发送的消息在同一个会话中
   - 用户可以在聊天界面中看到任务执行的消息
   - 便于追踪和管理

## 使用场景示例

### 场景1：定时报告任务

```typescript
// 用户在聊天中告诉智能体偏好设置
用户: "我希望每日报告包含销售数据和用户增长趋势"
智能体: "好的，我会在报告中包含这些内容"

// 创建定时报告任务
const reportTask: ITask = {
    id: uuidv4(),
    name: '每日报告',
    content: '生成每日报告',  // 智能体会记住之前的偏好设置
    cron: '0 9 * * *',
    once: false,
    username: 'john',
    runAgentInfo: { name: 'report-agent', type: RunAgentType.Agent }
};

// 每天早上9点执行时：
// 1. 获取 john 的最新 sessionId
// 2. 任务消息加入到该会话
// 3. 智能体可以访问之前关于报告偏好的对话
// 4. 生成符合用户要求的报告
```

### 场景2：提醒任务

```typescript
// 用户创建提醒
用户: "明天早上9点提醒我准备会议资料，会议主题是产品发布"
智能体: "好的，我会设置提醒"

// 创建提醒任务
const reminderTask: ITask = {
    id: uuidv4(),
    name: '会议提醒',
    content: '提醒用户准备会议资料',
    cron: '0 9 2 5 *',
    once: true,
    username: 'john',
    runAgentInfo: { name: 'reminder-agent', type: RunAgentType.Agent }
};

// 明天早上9点执行时：
// 1. 使用 john 的最新会话
// 2. 智能体可以看到之前关于"产品发布会议"的对话
// 3. 提醒时可以提及会议主题细节
```

### 场景3：数据分析任务

```typescript
// 用户在聊天中讨论数据分析需求
用户: "我们关注的关键指标是转化率和留存率"
智能体: "明白了，我会重点关注这两个指标"

// 创建定期分析任务
const analysisTask: ITask = {
    id: uuidv4(),
    name: '周度数据分析',
    content: '分析本周数据，生成报告',
    cron: '0 18 * * 5',  // 每周五下午6点
    once: false,
    username: 'john',
    runAgentInfo: { name: 'analyst-agent', type: RunAgentType.Agent }
};

// 每周五执行时：
// 1. 复用用户的会话上下文
// 2. 智能体记得要重点关注转化率和留存率
// 3. 生成针对性的分析报告
```

## 技术实现

### executeTask 方法流程

```typescript
private async executeTask(task: ITask): Promise<void> {
    // 1. 检查依赖是否初始化
    if (!this.agentRuntime) {
        throw new Error("Agent runtime is not initialized");
    }
    if (!this.workContextManager) {
        throw new Error("Workflow context manager is not initialized");
    }

    // 2. 获取用户的最新 sessionId
    let sessionId = await this.workContextManager.getUserLatestSession(task.username);

    // 3. 如果没有现有会话，创建新的
    if (!sessionId) {
        sessionId = uuidv4();
    }

    // 4. 构造消息会话
    const messageSession = {
        sessionId: sessionId,  // 使用获取到的或新创建的 sessionId
        newMessage: task.content,
        documents: [],
        from: MessageFromChannelType.Tasks,
        runMessageAsType: MessageRunChannelType.ToAgentOrGroup,
        messageId: uuidv4(),
        runAgent: task.runAgentInfo,
        user: {
            id: uuidv4(),
            username: task.username,
            // ... 其他用户信息
        }
    };

    // 5. 执行任务
    await this.agentRuntime.run(messageSession);
}
```

## 会话状态变化

### 新会话创建

```
时间: 9:00 AM
事件: 定时任务触发
用户: john (没有现有会话)

执行流程:
1. getUserLatestSession('john') → undefined
2. 创建新的 sessionId: "session-abc123"
3. 任务消息作为该会话的第一条消息
4. 会话历史: ["生成每日报告"]
```

### 会话复用

```
时间: 8:00 AM
用户: john
会话: session-xyz789
历史: ["我喜欢简洁的报告格式", "重点关注销售数据"]

时间: 9:00 AM
事件: 定时任务触发
执行流程:
1. getUserLatestSession('john') → "session-xyz789"
2. 使用现有会话 ID
3. 任务消息加入到会话历史
4. 会话历史: [
     "我喜欢简洁的报告格式",
     "重点关注销售数据",
     "生成每日报告"  ← 新增的任务消息
   ]
5. 智能体可以看到完整的上下文
```

## 依赖注入

CronTaskManager 需要以下依赖：

```typescript
// 智能体运行时 - 执行任务
@autoWired(agentRuntimeId)
private agentRuntime?: IAgentRuntime;

// 全局配置 - 获取存储路径
@autoWired(powerClawConfigId)
private config?: IPowerClawConfig;

// 工作流上下文管理器 - 获取会话 ID
@autoWired(workflowPromptContextManagerId)
private workContextManager?: IWorkflowPromptContextManager;
```

## 最佳实践

### 1. 保持会话清洁

如果任务内容与用户的正常对话无关，考虑在任务描述中说明：

```typescript
const task: ITask = {
    content: '[定时任务] 执行系统备份',  // 明确标记为定时任务
    // ...
};
```

### 2. 利用会话上下文

设计任务内容时，可以利用智能体能访问历史对话的特性：

```typescript
const task: ITask = {
    content: '按照我们之前讨论的格式，生成本周报告',  // 引用历史对话
    // ...
};
```

### 3. 任务消息的可见性

任务触发的消息会出现在用户的聊天历史中，确保内容对用户友好：

```typescript
// 好的做法
content: '生成今日销售报告'

// 不好的做法
content: 'exec_daily_report_task_v2'
```

## 注意事项

1. **会话过期**
   - 如果用户长时间没有活动，会话可能被清理
   - 此时任务会创建新的会话

2. **多设备场景**
   - 用户可能在不同设备上有不同的会话
   - `getUserLatestSession` 返回最新的活跃会话

3. **性能考虑**
   - 每次任务执行都会查询用户的最新会话
   - 这是一个异步操作，在高频任务时需要注意

4. **错误处理**
   - 如果 `workContextManager` 未初始化，任务执行会失败
   - 确保在系统启动时正确初始化所有依赖

## 调试

### 查看会话 ID

任务执行时会输出日志：

```
[CronTaskManager] User john has no existing session, created new sessionId: session-abc123
// 或
[CronTaskManager] Using existing sessionId for user john: session-xyz789
```

### 验证会话上下文

可以通过 `workContextManager` 查看会话内容：

```typescript
const context = await workContextManager.getContext(sessionId);
console.log(context.messages);  // 查看会话历史消息
```
