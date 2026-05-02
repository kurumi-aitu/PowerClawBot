# CronTaskManager 使用示例

## 完整的使用流程

### 1. 项目启动时初始化

```typescript
import { CronTaskManager } from '@xyxandwxx/tasks';

// 在项目启动时
async function initializeApp() {
    const taskManager = new CronTaskManager();
    
    // 必须先调用初始化
    await taskManager.initialize();
    
    console.log('任务管理器已初始化');
    console.log('所有任务已从磁盘加载并开始调度');
    
    return taskManager;
}
```

### 2. 创建定时任务

```typescript
import { ITask, TaskType, RunAgentType } from '@xyxandwxx/common';
import { v4 as uuidv4 } from 'uuid';

// 创建一个每天早上9点执行的报告任务
const dailyReportTask: ITask = {
    id: uuidv4(),
    name: '每日数据报告',
    describe: '生成并发送每日数据统计报告',
    type: TaskType.Cron,
    content: '请分析昨天的数据，生成详细的统计报告，包括用户活跃度、系统性能指标和关键业务数据。',
    isEnabled: true,
    username: 'admin',
    runAgentInfo: {
        name: 'data-analyst-agent',
        type: RunAgentType.Agent
    },
    cron: '0 9 * * *' // 每天早上9点
};

// 创建任务（会自动保存到 rootDir/tasks/admin.json）
await taskManager.createTask(dailyReportTask);
```

### 3. 创建更多示例任务

```typescript
// 每5分钟检查系统健康状态
const healthCheckTask: ITask = {
    id: uuidv4(),
    name: '系统健康检查',
    describe: '定期检查系统各组件的健康状态',
    type: TaskType.Cron,
    content: '检查所有服务的运行状态，如果发现异常请立即报告。',
    isEnabled: true,
    username: 'system',
    runAgentInfo: {
        name: 'monitor-agent',
        type: RunAgentType.Agent
    },
    cron: '*/5 * * * *' // 每5分钟
};

// 每周一早上10点生成周报
const weeklyReportTask: ITask = {
    id: uuidv4(),
    name: '周度总结报告',
    describe: '生成上周的工作总结和本周计划',
    type: TaskType.Cron,
    content: '请总结上周的工作成果，分析关键数据趋势，并提出本周的工作重点。',
    isEnabled: true,
    username: 'manager',
    runAgentInfo: {
        name: 'report-agent',
        type: RunAgentType.Agent
    },
    cron: '0 10 * * 1' // 每周一早上10点
};

// 每天凌晨2点执行数据备份
const backupTask: ITask = {
    id: uuidv4(),
    name: '数据库备份',
    describe: '执行数据库全量备份',
    type: TaskType.Cron,
    content: '请执行数据库备份操作，并验证备份文件的完整性。',
    isEnabled: true,
    username: 'admin',
    runAgentInfo: {
        name: 'backup-agent',
        type: RunAgentType.Agent
    },
    cron: '0 2 * * *' // 每天凌晨2点
};

await taskManager.createTask(healthCheckTask);
await taskManager.createTask(weeklyReportTask);
await taskManager.createTask(backupTask);
```

### 4. 创建单次任务

```typescript
// 单次任务 - 执行一次后自动删除
const reminderTask: ITask = {
    id: uuidv4(),
    name: '明天会议提醒',
    describe: '明天早上9点提醒开会',
    type: TaskType.Cron,
    content: '提醒：早上9点有重要会议，请准备会议资料。',
    isEnabled: true,
    username: 'admin',
    runAgentInfo: {
        name: 'reminder-agent',
        type: RunAgentType.Agent
    },
    cron: '0 9 2 5 *',  // 5月2日早上9点（假设明天是5月2日）
    once: true  // 🔥 单次任务标志
};

await taskManager.createTask(reminderTask);
// 任务会在指定时间执行一次，然后自动删除

// 创建一个已经逾期的单次任务（会立即执行）
const urgentTask: ITask = {
    id: uuidv4(),
    name: '紧急任务',
    describe: '需要立即执行的紧急任务',
    type: TaskType.Cron,
    content: '这是一个紧急任务，请立即处理。',
    isEnabled: true,
    username: 'admin',
    runAgentInfo: {
        name: 'urgent-agent',
        type: RunAgentType.Agent
    },
    cron: '0 8 * * *',  // 今天早上8点（假设现在是下午，已经逾期）
    once: true
};

// 如果当前时间晚于早上8点，任务会立即执行并删除
await taskManager.createTask(urgentTask);
```

### 5. 查询任务

```typescript
// 获取所有任务
const allTasks = taskManager.getTasks();
console.log(`总共有 ${allTasks.length} 个任务`);

// 获取特定用户的任务
const adminTasks = allTasks.filter(task => task.username === 'admin');
console.log(`admin 用户有 ${adminTasks.length} 个任务`);

// 获取启用的任务
const enabledTasks = allTasks.filter(task => task.isEnabled);
console.log(`有 ${enabledTasks.length} 个任务正在运行`);

// 获取单个任务
const task = taskManager.getTask(dailyReportTask.id);
if (task) {
    console.log(`任务：${task.name}，下次执行时间由 cron 表达式决定：${task.cron}`);
}

// 根据任务名称模糊搜索
const reportTasks = taskManager.findTasksByName('admin', '报告');
console.log(`找到 ${reportTasks.length} 个包含"报告"的任务`);
reportTasks.forEach(task => {
    console.log(`- ${task.name}: ${task.describe}`);
});

// 精确匹配任务名称
const exactMatch = taskManager.findTasksByName('admin', '每日数据报告', true);
if (exactMatch.length > 0) {
    console.log(`找到精确匹配的任务: ${exactMatch[0].name}`);
} else {
    console.log('没有找到精确匹配的任务');
}

// 根据描述中的关键词搜索
const salesTasks = taskManager.findTasksByName('admin', '销售');
console.log(`找到 ${salesTasks.length} 个与销售相关的任务`);
```

### 6. 更新任务

```typescript
// 修改任务的执行时间
const task = taskManager.getTask(dailyReportTask.id);
if (task) {
    task.cron = '0 10 * * *'; // 改为早上10点
    task.content = '请生成详细的数据报告，包括图表和分析建议。';
    
    // 更新任务（会自动保存到文件）
    await taskManager.updateTask(task);
    console.log('任务已更新');
}
```

### 7. 禁用/启用任务

```typescript
// 临时禁用任务
const task = taskManager.getTask(healthCheckTask.id);
if (task) {
    task.isEnabled = false;
    await taskManager.updateTask(task);
    console.log('健康检查任务已禁用');
}

// 重新启用任务
task.isEnabled = true;
await taskManager.updateTask(task);
console.log('健康检查任务已启用');
```

### 8. 删除任务

```typescript
// 删除任务（会自动从文件中删除）
await taskManager.deleteTask(backupTask.id);
console.log('备份任务已删除');
```

### 9. 应用关闭时清理

```typescript
// 在应用关闭时
async function shutdownApp() {
    console.log('正在关闭任务管理器...');
    await taskManager.destroy();
    console.log('任务管理器已关闭，所有调度已停止');
}

// 监听进程退出信号
process.on('SIGTERM', async () => {
    await shutdownApp();
    process.exit(0);
});

process.on('SIGINT', async () => {
    await shutdownApp();
    process.exit(0);
});
```

## 文件持久化示例

### 任务创建后的文件结构

```
/path/to/rootDir/
└── tasks/
    ├── admin.json      # 包含 dailyReportTask 和 backupTask
    ├── system.json     # 包含 healthCheckTask
    └── manager.json    # 包含 weeklyReportTask
```

### admin.json 文件内容示例

```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "每日数据报告",
    "describe": "生成并发送每日数据统计报告",
    "type": "cron",
    "content": "请生成详细的数据报告，包括图表和分析建议。",
    "isEnabled": true,
    "username": "admin",
    "runAgentInfo": {
      "name": "data-analyst-agent",
      "type": "agent"
    },
    "cron": "0 10 * * *"
  }
]
```

## 重启后自动恢复

当应用重启时：

```typescript
// 应用重启
const taskManager = new CronTaskManager();

// 调用 initialize() 会自动：
// 1. 读取 tasks/ 目录下的所有 JSON 文件
// 2. 加载所有用户的任务到内存
// 3. 为每个 cron 任务创建调度器
// 4. 启动所有 isEnabled=true 的任务
await taskManager.initialize();

console.log('所有任务已恢复，继续按计划执行');
```

## 常见 Cron 表达式

```typescript
// 测试用 - 每分钟执行
'* * * * *'

// 每5分钟
'*/5 * * * *'

// 每小时整点
'0 * * * *'

// 每天早上9点
'0 9 * * *'

// 每天早上9点和下午5点
'0 9,17 * * *'

// 工作日早上9点
'0 9 * * 1-5'

// 每周一早上9点
'0 9 * * 1'

// 每月1号凌晨2点
'0 2 1 * *'

// 每月最后一天不太好表示，建议用代码逻辑判断
```

## 错误处理

```typescript
try {
    const task: ITask = {
        id: uuidv4(),
        name: '测试任务',
        describe: '测试',
        type: TaskType.Cron,
        content: '测试内容',
        isEnabled: true,
        username: 'test',
        runAgentInfo: {
            name: 'test-agent',
            type: RunAgentType.Agent
        },
        cron: '0 9 * * *',
        once: false
    };
    
    await taskManager.createTask(task);
} catch (error) {
    if (error.message.includes('already exists')) {
        console.error('任务ID已存在');
    } else if (error.message.includes('Invalid cron expression')) {
        console.error('Cron 表达式无效');
    } else {
        console.error('创建任务失败:', error);
    }
}
```

## 单次任务完整示例

### 场景1：定时提醒（未来时间）

```typescript
// 假设现在是 2026-05-01 14:00
// 创建一个明天早上的提醒任务

const tomorrowReminder: ITask = {
    id: uuidv4(),
    name: '明天会议提醒',
    describe: '提醒明天的重要会议',
    type: TaskType.Cron,
    content: '明天早上9点有产品评审会议，请准备好演示文稿。',
    isEnabled: true,
    username: 'john',
    runAgentInfo: {
        name: 'notification-agent',
        type: RunAgentType.Agent
    },
    cron: '0 9 2 5 *',  // 5月2日早上9点
    once: true
};

await taskManager.createTask(tomorrowReminder);
// 任务会等待到明天早上9点执行，执行后自动删除
```

### 场景2：逾期任务（立即执行）

```typescript
// 假设现在是 2026-05-01 14:00
// 创建一个早上8点的任务（已经逾期）

const overdueTask: ITask = {
    id: uuidv4(),
    name: '早上的报告',
    describe: '早上8点应该生成的报告',
    type: TaskType.Cron,
    content: '生成今日数据报告',
    isEnabled: true,
    username: 'john',
    runAgentInfo: {
        name: 'report-agent',
        type: RunAgentType.Agent
    },
    cron: '0 8 * * *',  // 每天早上8点（今天的已经过了）
    once: true
};

// 创建后会立即在后台执行，不阻塞
await taskManager.createTask(overdueTask);
console.log('逾期任务已创建，正在后台执行...');

// 继续执行其他代码...
```

### 场景3：系统重启后执行逾期任务

```typescript
// 场景：昨天创建了一个今天早上8点的单次任务
// 但是服务器一直关机，直到现在（下午2点）才重启

// 1. 之前创建的任务（保存在文件中）
const morningTask: ITask = {
    id: 'task-001',
    name: '早上清理任务',
    type: TaskType.Cron,
    content: '清理临时文件',
    cron: '0 8 * * *',
    once: true,
    isEnabled: true,
    username: 'admin',
    runAgentInfo: {
        name: 'cleanup-agent',
        type: RunAgentType.Agent
    }
};
// 这个任务已经保存在 rootDir/tasks/admin.json

// 2. 系统重启，初始化任务管理器
const taskManager = new CronTaskManager();
await taskManager.initialize();

// 3. initialize() 会自动：
//    - 加载 admin.json 中的 task-001
//    - 检测到它是单次任务且已逾期
//    - 立即在后台执行
//    - 执行完成后自动删除

console.log('系统已启动，逾期的单次任务正在执行...');
```

### 场景4：周期任务 vs 单次任务对比

```typescript
// 周期任务：每天早上9点执行，永久有效
const dailyTask: ITask = {
    id: uuidv4(),
    name: '每日报告',
    type: TaskType.Cron,
    content: '生成每日数据报告',
    cron: '0 9 * * *',
    once: false,  // 周期任务
    isEnabled: true,
    username: 'admin',
    runAgentInfo: { name: 'report-agent', type: RunAgentType.Agent }
};

// 单次任务：只在明天早上9点执行一次
const onceTask: ITask = {
    id: uuidv4(),
    name: '明天的特殊报告',
    type: TaskType.Cron,
    content: '生成明天的特殊报告',
    cron: '0 9 2 5 *',  // 明天（5月2日）早上9点
    once: true,  // 单次任务
    isEnabled: true,
    username: 'admin',
    runAgentInfo: { name: 'report-agent', type: RunAgentType.Agent }
};

await taskManager.createTask(dailyTask);  // 每天都会执行
await taskManager.createTask(onceTask);   // 只执行一次后自动删除
```

### 单次任务的生命周期

```typescript
// 1. 创建单次任务
const task = {
    id: 'once-001',
    cron: '0 10 * * *',  // 早上10点
    once: true,
    // ... 其他字段
};

// 2. 任务被调度
await taskManager.createTask(task);
console.log('任务已创建并调度');

// 3. 到达执行时间（早上10点）
//    - 任务开始执行
//    - 调用 agentRuntime.run()
//    - 执行完成

// 4. 执行完成后自动删除
//    - 从内存中删除（tasks Map）
//    - 从调度器中删除（scheduledTasks Map）
//    - 从文件中删除（user.json）
//    - 任务不复存在

// 如果查询任务，会返回 undefined
const deletedTask = taskManager.getTask('once-001');
console.log(deletedTask);  // undefined
```
