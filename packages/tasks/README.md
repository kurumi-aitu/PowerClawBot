# Tasks Package

基于 `node-cron` 的定时任务管理器实现。

## 功能特性

- ✅ 支持 Cron 表达式调度任务
- ✅ 线程安全的任务管理
- ✅ 防止同一任务并发执行
- ✅ 自动使用智能体运行时执行任务
- ✅ 支持任务的启用/禁用
- ✅ 完整的任务生命周期管理（创建、更新、删除）
- ✅ **任务持久化** - 自动保存到本地文件
- ✅ **按用户分组** - 每个用户的任务独立存储
- ✅ **自动加载** - 启动时自动加载所有用户任务
- ✅ **单次任务** - 支持执行一次后自动销毁
- ✅ **逾期执行** - 逾期的单次任务立即执行

## 任务持久化

任务会自动保存到本地文件系统：
- 存储路径：`config.rootDir/tasks/<username>.json`
- 每个用户一个 JSON 文件
- 自动在创建、更新、删除时保存
- 启动时自动加载并恢复调度

## 单次任务（Once Tasks）

通过设置 `once: true` 创建单次任务：

```typescript
const onceTask: ITask = {
    id: uuidv4(),
    name: '明天早上提醒',
    describe: '明天早上9点提醒我开会',
    type: TaskType.Cron,
    content: '提醒：早上9点有重要会议',
    isEnabled: true,
    username: 'admin',
    runAgentInfo: {
        name: 'reminder-agent',
        type: RunAgentType.Agent
    },
    cron: '0 9 * * *', // 每天早上9点
    once: true  // 🔥 设置为单次任务
};

await taskManager.createTask(onceTask);
```

### 单次任务特性

1. **自动销毁**：执行完成后自动从内存和文件中删除
2. **逾期执行**：
   - 如果任务创建时已经逾期，立即执行
   - 系统启动时发现逾期的单次任务，立即执行
3. **失败也删除**：即使执行失败，单次任务也会被删除
4. **后台执行**：逾期任务在后台执行，不阻塞主流程

### 逾期任务示例

```typescript
// 假设现在是 2026-05-01 14:00

// 创建一个早上9点的单次任务（已经逾期）
const overdueTask: ITask = {
    id: uuidv4(),
    name: '逾期的单次任务',
    type: TaskType.Cron,
    content: '这个任务会立即执行',
    cron: '0 9 * * *',  // 今天早上9点（已过）
    once: true,
    isEnabled: true,
    // ... 其他字段
};

// 创建后会立即执行，执行完自动删除
await taskManager.createTask(overdueTask);
```

## API 文档

### 初始化

```typescript
await taskManager.initialize();
```

### getTasks()
获取所有任务列表。

```typescript
const allTasks = taskManager.getTasks();
```

### getTask(taskId: string)
根据任务 ID 获取单个任务。

```typescript
const task = taskManager.getTask('task-id');
```

### findTasksByName(username: string, taskName: string, exact?: boolean)
根据任务名称查找任务。

**参数：**
- `username`: 用户名
- `taskName`: 任务名称（或关键词）
- `exact`: 是否精确匹配（默认 false，模糊匹配）

**返回：** 匹配的任务数组

```typescript
// 模糊匹配：搜索包含"报告"的任务
const tasks1 = taskManager.findTasksByName('admin', '报告');
// 返回：["每日报告", "周报告", "月度报告生成"] 等

// 精确匹配：搜索名称完全为"每日报告"的任务
const tasks2 = taskManager.findTasksByName('admin', '每日报告', true);
// 返回：["每日报告"]

// 模糊匹配也会搜索任务描述
const tasks3 = taskManager.findTasksByName('admin', '销售数据');
// 返回：任务名称或描述中包含"销售数据"的所有任务
```

### createTask(task: ITask)
创建新任务。

### updateTask(task: ITask)
更新任务。

### deleteTask(taskId: string)
删除任务。

## 使用示例

```typescript
import { CronTaskManager } from '@xyxandwxx/tasks';
import { ITask, TaskType, RunAgentType } from '@xyxandwxx/common';

// 创建任务管理器实例
const taskManager = new CronTaskManager();

// ⚠️ 重要：项目启动时必须调用初始化函数
await taskManager.initialize();

// 创建一个定时任务
const task: ITask = {
    id: 'task-001',
    name: '每日报告',
    describe: '每天早上9点生成报告',
    type: TaskType.Cron,
    content: '请生成昨日数据报告',
    isEnabled: true,
    username: 'admin',
    runAgentInfo: {
        name: 'report-agent',
        type: RunAgentType.Agent
    },
    cron: '0 9 * * *' // 每天早上9点执行
};

// 创建任务
await taskManager.createTask(task);

// 获取所有任务
const tasks = taskManager.getTasks();

// 获取单个任务
const myTask = taskManager.getTask('task-001');

// 更新任务
task.cron = '0 10 * * *'; // 改为早上10点
await taskManager.updateTask(task);

// 禁用任务
task.isEnabled = false;
await taskManager.updateTask(task);

// 删除任务
await taskManager.deleteTask('task-001');

// 销毁任务管理器（停止所有调度）
await taskManager.destroy();
```

## Cron 表达式格式

使用标准的 5 位 Cron 表达式：

```
*    *    *    *    *
┬    ┬    ┬    ┬    ┬
│    │    │    │    │
│    │    │    │    └── 星期几 (0-7, 0 和 7 都表示周日)
│    │    │    └────── 月份 (1-12)
│    │    └──────────── 日期 (1-31)
│    └────────────────── 小时 (0-23)
└──────────────────────── 分钟 (0-59)
```

### 常用表达式示例

```typescript
'*/5 * * * *'    // 每5分钟执行一次
'0 * * * *'      // 每小时执行一次
'0 9 * * *'      // 每天早上9点执行
'0 9 * * 1'      // 每周一早上9点执行
'0 0 1 * *'      // 每月1号凌晨执行
'0 9 1-7 * 1'    // 每月第一个周一早上9点执行
```

## 初始化

**重要**：在使用任务管理器之前，必须先调用 `initialize()` 方法：

```typescript
const taskManager = new CronTaskManager();

// 在项目启动时调用初始化
await taskManager.initialize();
```

`initialize()` 方法会：
1. 创建任务存储目录（如果不存在）
2. 加载所有用户的任务文件
3. 将任务加载到内存
4. 启动所有启用的 Cron 调度

## 线程安全

`CronTaskManager` 实现了以下线程安全机制：

1. **操作锁（Operation Lock）**：保护任务集合的并发访问，确保创建、更新、删除操作的原子性
2. **任务执行锁（Task Lock）**：防止同一个任务并发执行，如果任务还在运行中，新的调度会被跳过
3. **文件操作锁（File Lock）**：按用户隔离的文件锁，防止同一用户文件的并发读写
4. **任务调度隔离**：每个任务有独立的调度器，互不影响

## 任务执行流程

1. 任务到达调度时间
2. 检查任务是否启用
3. 尝试获取任务执行锁
4. 从 `workContextManager` 获取用户的最新 sessionId
   - 如果用户有现有会话，使用该 sessionId（保持会话上下文连续性）
   - 如果用户没有现有会话，创建新的 sessionId
5. 使用 `agentRuntime` 执行任务
6. 执行完成后释放锁

## 文件存储结构

```
config.rootDir/
└── tasks/
    ├── admin.json         # admin 用户的任务
    ├── user1.json         # user1 用户的任务
    └── user2.json         # user2 用户的任务
```

每个 JSON 文件包含该用户的任务数组：

```json
[
  {
    "id": "task-001",
    "name": "每日报告",
    "describe": "生成每日数据报告",
    "type": "cron",
    "content": "请生成昨日数据报告",
    "isEnabled": true,
    "username": "admin",
    "runAgentInfo": {
      "name": "report-agent",
      "type": "agent"
    },
    "cron": "0 9 * * *"
  }
]
```

## 会话管理

任务执行时会使用用户的会话上下文：

- **会话复用**：从 `workContextManager` 获取用户的最新 sessionId
  - 如果用户有现有会话，任务消息会发送到该会话，保持上下文连续性
  - 这意味着任务可以访问该会话的历史对话和工作流状态
- **新会话创建**：如果用户没有现有会话，会创建新的 sessionId
- **优势**：任务可以与用户的正常对话共享上下文，实现更智能的交互

详细信息请参考 [SESSION_MANAGEMENT.md](./SESSION_MANAGEMENT.md)。

## 注意事项

- ⚠️ **必须先调用 `initialize()`** 才能正常使用任务管理器
- 任务执行时会使用用户的最新会话 ID（如果存在）
- 任务内容（`content`）会作为消息发送给智能体
- 任务消息会加入到用户的会话历史中
- 如果任务正在执行，新的调度会被自动跳过
- Cron 表达式错误会在创建/更新任务时抛出异常
- 所有任务操作（创建、更新、删除）会自动保存到对应用户的文件
- 如果更新任务时改变了用户名，会同时更新两个用户的文件
- 建议在应用退出前调用 `destroy()` 方法清理资源
