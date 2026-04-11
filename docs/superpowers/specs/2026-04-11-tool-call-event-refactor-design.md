# 工具调用事件重构设计文档

**日期：** 2026-04-11  
**版本：** 1.0  
**需求来源：** packages/gateway/historys/commit_4.md

## 1. 概述

### 1.1 目标

将工具调用事件的处理逻辑从 `packages/prompt` 移动到 `packages/execute`，并扩展事件类型为三个阶段：
- **工具调用前**（toolCallBefore）：展示工具名称、参数和加载动画
- **工具调用成功**（toolCallSuccess）：展示执行结果
- **工具调用失败**（toolCallFailed）：展示错误信息

同时优化前端展示，添加工具调用状态动画，并对参数和结果进行字符截断以减少带宽消耗。

### 1.2 核心原则

- **职责分离**：`AgentBuildMessageContext` 负责工具执行，`AgentRuntime` 负责事件推送
- **完全异步**：三个阶段的事件实时推送，前端即时响应
- **带宽优化**：成功/失败事件不重复传输参数，参数和结果在后端截断
- **向前兼容**：完全移除旧的 `toolCallMessage` 接口，不做向后兼容

## 2. 架构调整

### 2.1 职责划分

| 组件 | 职责 |
|------|------|
| `AgentBuildMessageContext` | 工具查找、执行、结果处理（持久化逻辑保留） |
| `AgentRuntime` | 工具调用事件推送（调用前、成功、失败）、字符截断 |
| `IMessageChannel` | 定义三个独立的事件接口 |
| 前端 `chat.ts` | 接收事件并管理工具调用状态 |
| 前端 `MessageBubble.vue` | 展示工具调用状态和动画 |

### 2.2 数据流

```
AgentRuntime.callFunctions()
  ↓
【推送】toolCallBefore(agent, toolName, truncatedArgs)
  ↓
【执行】context.callTool(toolName, args)
  ↓
【成功】toolCallSuccess(agent, toolName, truncatedResult)
【失败】toolCallFailed(agent, toolName, truncatedError)
```

## 3. 接口设计

### 3.1 IMessageChannel 接口扩展

**文件：** `packages/common/src/interfaces/IMessageChannel.ts`

```typescript
export interface IMessageChannel {
    // ... 现有方法保持不变 ...
    
    /**
     * 工具调用前事件
     * @param agent 智能体
     * @param toolName 工具名称
     * @param args 工具参数（已截断）
     */
    toolCallBefore(agent: IAgent, toolName: string, args: string): Promise<void>;
    
    /**
     * 工具调用成功事件
     * @param agent 智能体
     * @param toolName 工具名称
     * @param result 工具执行结果（已截断）
     */
    toolCallSuccess(agent: IAgent, toolName: string, result: string): Promise<void>;
    
    /**
     * 工具调用失败事件
     * @param agent 智能体
     * @param toolName 工具名称
     * @param error 错误信息（已截断）
     */
    toolCallFailed(agent: IAgent, toolName: string, error: string): Promise<void>;
}
```

**删除：** `toolCallMessage()` 方法定义

### 3.2 PowerClawConfig 配置扩展

**文件：** `packages/common/src/config/PowerClawConfig.ts`

```typescript
export interface ChatSettings {
    // ... 现有配置 ...
    
    /**
     * 工具调用事件推送时的字符截断阈值
     * 超过此阈值的参数和结果将被截断并添加省略号
     * @default 500
     */
    toolCallEventMaxChars?: number;
}
```

## 4. 后端实现

### 4.1 字符截断工具函数

**文件：** `packages/execute/src/utils/textUtils.ts`（新建）

```typescript
/**
 * 截断字符串并添加省略号
 * @param text 原始文本
 * @param maxChars 最大字符数
 * @returns 截断后的文本
 */
export function truncateText(text: string, maxChars: number): string {
    if (!text || text.length <= maxChars) {
        return text;
    }
    return text.substring(0, maxChars) + '...';
}

/**
 * 将任意值转换为字符串并截断
 * @param value 任意值
 * @param maxChars 最大字符数
 * @returns 截断后的字符串
 */
export function truncateValue(value: any, maxChars: number): string {
    let text: string;
    if (value === undefined || value === null) {
        text = '';
    } else if (typeof value === 'string') {
        text = value;
    } else {
        text = JSON.stringify(value);
    }
    return truncateText(text, maxChars);
}
```

### 4.2 AgentRuntime.callFunctions() 重构

**文件：** `packages/execute/src/AgentRuntime.ts`

**修改点：**
1. 在工具调用前推送 `toolCallBefore` 事件
2. 在工具调用成功后推送 `toolCallSuccess` 事件
3. 在工具调用失败后推送 `toolCallFailed` 事件
4. 所有推送的参数、结果、错误信息都经过字符截断处理
5. 事件推送失败不阻断工具执行流程

**关键代码：**
```typescript
// 获取配置的字符截断阈值
const maxChars = this.config?.chatSettings?.toolCallEventMaxChars ?? 500;

// 推送"调用前"事件
const argsText = truncateValue(args, maxChars);
await agentContext.messageChannel?.toolCallBefore(
    agentContext.agent!,
    toolCall.name,
    argsText
);

// 调用工具
const toolResult = await agentContext.callTool(toolCall.name, argsMap);

// 推送"成功"事件
const resultText = truncateText(toolResult, maxChars);
await agentContext.messageChannel?.toolCallSuccess(
    agentContext.agent!,
    toolCall.name,
    resultText
);
```

### 4.3 AgentBuildMessageContext.callTool() 修改

**文件：** `packages/prompt/src/workflow/AgentBuildMessageContext.ts`

**删除：** 第 181-187 行的 `toolCallMessage` 推送逻辑

```typescript
// 删除以下代码：
// if (this.messageChannel && this.agent) {
//     try {
//         await this.messageChannel.toolCallMessage(this.agent, toolName, args, resultText);
//     } catch (error) {
//         this.logger?.debug(`[AgentBuildMessageContext] Failed to send toolCallMessage notification: ${error}`);
//     }
// }
```

**保留：** 其他所有逻辑（工具查找、执行、结果持久化）

### 4.4 MessageChannel 实现类

**文件：** `packages/gateway/src/channels/*MessageChannel.ts`

所有 `IMessageChannel` 的实现类需要实现三个新方法：
- `toolCallBefore()`
- `toolCallSuccess()`
- `toolCallFailed()`

实现逻辑：通过 WebSocket 推送到前端对应的事件。

## 5. 前端实现

### 5.1 数据结构调整

**文件：** `packages/web-ui/src/stores/chat.ts`

**修改 `ChatMessage` 接口：**
```typescript
export interface ChatMessage {
    // ... 现有字段 ...
    toolCalls?: Array<{
        toolName: string;
        args: string; // 已截断的参数字符串
        result?: string; // 已截断的结果字符串
        error?: string; // 已截断的错误信息
        status: 'pending' | 'success' | 'failed'; // 执行状态
        timestamp: string;
    }>;
}
```

### 5.2 事件处理器

**文件：** `packages/web-ui/src/stores/chat.ts`

**添加三个事件处理器：**

1. **toolCallBefore 处理器**
   - 在最后一条 assistant 消息中添加新的工具调用记录
   - 状态设置为 `pending`
   - 包含工具名称、参数和时间戳

2. **toolCallSuccess 处理器**
   - 从最后一条消息向前查找 `status === 'pending'` 且 `toolName` 匹配的记录
   - 更新状态为 `success`
   - 添加结果字段

3. **toolCallFailed 处理器**
   - 从最后一条消息向前查找 `status === 'pending'` 且 `toolName` 匹配的记录
   - 更新状态为 `failed`
   - 添加错误字段

**删除：** `onWeb/toolCallMessage` 旧事件处理器

### 5.3 UI 展示

**文件：** `packages/web-ui/src/views/Chat/components/MessageBubble.vue`

**添加状态图标：**
- `pending` 状态：显示 `<Loading />` 图标，带旋转动画
- `success` 状态：显示 `<CircleCheck />` 图标，绿色
- `failed` 状态：显示 `<CircleClose />` 图标，红色

**展示内容：**
- 所有状态：显示工具名称、参数
- `success` 状态：显示结果
- `failed` 状态：显示错误信息（红色背景）
- `pending` 状态：显示"执行中..."提示

**样式：**
- 保留现有 `<details>` 折叠面板样式
- 添加 `@keyframes spin` 旋转动画
- 添加状态相关的颜色样式

### 5.4 设置页面

**文件：** `packages/web-ui/src/views/Settings/index.vue`

**添加配置项：**
```vue
<el-form-item label="工具调用显示字符限制">
  <el-input-number
    v-model="settings.chatSettings.toolCallEventMaxChars"
    :min="100"
    :max="5000"
    :step="100"
    placeholder="500"
  />
  <span class="form-item-tip">
    工具调用参数和结果超过此字符数将被截断（默认500字符）
  </span>
</el-form-item>
```

配置范围：
- 最小值：100 字符
- 最大值：5000 字符
- 步进：100 字符
- 默认值：500 字符

## 6. 错误处理

### 6.1 后端边缘情况

1. **messageChannel 为空**
   - 使用可选链操作符 `?.` 跳过事件推送
   
2. **配置缺失**
   - 使用默认值 500 字符：`?? 500`
   
3. **事件推送失败**
   - 使用 try-catch 捕获，记录日志但不抛出异常
   - 不阻断工具执行流程

### 6.2 前端边缘情况

1. **找不到对应的 pending 工具调用**
   - 从最后一条 assistant 消息向前查找
   - 只匹配第一个符合条件的记录

2. **同名工具多次调用**
   - 使用 `status === 'pending'` 作为匹配条件
   - 确保每次只更新一个工具调用记录

3. **会话历史加载**
   - 历史消息中的工具调用没有 `status` 字段
   - 前端兼容处理：默认设置为 `success` 状态

## 7. 测试验证

### 7.1 后端测试点

- ✅ 工具调用前事件正确推送（包含截断后的参数）
- ✅ 工具调用成功事件正确推送（包含截断后的结果）
- ✅ 工具调用失败事件正确推送（包含截断后的错误）
- ✅ 字符截断逻辑正确（刚好阈值、超过阈值、特殊字符）
- ✅ 配置项生效（修改配置后截断阈值改变）
- ✅ 工具执行逻辑不受影响（持久化、统计等）

### 7.2 前端测试点

- ✅ 工具调用前显示加载动画和参数
- ✅ 工具调用成功后动画消失，显示结果
- ✅ 工具调用失败后显示错误图标和错误信息
- ✅ 多个工具并发调用时状态独立更新
- ✅ 设置页面配置项可以正常修改和保存
- ✅ 参数和结果被截断时显示省略号

## 8. 文件清单

### 8.1 需要修改的文件

**后端：**
- `packages/common/src/interfaces/IMessageChannel.ts` - 接口定义（删除旧接口，添加三个新方法）
- `packages/common/src/config/PowerClawConfig.ts` - 添加配置项
- `packages/execute/src/AgentRuntime.ts` - 添加事件推送逻辑
- `packages/prompt/src/workflow/AgentBuildMessageContext.ts` - 删除旧的推送逻辑
- `packages/execute/src/utils/textUtils.ts` - 新建字符截断工具函数
- `packages/gateway/src/channels/*MessageChannel.ts` - 实现三个新接口方法

**前端：**
- `packages/web-ui/src/stores/chat.ts` - 修改数据结构，添加事件处理器，删除旧处理器
- `packages/web-ui/src/views/Chat/components/MessageBubble.vue` - 添加状态图标和动画
- `packages/web-ui/src/views/Settings/index.vue` - 添加配置项

### 8.2 实现顺序

1. **阶段一：公共层**
   - 修改 `IMessageChannel` 接口
   - 添加 `PowerClawConfig` 配置项
   - 创建字符截断工具函数

2. **阶段二：后端逻辑**
   - 重构 `AgentRuntime.callFunctions()`
   - 修改 `AgentBuildMessageContext.callTool()`
   - 实现 MessageChannel 的三个新方法

3. **阶段三：前端展示**
   - 修改 `chat.ts` 数据结构和事件处理器
   - 更新 `MessageBubble.vue` UI
   - 添加设置页面配置项

4. **阶段四：测试验证**
   - 后端单元测试
   - 前端集成测试
   - 端到端测试

## 9. 优化和扩展

### 9.1 性能优化

- 后端字符截断在推送前进行，减少网络传输
- 前端使用原地更新，避免重新渲染整个消息列表
- 加载动画使用 CSS 动画，性能优于 JS 动画

### 9.2 未来扩展

- 支持工具调用耗时统计（在 success/failed 事件中添加 `duration` 字段）
- 支持工具调用重试机制（添加 `retry` 状态）
- 支持工具调用链可视化（多个工具的依赖关系展示）
- 支持工具调用结果的完整内容查看（点击查看未截断的完整数据）

## 10. 风险和注意事项

### 10.1 风险

1. **接口不兼容**
   - 风险：完全删除旧接口导致现有客户端无法使用
   - 缓解：确保所有客户端同步更新

2. **事件顺序混乱**
   - 风险：网络延迟可能导致事件到达顺序错误
   - 缓解：前端使用 `status === 'pending'` 严格匹配

3. **字符截断丢失信息**
   - 风险：重要信息可能被截断
   - 缓解：提供合理的默认值（500字符），支持用户自定义

### 10.2 注意事项

1. 所有实现 `IMessageChannel` 的类都需要同步更新
2. 前端事件处理器需要严格按照状态机逻辑实现
3. 字符截断需要考虑 Unicode 字符边界
4. 推送失败不应影响工具执行主流程

## 11. 总结

本设计方案通过职责分离、事件细化和带宽优化，实现了工具调用事件的重构。核心改进包括：

1. **三阶段事件**：调用前、成功、失败，提供更细粒度的状态反馈
2. **职责分离**：执行与推送解耦，代码更清晰
3. **带宽优化**：后端截断、不重复传输参数
4. **用户体验**：加载动画、状态图标、实时反馈
5. **可配置性**：字符截断阈值可调整

通过本次重构，工具调用的可观测性和用户体验将得到显著提升。
