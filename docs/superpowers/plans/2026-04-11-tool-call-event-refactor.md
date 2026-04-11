# 工具调用事件重构实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 重构工具调用事件处理逻辑，从 packages/prompt 移动到 packages/execute，扩展为三阶段事件（调用前、成功、失败），并添加字符截断和前端动画展示。

**Architecture:** 采用职责分离设计，AgentBuildMessageContext 负责工具执行，AgentRuntime 负责事件推送和字符截断。前端通过状态机管理工具调用状态（pending/success/failed），使用原地更新避免重渲染。

**Tech Stack:** TypeScript, Vue 3, Element Plus, WebSocket

---

## 文件结构概览

### 新建文件
- `packages/execute/src/utils/textUtils.ts` - 字符截断工具函数

### 修改文件
**后端：**
- `packages/common/src/interfaces/IMessageChannel.ts` - 添加三个新接口方法
- `packages/common/src/config/ChatSettings.ts` - 添加字符截断配置
- `packages/execute/src/AgentRuntime.ts` - 添加事件推送逻辑
- `packages/prompt/src/workflow/AgentBuildMessageContext.ts` - 删除旧推送逻辑
- `packages/gateway/src/channels/WebSocketMessageChannel.ts` - 实现三个新接口方法

**前端：**
- `packages/web-ui/src/stores/chat.ts` - 修改数据结构和事件处理器
- `packages/web-ui/src/views/Chat/components/MessageBubble.vue` - 添加状态图标和动画
- `packages/web-ui/src/views/Settings/index.vue` - 添加配置项

---

## Task 1: 创建字符截断工具函数

**Files:**
- Create: `packages/execute/src/utils/textUtils.ts`
- Test: 手动测试（后续在集成测试中验证）

- [ ] **Step 1: 创建 textUtils.ts 文件**

```typescript
/**
 * 文本处理工具函数
 */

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

- [ ] **Step 2: 验证文件创建成功**

运行: `ls packages/execute/src/utils/textUtils.ts`
预期: 文件存在

- [ ] **Step 3: 提交**

```bash
git add packages/execute/src/utils/textUtils.ts
git commit -m "feat(execute): 添加字符截断工具函数

添加 truncateText 和 truncateValue 方法用于工具调用事件数据截断

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 2: 更新 IMessageChannel 接口

**Files:**
- Modify: `packages/common/src/interfaces/IMessageChannel.ts`

- [ ] **Step 1: 添加三个新接口方法**

在 `IMessageChannel` 接口中添加以下方法（在 `toolCallMessage` 方法之前）：

```typescript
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
```

- [ ] **Step 2: 删除旧的 toolCallMessage 方法**

删除以下方法定义：

```typescript
    /**
     * 通知工具调用流程
     * @param agent 智能体
     * @param toolName 工具名称
     * @param args 工具参数
     * @param result 工具执行结果
     */
    toolCallMessage(agent: IAgent, toolName: string, args: any, result: string) : Promise<void>;
```

- [ ] **Step 3: 验证接口定义正确**

运行: `cd packages/common && npm run build`
预期: 编译成功无错误

- [ ] **Step 4: 提交**

```bash
git add packages/common/src/interfaces/IMessageChannel.ts
git commit -m "feat(common): 重构 IMessageChannel 工具调用事件接口

- 添加 toolCallBefore/Success/Failed 三个新方法
- 删除旧的 toolCallMessage 方法
- 支持三阶段事件推送

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 3: 更新 ChatSettings 配置

**Files:**
- Modify: `packages/common/src/config/ChatSettings.ts`

- [ ] **Step 1: 添加字符截断配置字段**

在 `ChatSettings` 接口中添加新字段：

```typescript
/**
 * 聊天设置配置
 */
export interface ChatSettings {
    /**
     * 是否展示工具调用日志
     * 默认为 true
     */
    showToolCallLog: boolean;
    
    /**
     * 工具调用事件推送时的字符截断阈值
     * 超过此阈值的参数和结果将被截断并添加省略号
     * @default 500
     */
    toolCallEventMaxChars?: number;
}
```

- [ ] **Step 2: 更新默认配置**

```typescript
/**
 * 默认聊天设置
 */
export const defaultChatSettings: ChatSettings = {
    showToolCallLog: true,
    toolCallEventMaxChars: 500
};
```

- [ ] **Step 3: 验证编译成功**

运行: `cd packages/common && npm run build`
预期: 编译成功无错误

- [ ] **Step 4: 提交**

```bash
git add packages/common/src/config/ChatSettings.ts
git commit -m "feat(common): 添加工具调用字符截断配置

添加 toolCallEventMaxChars 配置项，默认值 500 字符

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 4: 实现 WebSocketMessageChannel 新接口方法

**Files:**
- Modify: `packages/gateway/src/channels/WebSocketMessageChannel.ts:403-405`

- [ ] **Step 1: 删除旧的 toolCallMessage 方法**

删除第 403-405 行的代码：

```typescript
    public async toolCallMessage(agent: IAgent, toolName: string, args: any, result: string): Promise<void> {
        await this.sendNotification('onWeb/toolCallMessage', agent.name, toolName, args, result);
    }
```

- [ ] **Step 2: 添加三个新方法**

在同一位置添加：

```typescript
    /**
     * 工具调用前事件
     * @param agent 智能体
     * @param toolName 工具名称
     * @param args 工具参数（已截断）
     */
    public async toolCallBefore(agent: IAgent, toolName: string, args: string): Promise<void> {
        await this.sendNotification('onWeb/toolCallBefore', agent.name, toolName, args);
    }

    /**
     * 工具调用成功事件
     * @param agent 智能体
     * @param toolName 工具名称
     * @param result 工具执行结果（已截断）
     */
    public async toolCallSuccess(agent: IAgent, toolName: string, result: string): Promise<void> {
        await this.sendNotification('onWeb/toolCallSuccess', agent.name, toolName, result);
    }

    /**
     * 工具调用失败事件
     * @param agent 智能体
     * @param toolName 工具名称
     * @param error 错误信息（已截断）
     */
    public async toolCallFailed(agent: IAgent, toolName: string, error: string): Promise<void> {
        await this.sendNotification('onWeb/toolCallFailed', agent.name, toolName, error);
    }
```

- [ ] **Step 3: 验证编译成功**

运行: `cd packages/gateway && npm run build`
预期: 编译成功无错误

- [ ] **Step 4: 提交**

```bash
git add packages/gateway/src/channels/WebSocketMessageChannel.ts
git commit -m "feat(gateway): 实现 IMessageChannel 新工具调用事件方法

- 实现 toolCallBefore/Success/Failed 三个方法
- 删除旧的 toolCallMessage 方法

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 5: 删除 AgentBuildMessageContext 中的旧推送逻辑

**Files:**
- Modify: `packages/prompt/src/workflow/AgentBuildMessageContext.ts:181-187`

- [ ] **Step 1: 删除 toolCallMessage 推送代码**

删除第 181-187 行：

```typescript
            // 通知消息通道工具调用信息
            if (this.messageChannel && this.agent) {
                try {
                    await this.messageChannel.toolCallMessage(this.agent, toolName, args, resultText);
                } catch (error) {
                    this.logger?.debug(`[AgentBuildMessageContext] Failed to send toolCallMessage notification: ${error}`);
                }
            }
```

结果应该是 `persistToolResultIfNeeded` 调用之后直接 `return resultText;`

- [ ] **Step 2: 验证编译成功**

运行: `cd packages/prompt && npm run build`
预期: 编译成功无错误

- [ ] **Step 3: 提交**

```bash
git add packages/prompt/src/workflow/AgentBuildMessageContext.ts
git commit -m "refactor(prompt): 移除 AgentBuildMessageContext 中的工具调用事件推送

事件推送逻辑已移至 AgentRuntime

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 6: 重构 AgentRuntime.callFunctions() 添加事件推送

**Files:**
- Modify: `packages/execute/src/AgentRuntime.ts:1` (添加导入)
- Modify: `packages/execute/src/AgentRuntime.ts:202-262` (重构 callFunctions 方法)

- [ ] **Step 1: 添加导入语句**

在文件顶部导入字符截断工具：

```typescript
import { truncateText, truncateValue } from './utils/textUtils.js';
```

- [ ] **Step 2: 重构 callFunctions 方法**

替换整个 `callFunctions` 方法（第 202-262 行）：

```typescript
    /**
     * 调用函数 执行工具调用
     * @param agentContext 智能体上下文
     * @param assistant 助手消息
     * @returns 是否有工具调用
     */
    private async callFunctions(
        agentContext: IAgentBuildMessageContext,
        assistant: AssistantMessage
    ): Promise<boolean> {
        if(assistant.toolCalls && assistant.toolCalls.length > 0) {
            // 获取配置的字符截断阈值
            const maxChars = this.config?.chatSettings?.toolCallEventMaxChars ?? 500;
            
            this.logger?.debug(`[MessageEngineContext] 开始执行工具调用，工具数量: ${assistant.toolCalls.length}`);
            
            for (let i = 0; i < assistant.toolCalls.length; i++) {
                const toolCall = assistant.toolCalls[i];
                try {
                    // 解析工具参数
                    const args = JSON.parse(toolCall.arguments);
                    const argsMap = new Map<string, any>();
                    for (const [key, value] of Object.entries(args)) {
                        argsMap.set(key, value);
                    }

                    // 推送"调用前"事件
                    try {
                        const argsText = truncateValue(args, maxChars);
                        await agentContext.messageChannel?.toolCallBefore(
                            agentContext.agent!,
                            toolCall.name,
                            argsText
                        );
                    } catch (error) {
                        this.logger?.debug(`[MessageEngineContext] Failed to send toolCallBefore event: ${error}`);
                    }

                    // 调用工具
                    this.logger?.debug(`[MessageEngineContext] 开始调用工具: ${toolCall.name}`);
                    const toolResult = await agentContext.callTool(toolCall.name, argsMap);
                    agentContext.toolUsage?.addSuccess(toolCall.name);
                    this.logger?.debug(`[MessageEngineContext] 工具调用成功，结果: `, toolResult.substring(0, Math.min(toolResult.length, 100)));

                    // 推送"成功"事件
                    try {
                        const resultText = truncateText(toolResult, maxChars);
                        await agentContext.messageChannel?.toolCallSuccess(
                            agentContext.agent!,
                            toolCall.name,
                            resultText
                        );
                    } catch (error) {
                        this.logger?.debug(`[MessageEngineContext] Failed to send toolCallSuccess event: ${error}`);
                    }

                    // 创建工具结果消息
                    const toolMessage = new ToolResultMessage(toolCall.id, toolResult);
                    agentContext.appendMessage(toolMessage);
                } catch (error : any) {
                    agentContext.toolUsage?.addFail(toolCall.name);
                    const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
                    this.logger?.error(`[MessageEngineContext] 工具 ${toolCall.name} 执行失败: ${errorMessage}`);

                    // 推送"失败"事件
                    try {
                        const errorText = truncateText(errorMessage, maxChars);
                        await agentContext.messageChannel?.toolCallFailed(
                            agentContext.agent!,
                            toolCall.name,
                            errorText
                        );
                    } catch (err) {
                        this.logger?.debug(`[MessageEngineContext] Failed to send toolCallFailed event: ${err}`);
                    }

                    // 创建错误消息
                    const toolMessage = new ToolResultMessage(toolCall.id, "Error: " + errorMessage);
                    agentContext.appendMessage(toolMessage);

                    // 收集错误信息
                    agentContext.appendErrorMessage(`工具 ${toolCall.name} 执行失败: ${errorMessage}`);
                }
            }
            this.logger?.debug(`[MessageEngineContext] 所有工具调用完成`);
            return true;
        }
        return false;
    }
```

- [ ] **Step 3: 验证编译成功**

运行: `cd packages/execute && npm run build`
预期: 编译成功无错误

- [ ] **Step 4: 提交**

```bash
git add packages/execute/src/AgentRuntime.ts
git commit -m "feat(execute): 重构 AgentRuntime 添加三阶段工具调用事件

- 在工具调用前推送 toolCallBefore 事件
- 在工具调用成功后推送 toolCallSuccess 事件
- 在工具调用失败后推送 toolCallFailed 事件
- 所有事件数据经过字符截断处理
- 事件推送失败不阻断工具执行流程

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 7: 更新前端数据结构

**Files:**
- Modify: `packages/web-ui/src/stores/chat.ts:20-26`

- [ ] **Step 1: 修改 ChatMessage 接口中的 toolCalls 字段**

找到 `ChatMessage` 接口中的 `toolCalls` 定义（第 20-26 行），替换为：

```typescript
    toolCalls?: Array<{
        toolName: string;
        args: string; // 已截断的参数字符串
        result?: string; // 已截断的结果字符串
        error?: string; // 已截断的错误信息
        status: 'pending' | 'success' | 'failed'; // 执行状态
        timestamp: string;
    }>;
```

- [ ] **Step 2: 验证 TypeScript 编译**

运行: `cd packages/web-ui && npm run type-check`
预期: 类型检查通过

- [ ] **Step 3: 提交**

```bash
git add packages/web-ui/src/stores/chat.ts
git commit -m "feat(web-ui): 更新 ChatMessage 工具调用数据结构

- 添加 status 字段支持三个状态
- 添加 error 字段存储错误信息
- 参数和结果改为字符串类型（已截断）

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 8: 添加前端事件处理器

**Files:**
- Modify: `packages/web-ui/src/stores/chat.ts:390-441` (删除旧处理器)
- Modify: `packages/web-ui/src/stores/chat.ts:390` (添加新处理器)

- [ ] **Step 1: 删除旧的 toolCallMessage 处理器**

删除第 390-441 行的 `onWeb/toolCallMessage` 处理器：

```typescript
        // 处理工具调用消息
        transport.registerHandleMethod('onWeb/toolCallMessage', (agentName: string, toolName: string, args: any, result: string) => {
            console.log(`[Chat] Tool call from ${agentName}: ${toolName}`, args);
            // ... 整个方法体
        });
```

- [ ] **Step 2: 添加 toolCallBefore 处理器**

在同一位置（第 390 行）添加：

```typescript
        // 工具调用前事件
        transport.registerHandleMethod('onWeb/toolCallBefore', (agentName: string, toolName: string, args: string) => {
            console.log(`[Chat] Tool call before: ${toolName} from ${agentName}`);
            
            if (!messages.value[agentName]) {
                messages.value[agentName] = [];
            }
            
            // 获取该 agent 最后一条 assistant 消息
            const agentMessages = messages.value[agentName];
            let lastAssistantMsg: ChatMessage | null = null;
            for (let i = agentMessages.length - 1; i >= 0; i--) {
                if (agentMessages[i].type === 'assistant') {
                    lastAssistantMsg = agentMessages[i];
                    break;
                }
            }
            
            // 添加新的工具调用记录（pending 状态）
            if (lastAssistantMsg) {
                if (!lastAssistantMsg.toolCalls) {
                    lastAssistantMsg.toolCalls = [];
                }
                lastAssistantMsg.toolCalls.push({
                    toolName,
                    args,
                    status: 'pending',
                    timestamp: new Date().toISOString()
                });
            } else {
                // 如果没有 assistant 消息，创建一个新的
                const toolCallMessage: ChatMessage = {
                    id: `${sessionId.value}-${Date.now()}-tool`,
                    type: 'assistant',
                    content: '',
                    agent: agentName,
                    timestamp: new Date().toISOString(),
                    isStreaming: false,
                    toolCalls: [{
                        toolName,
                        args,
                        status: 'pending',
                        timestamp: new Date().toISOString()
                    }]
                };
                messages.value[agentName].push(toolCallMessage);
            }
            
            addAgent({ name: agentName, description: '' });
        });
```

- [ ] **Step 3: 添加 toolCallSuccess 处理器**

```typescript
        // 工具调用成功事件
        transport.registerHandleMethod('onWeb/toolCallSuccess', (agentName: string, toolName: string, result: string) => {
            console.log(`[Chat] Tool call success: ${toolName} from ${agentName}`);
            
            // 查找对应的 pending 工具调用并更新
            const agentMessages = messages.value[agentName];
            if (!agentMessages) return;
            
            for (let i = agentMessages.length - 1; i >= 0; i--) {
                const msg = agentMessages[i];
                if (msg.type === 'assistant' && msg.toolCalls) {
                    const toolCall = msg.toolCalls.find(tc => tc.toolName === toolName && tc.status === 'pending');
                    if (toolCall) {
                        toolCall.status = 'success';
                        toolCall.result = result;
                        break;
                    }
                }
            }
        });
```

- [ ] **Step 4: 添加 toolCallFailed 处理器**

```typescript
        // 工具调用失败事件
        transport.registerHandleMethod('onWeb/toolCallFailed', (agentName: string, toolName: string, error: string) => {
            console.log(`[Chat] Tool call failed: ${toolName} from ${agentName}`, error);
            
            // 查找对应的 pending 工具调用并更新
            const agentMessages = messages.value[agentName];
            if (!agentMessages) return;
            
            for (let i = agentMessages.length - 1; i >= 0; i--) {
                const msg = agentMessages[i];
                if (msg.type === 'assistant' && msg.toolCalls) {
                    const toolCall = msg.toolCalls.find(tc => tc.toolName === toolName && tc.status === 'pending');
                    if (toolCall) {
                        toolCall.status = 'failed';
                        toolCall.error = error;
                        break;
                    }
                }
            }
        });
```

- [ ] **Step 5: 提交**

```bash
git add packages/web-ui/src/stores/chat.ts
git commit -m "feat(web-ui): 添加三阶段工具调用事件处理器

- 添加 onWeb/toolCallBefore 处理器
- 添加 onWeb/toolCallSuccess 处理器
- 添加 onWeb/toolCallFailed 处理器
- 删除旧的 onWeb/toolCallMessage 处理器

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 9: 更新 MessageBubble.vue UI

**Files:**
- Modify: `packages/web-ui/src/views/Chat/components/MessageBubble.vue:48-105` (script 部分)
- Modify: `packages/web-ui/src/views/Chat/components/MessageBubble.vue:19-38` (template 部分)
- Modify: `packages/web-ui/src/views/Chat/components/MessageBubble.vue:107-438` (style 部分)

- [ ] **Step 1: 更新 script 部分导入**

在 `<script setup lang="ts">` 中，修改导入语句（第 50 行）：

```typescript
import { Tools, Loading, CircleCheck, CircleClose } from '@element-plus/icons-vue';
```

- [ ] **Step 2: 更新 formatToolArgs 方法**

修改 `formatToolArgs` 方法（第 99-104 行），因为现在 args 已经是字符串：

```typescript
const formatToolArgs = (args: string) => {
  return args; // 直接返回，因为已经是格式化后的字符串
};
```

- [ ] **Step 3: 更新 template 工具调用部分**

替换工具调用展示部分（第 19-38 行）：

```vue
    <!-- 工具调用日志 -->
    <div v-if="showToolCalls && message.toolCalls && message.toolCalls.length > 0" class="tool-calls-container">
      <details v-for="(toolCall, index) in message.toolCalls" :key="index" class="tool-call-details">
        <summary class="tool-call-summary">
          <!-- 状态图标 -->
          <el-icon v-if="toolCall.status === 'pending'" class="tool-icon spinning">
            <Loading />
          </el-icon>
          <el-icon v-else-if="toolCall.status === 'success'" class="tool-icon success">
            <CircleCheck />
          </el-icon>
          <el-icon v-else-if="toolCall.status === 'failed'" class="tool-icon failed">
            <CircleClose />
          </el-icon>
          <el-icon v-else class="tool-icon">
            <Tools />
          </el-icon>
          
          <span>工具调用: {{ toolCall.toolName }}</span>
          <span class="tool-time">{{ formatTime(toolCall.timestamp) }}</span>
        </summary>
        <div class="tool-call-content">
          <div class="tool-call-section">
            <div class="tool-call-label">参数:</div>
            <pre class="tool-call-data">{{ formatToolArgs(toolCall.args) }}</pre>
          </div>
          <div v-if="toolCall.status === 'success' && toolCall.result" class="tool-call-section">
            <div class="tool-call-label">结果:</div>
            <pre class="tool-call-data">{{ toolCall.result }}</pre>
          </div>
          <div v-if="toolCall.status === 'failed' && toolCall.error" class="tool-call-section error">
            <div class="tool-call-label">错误:</div>
            <pre class="tool-call-data">{{ toolCall.error }}</pre>
          </div>
          <div v-if="toolCall.status === 'pending'" class="tool-call-section">
            <div class="tool-call-label">执行中...</div>
          </div>
        </div>
      </details>
    </div>
```

- [ ] **Step 4: 添加动画和状态样式**

在 `<style scoped>` 部分的 `.tool-icon` 样式之后（约第 356 行）添加：

```css
/* 加载动画 */
.tool-icon.spinning {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* 成功状态图标 */
.tool-icon.success {
  color: var(--el-color-success);
}

/* 失败状态图标 */
.tool-icon.failed {
  color: var(--el-color-error);
}

/* 错误信息样式 */
.tool-call-section.error .tool-call-data {
  color: var(--el-color-error);
  background-color: var(--el-color-error-light-9);
  border: 1px solid var(--el-color-error-light-5);
}
```

- [ ] **Step 5: 验证前端编译**

运行: `cd packages/web-ui && npm run build`
预期: 编译成功

- [ ] **Step 6: 提交**

```bash
git add packages/web-ui/src/views/Chat/components/MessageBubble.vue
git commit -m "feat(web-ui): 更新 MessageBubble 支持工具调用状态展示

- 添加 pending/success/failed 状态图标
- 添加加载动画
- 根据状态展示不同内容（执行中/结果/错误）
- 简化 formatToolArgs（args 已是字符串）

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 10: 添加前端设置页面配置项

**Files:**
- Modify: `packages/web-ui/src/views/Settings/index.vue`

- [ ] **Step 1: 查找聊天设置部分**

运行: `cd packages/web-ui && grep -n "showToolCallLog" src/views/Settings/index.vue`
预期: 找到配置项所在位置

- [ ] **Step 2: 添加配置项**

在 `showToolCallLog` 配置项之后添加：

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

- [ ] **Step 3: 验证前端编译**

运行: `cd packages/web-ui && npm run build`
预期: 编译成功

- [ ] **Step 4: 测试配置保存**

启动应用并验证：
1. 打开设置页面
2. 修改工具调用字符限制值
3. 保存配置
4. 刷新页面，确认配置已保存

- [ ] **Step 5: 提交**

```bash
git add packages/web-ui/src/views/Settings/index.vue
git commit -m "feat(web-ui): 添加工具调用字符截断配置项

在设置页面添加 toolCallEventMaxChars 配置项，支持 100-5000 范围

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 11: 端到端测试

**Files:**
- Test: 整个系统集成测试

- [ ] **Step 1: 构建所有包**

```bash
cd packages/common && npm run build
cd ../execute && npm run build
cd ../prompt && npm run build
cd ../gateway && npm run build
cd ../web-ui && npm run build
```

预期: 所有包编译成功

- [ ] **Step 2: 启动后端服务**

```bash
cd packages/gateway && npm run dev
```

预期: 服务启动成功，无错误日志

- [ ] **Step 3: 启动前端服务**

```bash
cd packages/web-ui && npm run dev
```

预期: 前端启动成功

- [ ] **Step 4: 测试工具调用前事件**

1. 在聊天界面发送触发工具调用的消息
2. 观察工具调用卡片出现
3. 确认显示 Loading 图标和旋转动画
4. 确认显示参数信息

预期: 工具调用前立即显示 pending 状态

- [ ] **Step 5: 测试工具调用成功事件**

1. 等待工具执行完成
2. 观察 Loading 图标变为绿色 ✓ 图标
3. 确认显示结果信息
4. 如果结果超过 500 字符，确认显示省略号

预期: 工具成功后状态更新为 success

- [ ] **Step 6: 测试工具调用失败事件**

1. 发送触发工具调用失败的消息（如调用不存在的工具）
2. 观察 Loading 图标变为红色 ✗ 图标
3. 确认显示错误信息（红色背景）

预期: 工具失败后状态更新为 failed

- [ ] **Step 7: 测试字符截断配置**

1. 打开设置页面
2. 将字符限制改为 100
3. 保存配置
4. 发送触发工具调用的消息
5. 确认参数和结果在 100 字符处截断并显示 `...`

预期: 配置生效，字符截断正确

- [ ] **Step 8: 测试多个工具并发调用**

1. 发送触发多个工具调用的消息
2. 确认每个工具调用独立显示状态
3. 确认每个工具调用独立更新（pending → success/failed）

预期: 多工具调用状态独立管理

- [ ] **Step 9: 测试会话历史加载**

1. 刷新页面
2. 等待会话历史加载
3. 确认历史消息中的工具调用显示正确（应该都是 success 状态）

预期: 历史工具调用正常显示

- [ ] **Step 10: 记录测试结果并提交**

```bash
git add -A
git commit -m "test: 完成工具调用事件重构端到端测试

测试通过：
- 工具调用前事件正确推送和展示
- 工具调用成功/失败事件正确更新
- 字符截断配置生效
- 多工具并发调用状态独立
- 会话历史加载正常

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 自审查清单

**规格覆盖检查：**
- ✅ 工具调用事件从 packages/prompt 移动到 packages/execute
- ✅ 扩展为三阶段事件（调用前、成功、失败）
- ✅ 添加字符截断配置（默认 500）
- ✅ 前端添加状态动画
- ✅ 前端设置页面添加配置项
- ✅ 成功/失败事件不重复传输参数
- ✅ 删除旧的 toolCallMessage 接口

**占位符检查：**
- ✅ 所有代码块都是完整实现
- ✅ 没有 TBD、TODO 或 "实现类似" 的描述
- ✅ 所有文件路径和行号都是精确的

**类型一致性检查：**
- ✅ 接口方法名称一致：toolCallBefore/Success/Failed
- ✅ 前端事件名称一致：onWeb/toolCallBefore/Success/Failed
- ✅ 状态类型一致：'pending' | 'success' | 'failed'
- ✅ 参数类型一致：args 和 result 都是 string

**依赖顺序检查：**
- ✅ Task 1-3 是基础设施（工具函数、接口、配置）
- ✅ Task 4-6 是后端实现（依赖 Task 1-3）
- ✅ Task 7-10 是前端实现（依赖后端完成）
- ✅ Task 11 是集成测试（依赖所有任务完成）

---

## 实施注意事项

1. **顺序执行**：必须按照 Task 1-11 的顺序执行，因为后续任务依赖前面的任务
2. **频繁提交**：每个 Task 完成后立即提交，保持清晰的 git 历史
3. **编译验证**：每个后端任务完成后运行 `npm run build` 确保编译成功
4. **保持专注**：每个 Task 只关注当前文件的修改，不要提前修改其他文件
5. **错误处理**：如果某个 Task 失败，不要继续下一个 Task，先解决问题
6. **测试优先**：Task 11 的集成测试必须全部通过才算完成

---

## 预计时间

- Task 1-3: 基础设施 - 15 分钟
- Task 4-6: 后端实现 - 30 分钟
- Task 7-10: 前端实现 - 45 分钟
- Task 11: 集成测试 - 30 分钟
- **总计**: 约 2 小时
