# CronTaskToolLibrary - 定时任务工具库

## 概述

`CronTaskToolLibrary` 提供了一套完整的定时任务管理工具，允许智能体帮助用户创建、查询、更新和删除定时任务。

## 工具列表

### 1. createCronTask - 创建定时任务

创建一个新的定时任务，支持周期性任务和单次任务。

**参数：**
- `name` (必需): 任务名称
- `describe` (必需): 任务描述
- `content` (必需): 任务内容，即要发送给智能体的消息
- `cron` (必需): cron 表达式，格式：`分 时 日 月 周`
- `agentName` (可选): 执行任务的智能体名称，默认使用当前智能体
- `once` (可选): 是否为单次任务，默认 false
- `isEnabled` (可选): 是否启用任务，默认 true

**返回：**
```json
{
  "success": true,
  "message": "任务创建成功",
  "taskId": "uuid",
  "taskName": "任务名称",
  "cron": "0 9 * * *",
  "once": false,
  "nextExecution": "每天 9:00 执行"
}
```

**示例对话：**
```
用户: 帮我创建一个定时任务，每天早上9点生成数据报告
智能体: 好的，我来为您创建定时任务
[调用 createCronTask]
智能体: 已为您创建定时任务"每日数据报告"，将在每天早上9:00自动执行
```

### 2. listCronTasks - 查询所有任务

查询当前用户的所有定时任务列表。

**参数：** 无

**返回：**
```json
{
  "success": true,
  "message": "找到 3 个任务",
  "count": 3,
  "tasks": [
    {
      "id": "uuid",
      "name": "每日报告",
      "describe": "生成每日数据报告",
      "content": "生成昨天的数据报告",
      "cron": "0 9 * * *",
      "once": false,
      "isEnabled": true,
      "agentName": "report-agent"
    }
  ]
}
```

**示例对话：**
```
用户: 我有哪些定时任务？
智能体: 让我帮您查询
[调用 listCronTasks]
智能体: 您目前有3个定时任务：
1. 每日报告 - 每天9:00执行
2. 周报生成 - 每周五18:00执行  
3. 系统备份 - 每天凌晨2:00执行
```

### 3. getCronTask - 查询单个任务

根据任务ID查询任务的详细信息。

**参数：**
- `taskId` (必需): 任务ID

**返回：**
```json
{
  "success": true,
  "task": {
    "id": "uuid",
    "name": "每日报告",
    "describe": "生成每日数据报告",
    "content": "生成昨天的数据报告",
    "cron": "0 9 * * *",
    "once": false,
    "isEnabled": true,
    "agentName": "report-agent",
    "type": "cron"
  }
}
```

### 4. updateCronTask - 更新任务

更新现有任务的信息。

**参数：**
- `taskId` (必需): 任务ID
- `name` (可选): 新的任务名称
- `describe` (可选): 新的任务描述
- `content` (可选): 新的任务内容
- `cron` (可选): 新的 cron 表达式
- `isEnabled` (可选): 是否启用
- `agentName` (可选): 新的智能体名称

**返回：**
```json
{
  "success": true,
  "message": "任务更新成功",
  "taskId": "uuid",
  "taskName": "每日报告"
}
```

**示例对话：**
```
用户: 把每日报告的时间改到早上10点
智能体: 好的，我来修改
[调用 updateCronTask，cron: "0 10 * * *"]
智能体: 已将"每日报告"的执行时间修改为每天早上10:00
```

### 5. deleteCronTask - 删除任务

删除指定的定时任务。

**参数：**
- `taskId` (必需): 任务ID

**返回：**
```json
{
  "success": true,
  "message": "任务删除成功",
  "taskId": "uuid",
  "taskName": "每日报告"
}
```

**示例对话：**
```
用户: 删除每日报告任务
智能体: [先查询任务ID，然后调用 deleteCronTask]
智能体: 已删除定时任务"每日报告"
```

### 6. toggleCronTask - 启用/禁用任务

启用或禁用指定的定时任务。

**参数：**
- `taskId` (必需): 任务ID
- `enabled` (必需): true 为启用，false 为禁用

**返回：**
```json
{
  "success": true,
  "message": "任务已启用",
  "taskId": "uuid",
  "taskName": "每日报告",
  "isEnabled": true
}
```

**示例对话：**
```
用户: 暂停每日报告任务
智能体: [调用 toggleCronTask，enabled: false]
智能体: 已禁用"每日报告"任务，它将不再自动执行
```

## Cron 表达式说明

### 格式
```
分钟 小时 日期 月份 星期
*    *    *    *    *
```

### 常用示例

```javascript
// 每天早上9点
"0 9 * * *"

// 每天早上9点和下午5点
"0 9,17 * * *"

// 每5分钟
"*/5 * * * *"

// 每小时
"0 * * * *"

// 工作日早上9点
"0 9 * * 1-5"

// 每周一早上9点
"0 9 * * 1"

// 每月1号凌晨2点
"0 2 1 * *"

// 每天凌晨0点
"0 0 * * *"
```

### 字段说明

- **分钟**: 0-59
- **小时**: 0-23
- **日期**: 1-31
- **月份**: 1-12
- **星期**: 0-7 (0和7都表示周日，1-6表示周一到周六)

### 特殊字符

- `*`: 任意值
- `,`: 多个值，例如 `1,3,5`
- `-`: 范围，例如 `1-5`
- `/`: 间隔，例如 `*/5` 表示每5个单位

## 使用场景示例

### 场景1：创建每日报告

```
用户: 帮我设置一个定时任务，每天早上9点生成销售数据报告
智能体: [调用 createCronTask]
  - name: "每日销售报告"
  - describe: "生成每日销售数据统计报告"
  - content: "请生成昨日的销售数据报告，包括销售额、订单量和转化率"
  - cron: "0 9 * * *"
  - once: false
```

### 场景2：创建单次提醒

```
用户: 明天下午3点提醒我开会
智能体: [调用 createCronTask]
  - name: "会议提醒"
  - describe: "明天下午3点的会议提醒"
  - content: "提醒：下午3点有重要会议"
  - cron: "0 15 2 5 *"  // 假设明天是5月2日
  - once: true  // 单次任务
```

### 场景3：修改任务时间

```
用户: 把每日报告的时间改到早上10点
智能体: 
  1. [调用 listCronTasks] 查找"每日报告"的ID
  2. [调用 updateCronTask] 更新 cron 为 "0 10 * * *"
```

### 场景4：查看所有任务

```
用户: 我设置了哪些定时任务？
智能体: [调用 listCronTasks]
返回：
  - 每日报告 (每天10:00)
  - 周报生成 (每周五18:00)
  - 系统健康检查 (每5分钟)
```

## 权限控制

- 每个用户只能查看、修改、删除自己创建的任务
- 任务会自动关联到当前用户
- 跨用户访问会返回权限错误

## 注意事项

1. **Cron 表达式验证**
   - 创建和更新任务时会验证 cron 表达式
   - 无效的表达式会返回错误信息

2. **单次任务**
   - 设置 `once: true` 的任务执行后会自动删除
   - 适用于一次性提醒和通知

3. **逾期任务**
   - 单次任务如果创建时已逾期，会立即执行
   - 系统重启后也会检测并执行逾期的单次任务

4. **智能体选择**
   - 如果不指定 `agentName`，使用当前对话的智能体
   - 可以指定其他智能体来执行任务

5. **会话上下文**
   - 任务执行时会使用用户的最新会话ID
   - 任务消息会加入到用户的会话历史中
   - 智能体可以访问历史对话内容

## 错误处理

所有工具都会返回统一的错误格式：

```json
{
  "success": false,
  "message": "错误描述"
}
```

常见错误：
- "任务管理器未初始化": 系统未正确初始化
- "无法获取用户信息": 上下文中缺少用户信息
- "无效的 cron 表达式": cron 格式错误
- "任务不存在": 指定的任务ID不存在
- "无权访问该任务": 尝试访问其他用户的任务

## 集成到系统

确保在系统启动时：

1. 初始化 `CronTaskManager`
2. 调用 `taskManager.initialize()` 加载所有任务
3. 注册 `CronTaskToolLibrary` 到工具管理器

```typescript
// 初始化任务管理器
const taskManager = new CronTaskManager();
await taskManager.initialize();

// 注册工具库
const cronTaskTools = new CronTaskToolLibrary();
toolsManager.registerLibrary(cronTaskTools);
```
