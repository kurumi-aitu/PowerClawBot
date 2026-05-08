# 任务搜索功能

## 概述

`findTasksByName` 方法提供了灵活的任务搜索功能，支持精确匹配和模糊匹配两种模式。

## 方法签名

```typescript
findTasksByName(username: string, taskName: string, exact?: boolean): ITask[]
```

## 参数说明

- **username** (string): 用户名，只搜索该用户的任务
- **taskName** (string): 任务名称或搜索关键词
- **exact** (boolean, 可选): 是否精确匹配
  - `true`: 精确匹配，任务名称必须完全相同（不区分大小写）
  - `false` (默认): 模糊匹配，任务名称或描述包含关键词即可

## 返回值

返回匹配的任务数组 `ITask[]`，如果没有找到则返回空数组 `[]`。

## 匹配规则

### 模糊匹配 (exact = false)

模糊匹配会搜索：
1. **任务名称** (`task.name`)
2. **任务描述** (`task.describe`)

只要任务名称或描述中包含搜索关键词，就会被匹配到。

**特点：**
- 不区分大小写
- 支持部分匹配
- 同时搜索名称和描述

### 精确匹配 (exact = true)

精确匹配只搜索任务名称，且名称必须完全相同。

**特点：**
- 不区分大小写
- 只匹配任务名称
- 必须完全相同

## 使用示例

### 示例1：模糊搜索

```typescript
// 假设用户 'admin' 有以下任务：
// 1. name: "每日销售报告", describe: "生成每日销售数据统计"
// 2. name: "周报生成", describe: "生成周度销售报告"
// 3. name: "系统备份", describe: "执行数据库备份"
// 4. name: "销售数据清洗", describe: "清洗原始销售数据"

// 搜索包含"报告"的任务
const tasks1 = taskManager.findTasksByName('admin', '报告');
// 结果: ["每日销售报告", "周报生成"]
// 原因: 第1个任务名称包含"报告"，第2个任务描述包含"报告"

// 搜索包含"销售"的任务
const tasks2 = taskManager.findTasksByName('admin', '销售');
// 结果: ["每日销售报告", "周报生成", "销售数据清洗"]
// 原因: 三个任务的名称或描述都包含"销售"

// 搜索包含"备份"的任务
const tasks3 = taskManager.findTasksByName('admin', '备份');
// 结果: ["系统备份"]
```

### 示例2：精确搜索

```typescript
// 使用相同的任务数据

// 精确搜索"每日销售报告"
const tasks1 = taskManager.findTasksByName('admin', '每日销售报告', true);
// 结果: ["每日销售报告"]

// 精确搜索"报告"（不会匹配到任何任务）
const tasks2 = taskManager.findTasksByName('admin', '报告', true);
// 结果: []
// 原因: 没有任务的名称完全等于"报告"

// 精确搜索（不区分大小写）
const tasks3 = taskManager.findTasksByName('admin', '每日销售报告', true);
const tasks4 = taskManager.findTasksByName('admin', '每日销售报告', true);
// tasks3 和 tasks4 的结果相同，都是 ["每日销售报告"]
```

### 示例3：实际应用场景

```typescript
// 场景1：用户想找所有报告类任务
function findReportTasks(username: string) {
    const tasks = taskManager.findTasksByName(username, '报告');
    console.log(`找到 ${tasks.length} 个报告任务：`);
    tasks.forEach(task => {
        console.log(`- ${task.name} (${task.cron})`);
    });
    return tasks;
}

// 场景2：检查是否已存在同名任务（避免重复创建）
function isTaskNameExists(username: string, taskName: string): boolean {
    const tasks = taskManager.findTasksByName(username, taskName, true);
    return tasks.length > 0;
}

// 使用示例
if (isTaskNameExists('admin', '每日报告')) {
    console.log('任务已存在，请使用其他名称');
} else {
    // 创建新任务...
}

// 场景3：智能搜索建议
function searchTasksWithSuggestions(username: string, keyword: string) {
    // 先尝试精确匹配
    let tasks = taskManager.findTasksByName(username, keyword, true);
    
    if (tasks.length > 0) {
        console.log('找到精确匹配的任务：');
        tasks.forEach(task => console.log(`- ${task.name}`));
    } else {
        // 如果精确匹配没找到，尝试模糊匹配
        tasks = taskManager.findTasksByName(username, keyword, false);
        
        if (tasks.length > 0) {
            console.log(`没有找到名为"${keyword}"的任务，您是否在找：`);
            tasks.forEach(task => console.log(`- ${task.name}`));
        } else {
            console.log('没有找到相关任务');
        }
    }
    
    return tasks;
}

// 场景4：按关键词分组查找
function findTasksByCategory(username: string) {
    return {
        reports: taskManager.findTasksByName(username, '报告'),
        backups: taskManager.findTasksByName(username, '备份'),
        cleanup: taskManager.findTasksByName(username, '清理'),
        analysis: taskManager.findTasksByName(username, '分析')
    };
}

const categories = findTasksByCategory('admin');
console.log(`报告类任务: ${categories.reports.length} 个`);
console.log(`备份类任务: ${categories.backups.length} 个`);
console.log(`清理类任务: ${categories.cleanup.length} 个`);
console.log(`分析类任务: ${categories.analysis.length} 个`);
```

### 示例4：与其他方法结合使用

```typescript
// 查找并更新所有包含"报告"的任务
async function updateReportTaskTime(username: string, newCron: string) {
    const tasks = taskManager.findTasksByName(username, '报告');
    
    for (const task of tasks) {
        task.cron = newCron;
        await taskManager.updateTask(task);
        console.log(`已更新任务: ${task.name}`);
    }
    
    console.log(`共更新了 ${tasks.length} 个报告任务的执行时间`);
}

// 查找并禁用所有测试任务
async function disableTestTasks(username: string) {
    const tasks = taskManager.findTasksByName(username, '测试');
    
    for (const task of tasks) {
        task.isEnabled = false;
        await taskManager.updateTask(task);
    }
    
    console.log(`已禁用 ${tasks.length} 个测试任务`);
}

// 查找并删除所有临时任务
async function deleteTemporaryTasks(username: string) {
    const tasks = taskManager.findTasksByName(username, '临时');
    
    for (const task of tasks) {
        await taskManager.deleteTask(task.id);
        console.log(`已删除临时任务: ${task.name}`);
    }
    
    console.log(`共删除了 ${tasks.length} 个临时任务`);
}
```

## 性能考虑

1. **时间复杂度**: O(n)，其中 n 是该用户的任务数量
2. **空间复杂度**: O(m)，其中 m 是匹配的任务数量
3. **优化建议**:
   - 用户任务数量通常不会很大，性能可以接受
   - 如果需要频繁搜索，可以考虑添加索引

## 注意事项

1. **用户隔离**
   - 只搜索指定用户的任务
   - 不会返回其他用户的任务

2. **大小写不敏感**
   - 搜索时不区分大小写
   - "报告"、"报告"、"REPORT" 都能匹配

3. **空字符串搜索**
   - 如果 `taskName` 为空字符串，精确匹配会返回空数组
   - 模糊匹配会返回该用户的所有任务

4. **返回值是新数组**
   - 返回的是任务对象的引用数组
   - 修改数组不会影响内部存储
   - 但修改数组中的任务对象会影响实际任务

## 最佳实践

### 1. 命名规范

为了更好地利用搜索功能，建议使用规范的任务命名：

```typescript
// 好的命名方式
"每日销售报告"
"周度财务报告"
"月度用户分析"
"系统数据备份"

// 不推荐的命名
"task1"
"job"
"定时任务"
```

### 2. 使用描述字段

充分利用描述字段，因为模糊搜索会同时搜索名称和描述：

```typescript
const task: ITask = {
    name: "数据处理",
    describe: "处理销售、订单、用户等数据，生成统计报告",
    // ...
};

// 可以通过"销售"、"订单"、"用户"、"报告"等关键词找到这个任务
```

### 3. 搜索前验证

```typescript
function safeSearch(username: string, taskName: string, exact?: boolean) {
    // 验证参数
    if (!username || !taskName) {
        console.error('用户名和任务名称不能为空');
        return [];
    }
    
    // 执行搜索
    const tasks = taskManager.findTasksByName(username, taskName.trim(), exact);
    
    // 记录日志
    console.log(`搜索关键词: "${taskName}", 找到 ${tasks.length} 个任务`);
    
    return tasks;
}
```

### 4. 提供搜索反馈

```typescript
function searchWithFeedback(username: string, keyword: string) {
    const tasks = taskManager.findTasksByName(username, keyword);
    
    if (tasks.length === 0) {
        console.log(`没有找到包含"${keyword}"的任务`);
        console.log('提示：搜索会匹配任务名称和描述');
        
        // 可以提供相关建议
        const allTasks = taskManager.getTasks()
            .filter(t => t.username === username);
        console.log(`您共有 ${allTasks.length} 个任务`);
    } else {
        console.log(`找到 ${tasks.length} 个相关任务：`);
        tasks.forEach((task, index) => {
            console.log(`${index + 1}. ${task.name} - ${task.describe}`);
        });
    }
    
    return tasks;
}
```

## 与智能体工具集成

可以在 `CronTaskToolLibrary` 中添加搜索工具：

```typescript
new SimpleTool(
    "searchCronTasks",
    "根据关键词搜索定时任务",
    [
        { name: "keyword", type: "string", description: "搜索关键词", required: true },
        { name: "exact", type: "boolean", description: "是否精确匹配", required: false, default: false }
    ],
    this,
    async (context: ToolCallContext, args: Record<string, any>) => {
        const username = context.context?.workflowPromptContext?.session?.user.username;
        if (!username) {
            return { success: false, message: "无法获取用户信息" };
        }
        
        const keyword = args["keyword"];
        const exact = args["exact"] || false;
        
        const tasks = this.taskManager.findTasksByName(username, keyword, exact);
        
        return {
            success: true,
            message: `找到 ${tasks.length} 个任务`,
            count: tasks.length,
            tasks: tasks.map(task => ({
                id: task.id,
                name: task.name,
                describe: task.describe,
                cron: task.cron
            }))
        };
    }
);
```
