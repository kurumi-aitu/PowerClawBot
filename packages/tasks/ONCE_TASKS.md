# 单次任务功能说明

## 概述

单次任务（Once Tasks）是一种特殊的任务类型，通过设置 `once: true` 标记。它们只会执行一次，执行完成后自动从系统中删除。

## 核心特性

### 1. 自动销毁
- 任务执行成功后，自动从内存中删除
- 自动从调度器中移除
- 自动从用户的任务文件中删除
- 即使执行失败，任务也会被删除

### 2. 逾期自动执行
- **创建时检测**：如果创建任务时已经逾期，立即在后台执行
- **启动时检测**：系统启动时加载任务，发现逾期的单次任务会立即执行
- **非阻塞执行**：逾期任务在后台执行，不阻塞主流程

### 3. 线程安全
- 使用任务执行锁，防止同一任务并发执行
- 在删除任务时自动获取操作锁
- 保证任务删除的原子性

## 使用场景

### 场景1：一次性提醒
```typescript
const reminder: ITask = {
    id: uuidv4(),
    name: '会议提醒',
    content: '30分钟后有会议',
    cron: '30 15 * * *',  // 今天下午3:30
    once: true,
    // ... 其他字段
};
```

### 场景2：定时任务
```typescript
const scheduledTask: ITask = {
    id: uuidv4(),
    name: '周报生成',
    content: '生成本周工作报告',
    cron: '0 18 * * 5',  // 每周五下午6点
    once: true,  // 只在下周五执行一次
    // ... 其他字段
};
```

### 场景3：延迟任务
```typescript
// 需要在特定时间点执行一次的任务
const delayedTask: ITask = {
    id: uuidv4(),
    name: '数据备份',
    content: '执行数据库备份',
    cron: '0 2 15 5 *',  // 5月15日凌晨2点
    once: true,
    // ... 其他字段
};
```

## 工作流程

### 正常执行流程
```
1. 创建任务 → 2. 任务被调度 → 3. 到达执行时间 → 4. 执行任务 → 5. 自动删除
```

### 逾期任务流程
```
1. 创建/加载任务 → 2. 检测到逾期 → 3. 立即执行（后台） → 4. 自动删除
```

## 逾期检测机制

### 检测逻辑
```typescript
private isTaskOverdue(task: ITask): boolean {
    if (!task.cron || !task.once) {
        return false;
    }

    try {
        // 将 5 位 cron 表达式转换为 6 位（添加秒字段）
        const cronExpressionWith6Fields = `0 ${task.cron}`;
        
        // 解析并获取下次执行时间
        const expression = CronExpressionParser.parse(cronExpressionWith6Fields);
        const nextExecution = expression.next().toDate();
        const now = new Date();

        // 如果下次执行时间早于当前时间，说明已逾期
        return nextExecution < now;
    } catch (error) {
        console.error(`Error checking if task is overdue:`, error);
        return false;
    }
}
```

### 检测时机
1. **创建任务时**（`createTask`）
   - 检查新创建的单次任务是否逾期
   - 如果逾期，立即执行而不是调度

2. **初始化时**（`initialize`）
   - 加载所有用户的任务
   - 筛选出逾期的单次任务
   - 批量在后台执行

## 执行与删除流程

### executeTask 方法
```typescript
private async executeTask(task: ITask): Promise<void> {
    // 1. 检查任务是否启用
    // 2. 获取任务执行锁
    // 3. 执行任务
    // 4. 如果是单次任务，删除任务
    // 5. 释放任务执行锁
    
    try {
        // ... 执行任务
        
        // 单次任务执行后自动删除
        if (task.once) {
            await this.deleteTask(task.id);
        }
    } catch (error) {
        // 即使执行失败，单次任务也要删除
        if (task.once) {
            await this.deleteTask(task.id);
        }
    }
}
```

### 调度器的特殊处理
```typescript
private scheduleTask(task: ITask): void {
    const scheduledTask = cron.schedule(task.cron, () => {
        this.executeTask(task);
        
        // 单次任务执行后立即停止调度（额外保护）
        if (task.once) {
            this.unscheduleTask(task.id);
        }
    });
}
```

## 注意事项

### 1. Cron 表达式格式差异
- **node-cron**：使用 5 位格式 `分 时 日 月 周`
- **cron-parser**：使用 6 位格式 `秒 分 时 日 月 周`
- 系统会自动在前面添加秒字段进行转换

### 2. 执行失败也会删除
单次任务即使执行失败也会被删除，这是设计决策：
- 避免失败的任务反复执行
- 保持系统清洁
- 如需重试，应创建新的单次任务

### 3. 后台执行
逾期任务在后台执行，不会阻塞：
```typescript
// 不会等待执行完成
this.executeTask(task).catch(error => {
    console.error('Error executing overdue task:', error);
});
```

### 4. 文件持久化
- 单次任务也会保存到文件
- 执行完成后从文件中删除
- 系统重启时会重新加载并检测逾期

## 常见问题

### Q1: 单次任务执行失败会怎样？
A: 任务会被删除，不会重试。如需重试机制，需要在应用层实现。

### Q2: 如何知道单次任务是否执行成功？
A: 可以通过日志查看，或在 `executeTask` 中添加回调/事件通知。

### Q3: 逾期很久的任务会执行吗？
A: 会。无论逾期多久，只要系统启动时发现逾期的单次任务，都会执行。

### Q4: 可以取消正在执行的单次任务吗？
A: 任务一旦开始执行就无法取消。可以在执行前删除任务来避免执行。

### Q5: 单次任务和 once=false 的区别？
A:
- `once: true`：执行一次后自动删除
- `once: false`：按 cron 表达式周期执行，永久有效

## 最佳实践

### 1. 使用明确的时间
```typescript
// 好：明确的时间点
cron: '0 9 2 5 *',  // 5月2日早上9点

// 不推荐：周期性表达式用于单次任务
cron: '0 9 * * *',  // 每天早上9点（单次任务会在最近的一次执行后删除）
```

### 2. 错误处理
```typescript
try {
    await taskManager.createTask(onceTask);
} catch (error) {
    console.error('创建单次任务失败:', error);
    // 处理错误...
}
```

### 3. 日志记录
所有单次任务的执行都会记录日志：
```
[CronTaskManager] Executing task: 任务名称 (task-id) [ONCE]
[CronTaskManager] Task task-id is a one-time task, deleting after execution...
[CronTaskManager] One-time task task-id has been deleted
```

## 示例代码

完整的单次任务使用示例请参考 [EXAMPLE.md](./EXAMPLE.md)。
