# API 变更说明

## 概述

所有 `ITaskManager` 接口方法现在都基于用户名进行操作，确保用户只能访问和操作自己的任务。

## 接口变更

### getTasks(username?: string)

**旧接口：**
```typescript
getTasks(): ITask[]
```

**新接口：**
```typescript
getTasks(username?: string): ITask[]
```

**变更说明：**
- 添加了可选的 `username` 参数
- 如果提供 `username`，只返回该用户的任务
- 如果不提供 `username`，返回所有任务（用于管理员或系统级操作）

**使用示例：**
```typescript
// 获取所有任务
const allTasks = taskManager.getTasks();

// 获取特定用户的任务
const userTasks = taskManager.getTasks('admin');
```

---

### getTask(username: string, taskId: string)

**旧接口：**
```typescript
getTask(taskId: string): ITask | undefined
```

**新接口：**
```typescript
getTask(username: string, taskId: string): ITask | undefined
```

**变更说明：**
- **必需**提供 `username` 参数
- 只有当任务属于该用户时才返回任务
- 如果任务不存在或不属于该用户，返回 `undefined`

**使用示例：**
```typescript
// 获取用户的任务
const task = taskManager.getTask('admin', 'task-123');

if (task) {
    console.log('找到任务:', task.name);
} else {
    console.log('任务不存在或无权访问');
}
```

---

### createTask(task: ITask)

**接口不变：**
```typescript
createTask(task: ITask): Promise<ITask>
```

**说明：**
- 用户名从 `task.username` 字段获取
- 任务会自动保存到对应用户的文件中

---

### updateTask(username: string, task: ITask)

**旧接口：**
```typescript
updateTask(task: ITask): Promise<ITask>
```

**新接口：**
```typescript
updateTask(username: string, task: ITask): Promise<ITask>
```

**变更说明：**
- **必需**提供 `username` 参数
- 会验证任务所有权，只有任务的原所有者才能更新
- 如果用户无权更新任务，会抛出异常

**使用示例：**
```typescript
// 更新任务
const task = taskManager.getTask('admin', 'task-123');
if (task) {
    task.cron = '0 10 * * *';
    await taskManager.updateTask('admin', task);
}
```

**错误处理：**
```typescript
try {
    await taskManager.updateTask('user1', task);
} catch (error) {
    // Error: User user1 does not have permission to update task xxx
}
```

---

### deleteTask(username: string, taskId: string)

**旧接口：**
```typescript
deleteTask(taskId: string): Promise<void>
```

**新接口：**
```typescript
deleteTask(username: string, taskId: string): Promise<void>
```

**变更说明：**
- **必需**提供 `username` 参数
- 会验证任务所有权，只有任务的所有者才能删除
- 如果用户无权删除任务，会抛出异常

**使用示例：**
```typescript
// 删除任务
await taskManager.deleteTask('admin', 'task-123');
```

**错误处理：**
```typescript
try {
    await taskManager.deleteTask('user1', 'task-123');
} catch (error) {
    // Error: User user1 does not have permission to delete task task-123
}
```

---

### deleteTaskByName(username: string, taskName: string, exact?: boolean) - 新增

**新接口：**
```typescript
deleteTaskByName(username: string, taskName: string, exact?: boolean): Promise<number>
```

**参数：**
- `username`: 用户名
- `taskName`: 任务名称
- `exact`: 是否精确匹配，默认 `true`

**返回：**
- 删除的任务数量

**使用场景：**
1. **精确删除**（默认）：删除指定名称的任务
2. **批量删除**：删除所有包含关键词的任务

**使用示例：**

```typescript
// 精确删除：删除名为"每日报告"的任务
const count1 = await taskManager.deleteTaskByName('admin', '每日报告');
console.log(`删除了 ${count1} 个任务`);

// 模糊删除：删除所有包含"测试"的任务
const count2 = await taskManager.deleteTaskByName('admin', '测试', false);
console.log(`删除了 ${count2} 个测试任务`);

// 批量删除临时任务
const count3 = await taskManager.deleteTaskByName('admin', '临时', false);
console.log(`删除了 ${count3} 个临时任务`);
```

**安全性：**
- 只能删除指定用户的任务
- 不会影响其他用户的任务
- 删除操作会记录日志

---

### findTasksByName(username: string, taskName: string, exact?: boolean)

**接口不变：**
```typescript
findTasksByName(username: string, taskName: string, exact?: boolean): ITask[]
```

**说明：**
- 已有接口，用于搜索任务
- 详见 [SEARCH_TASKS.md](./SEARCH_TASKS.md)

---

## 权限验证

### 自动权限检查

所有需要操作特定任务的方法都会自动检查权限：

| 方法 | 权限检查 |
|------|---------|
| `getTask` | ✅ 只返回用户自己的任务 |
| `updateTask` | ✅ 验证任务所有权，无权则抛异常 |
| `deleteTask` | ✅ 验证任务所有权，无权则抛异常 |
| `deleteTaskByName` | ✅ 只删除用户自己的任务 |
| `findTasksByName` | ✅ 只搜索用户自己的任务 |

### 错误信息

权限验证失败时的错误信息：

```typescript
// getTask - 返回 undefined（静默失败）
const task = taskManager.getTask('user1', 'task-123');
// task === undefined（如果任务不属于 user1）

// updateTask - 抛出异常
try {
    await taskManager.updateTask('user1', task);
} catch (error) {
    // Error: User user1 does not have permission to update task task-123
}

// deleteTask - 抛出异常
try {
    await taskManager.deleteTask('user1', 'task-123');
} catch (error) {
    // Error: User user1 does not have permission to delete task task-123
}

// deleteTaskByName - 返回 0（没有删除任何任务）
const count = await taskManager.deleteTaskByName('user1', '其他用户的任务');
// count === 0
```

---

## 迁移指南

### 1. 更新 getTasks 调用

**之前：**
```typescript
const allTasks = taskManager.getTasks();
const userTasks = allTasks.filter(task => task.username === 'admin');
```

**现在：**
```typescript
const userTasks = taskManager.getTasks('admin');
```

### 2. 更新 getTask 调用

**之前：**
```typescript
const task = taskManager.getTask('task-123');
```

**现在：**
```typescript
const task = taskManager.getTask('admin', 'task-123');
```

### 3. 更新 updateTask 调用

**之前：**
```typescript
await taskManager.updateTask(task);
```

**现在：**
```typescript
await taskManager.updateTask('admin', task);
```

### 4. 更新 deleteTask 调用

**之前：**
```typescript
await taskManager.deleteTask('task-123');
```

**现在：**
```typescript
await taskManager.deleteTask('admin', 'task-123');
```

### 5. 使用新的 deleteTaskByName

**场景：根据任务名称删除**

```typescript
// 之前需要先搜索再删除
const tasks = taskManager.findTasksByName('admin', '每日报告', true);
for (const task of tasks) {
    await taskManager.deleteTask(task.id);
}

// 现在一步完成
await taskManager.deleteTaskByName('admin', '每日报告');
```

---

## 最佳实践

### 1. 从上下文获取用户名

```typescript
function handleTaskOperation(context: ToolCallContext, taskId: string) {
    const username = context.context?.workflowPromptContext?.session?.user.username;
    
    if (!username) {
        throw new Error('无法获取用户信息');
    }
    
    const task = taskManager.getTask(username, taskId);
    return task;
}
```

### 2. 安全的任务更新

```typescript
async function safeUpdateTask(username: string, taskId: string, updates: Partial<ITask>) {
    // 先获取任务（自动验证所有权）
    const task = taskManager.getTask(username, taskId);
    
    if (!task) {
        throw new Error('任务不存在或无权访问');
    }
    
    // 应用更新
    const updatedTask = { ...task, ...updates };
    
    // 更新任务（再次验证所有权）
    await taskManager.updateTask(username, updatedTask);
}
```

### 3. 批量删除任务

```typescript
async function deleteTasksByCategory(username: string, category: string) {
    // 使用 deleteTaskByName 批量删除
    const count = await taskManager.deleteTaskByName(username, category, false);
    console.log(`删除了 ${count} 个 ${category} 类任务`);
    return count;
}

// 使用示例
await deleteTasksByCategory('admin', '测试');
await deleteTasksByCategory('admin', '临时');
```

### 4. 任务名称冲突检查

```typescript
async function createUniqueTask(username: string, task: ITask) {
    // 检查是否已存在同名任务
    const existing = taskManager.findTasksByName(username, task.name, true);
    
    if (existing.length > 0) {
        throw new Error(`任务 "${task.name}" 已存在`);
    }
    
    // 创建任务
    return await taskManager.createTask(task);
}
```

---

## 性能影响

### getTasks 优化

- 添加了可选的用户名过滤
- 对于大量任务的场景，建议始终提供 `username` 参数
- 避免不必要的全量数据加载

### getTask 权限检查

- 增加了一次所有权验证
- 时间复杂度仍为 O(1)
- 对性能影响可忽略

### deleteTaskByName 性能

- 时间复杂度：O(n)，n 为用户的任务数量
- 批量删除时比循环调用 `deleteTask` 更高效
- 只需一次文件保存操作

---

## 兼容性说明

### 破坏性变更

以下方法签名发生了变化，需要更新所有调用代码：

- ✅ `getTask` - 添加了必需的 `username` 参数
- ✅ `updateTask` - 添加了必需的 `username` 参数
- ✅ `deleteTask` - 添加了必需的 `username` 参数

### 新增功能

- ✅ `deleteTaskByName` - 全新方法，根据名称删除任务
- ✅ `getTasks` - 添加了可选的 `username` 参数（向后兼容）
