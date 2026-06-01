# 租户登录与 WebSocket 通道接口文档

---

## 目录

- [租户登录接口](#租户登录接口)
  - [租户登录](#租户登录)
  - [刷新令牌](#刷新令牌)
- [WebSocket 通道](#websocket-通道)
  - [连接建立](#连接建立)
  - [认证机制](#认证机制)
  - [客户端请求方法](#客户端请求方法)
  - [服务端推送事件](#服务端推送事件)
  - [错误码定义](#错误码定义)
  - [消息流转流程](#消息流转流程)

---

## 租户登录接口

### 租户登录

```
POST /api/users/tenant-login
```

**说明:** 租户首次登录时会自动创建租户账号。

**请求体:**
```json
{
    "tenantName": "string (必填, 3-30字符, 只能包含字母、数字、下划线和连字符)",
    "tenantSecret": "string (必填)",
    "tenantId": "string (首次创建时必填)"
}
```

**响应:**

成功（已有租户）:
```json
{
    "success": true,
    "message": "租户登录成功",
    "data": {
        "user": {
            "id": "string",
            "username": "string",
            "role": "tenant",
            "agent": "string",
            "tenantId": "string"
        },
        "accessToken": "string",
        "refreshToken": "string"
    }
}
```

成功（自动创建租户）:
```json
{
    "success": true,
    "message": "租户登录成功",
    "data": {
        "user": {
            "id": "string",
            "username": "tenantName",
            "role": "tenant",
            "agent": "",
            "tenantId": "tenantId"
        },
        "accessToken": "string",
        "refreshToken": "string"
    }
}
```

**错误响应:**

| 状态码 | 场景 | 响应 |
|--------|------|------|
| 400 | 参数无效 | `{"success": false, "error": "参数无效: ..."}` |
| 400 | 租户名格式错误 | `{"success": false, "error": "租户名只能包含字母、数字、下划线和连字符"}` |
| 400 | 创建时缺少 tenantId | `{"success": false, "error": "创建租户时必须提供租户ID"}` |
| 403 | 用户不是租户角色 | `{"success": false, "error": "用户不是租户"}` |
| 403 | 租户已被禁用 | `{"success": false, "error": "租户账号已被禁用"}` |
| 401 | 密码错误 | `{"success": false, "error": "租户凭据无效"}` |

**流程说明:**
1. 验证租户名格式
2. 查询租户是否已存在
3. 若存在：
   - 验证角色是否为 `tenant`
   - 验证是否启用
   - 验证密码
4. 若不存在：
   - 验证 `tenantId` 是否提供
   - 自动创建租户账号（角色为 `tenant`）
   - 生成 JWT Token 对

---

### 刷新令牌

```
POST /api/users/refresh
```

**请求体:**
```json
{
    "refreshToken": "string (必填)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "令牌刷新成功",
    "data": {
        "accessToken": "string",
        "refreshToken": "string"
    }
}
```

**错误响应:**
```json
{
    "success": false,
    "error": "无效或过期的刷新令牌"
}
```

---

## WebSocket 通道

### 连接建立

```
GET /ws?token=<accessToken>&sessionId=<sessionId>
```

**查询参数:**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| token | string | 否 | 访问令牌，也可在连接后通过认证方法传入 |
| sessionId | string | 否 | 会话 ID，不传则自动获取或创建 |

**连接流程:**
1. 建立 WebSocket 连接
2. 创建 `WebSocketChannel` 实例
3. 注册所有 RPC 处理方法
4. 等待客户端调用 `messageChannel/handleAuth` 进行认证

---

### 认证机制

连接建立后，客户端**必须**先调用认证方法，否则无法发送消息。

**认证方法:**
```
messageChannel/handleAuth
```

**请求参数:**
```json
["accessToken"]
```

**成功响应:**
```json
{
    "success": true,
    "sessionId": "string",
    "message": "认证成功"
}
```

**错误响应:**

| 错误码 | 说明 |
|--------|------|
| TOKEN_MISSING | 未传入访问令牌 |
| TOKEN_EXPIRED | 令牌已过期 |
| TOKEN_INVALID | 令牌无效 |
| AUTH_FAILED | 认证失败 |
| USER_NOT_FOUND | 用户不存在 |
| SESSION_ERROR | 创建会话失败 |
| SERVICE_ERROR | 启动会话服务失败 |

**认证成功后自动执行:**
1. 验证 JWT Token
2. 获取用户信息
3. 获取或创建最新工作流会话
4. 启动会话服务
5. 注册消息通道

---

### 客户端请求方法

#### 发送用户消息

```
messageChannel/fromWebUserMessage
```

**请求参数:**
```json
[
    "message",           // string: 消息内容（必填）
    {
        "name": "main",  // string: 智能体名称（可选，默认 "main"）
        "type": "agent"  // string: 类型 "agent" 或 "group"（可选）
    },
    [],                  // array: 附件文档列表（可选）
    ["knowledgeId1"]     // array: 知识库 ID 列表（可选）
]
```

**文档格式:**
```json
{
    "name": "文件名",
    "type": "文件类型",
    "content": "文件内容",
    "size": 1024
}
```

**响应:**
```json
{
    "success": true
}
```

**说明:** 消息会异步处理，通过推送事件返回结果。

---

#### 发送问题看板消息

```
messageChannel/fromIssueBoardMessage
```

**请求参数:**
```json
[
    "message",           // string: 消息内容（必填）
    "issueBoardId",      // string: 问题看板 ID（必填）
    []                   // array: 附件文档列表（可选）
]
```

**响应:**
```json
{
    "success": true
}
```

---

#### 心跳响应

```
messageChannel/onPong
```

**请求参数:** 无

**响应:**
```json
true
```

---

#### 开始新会话

```
messageChannel/startNewSession
```

**请求参数:** 无

**响应:**
```json
{
    "success": true,
    "sessionId": "string",
    "message": "新的会话已成功创建"
}
```

**说明:** 
- 创建新的工作流会话上下文
- 注册新会话消息通道
- 注销旧会话消息通道
- 停止旧会话服务
- 启动新会话服务

---

#### 启动通道

```
messageChannel/startChannel
```

**请求参数:** 无

**响应:**
```json
{
    "success": true
}
```

**说明:** 手动启动消息通道，通常在认证后自动调用。

---

#### 终止会话

```
onWeb/terminateSession
```

**请求参数:** 无

**响应:** 无

**说明:** 终止当前智能体或组的运行。

---

#### 终止问题看板

```
onWeb/terminateIssueBoard
```

**请求参数:**
```json
["issueBoardId"]
```

**响应:** 无

---

#### 切换到历史会话

```
messageChannel/switchToHistory
```

**请求参数:**
```json
["targetSessionId"]
```

**响应:**
```json
{
    "success": true,
    "sessionId": "string",
    "message": "切换会话成功"
}
```

**说明:**
- 注销旧会话消息通道
- 切换到目标会话
- 注册新会话消息通道
- 停止旧会话服务
- 启动目标会话服务

---

### 服务端推送事件

认证成功后，服务端会通过 WebSocket 推送以下事件：

#### 用户消息回显

```
onWeb/userMessage
```

**数据:**
```json
{
    "id": "string",
    "role": "user",
    "content": "string",
    "timestamp": 0,
    "agentName": "string"
}
```

---

#### 智能体询问消息

```
onWeb/askAgentMessage
```

**数据:**
```json
{
    "fromAgent": "string",
    "toAgent": "string",
    "message": "string"
}
```

---

#### 询问用户消息

```
onWeb/askUserMessage
```

**数据:**
```json
{
    "askMessage": "string",
    "items": ["string"],
    "agentName": "string"
}
```

---

#### 用户回答

```
onWeb/userAnswer
```

**数据:**
```json
{
    "agentName": "string",
    "userAnswer": "string"
}
```

---

#### 助手消息

```
onWeb/assistantMessage
```

**数据:**
```json
{
    "id": "string",
    "role": "assistant",
    "content": "string",
    "timestamp": 0,
    "agentName": "string"
}
```

---

#### 智能体单轮完成

```
onWeb/agentDone
```

**数据:**
```json
{
    "agentName": "string"
}
```

---

#### 会话完成

```
onWeb/done
```

**数据:**
```json
{
    "sessionId": "string"
}
```

---

#### 错误消息

```
onWeb/error
```

**数据:**
```json
{
    "error": "string",
    "agentName": "string"
}
```

---

#### 工具调用前

```
onWeb/toolCallBefore
```

**数据:**
```json
{
    "toolName": "string",
    "agentName": "string",
    "args": { }
}
```

---

#### 工具调用成功

```
onWeb/toolCallSuccess
```

**数据:**
```json
{
    "toolName": "string",
    "agentName": "string",
    "result": "string"
}
```

---

#### 工具调用失败

```
onWeb/toolCallFailed
```

**数据:**
```json
{
    "toolName": "string",
    "agentName": "string",
    "error": "string"
}
```

---

#### 更新智能体 Token 数

```
onWeb/updateAgentTokens
```

**数据:**
```json
{
    "agentName": "string",
    "tokens": 0
}
```

---

#### 问题看板回复消息

```
onWeb/issueBoardReplyMessage
```

**数据:**
```json
{
    "issueBoardId": "string",
    "agentName": "string",
    "message": "string"
}
```

---

### 错误码定义

| 错误码 | 说明 | 处理建议 |
|--------|------|----------|
| TOKEN_MISSING | 未传入访问令牌 | 重新获取令牌并认证 |
| TOKEN_EXPIRED | 令牌已过期 | 调用刷新令牌接口获取新令牌 |
| TOKEN_INVALID | 令牌无效 | 重新登录获取新令牌 |
| AUTH_FAILED | 认证失败 | 检查令牌有效性 |
| USER_NOT_FOUND | 用户不存在 | 重新登录 |
| SESSION_ERROR | 创建会话失败 | 重试或联系管理员 |
| SERVICE_ERROR | 启动会话服务失败 | 重试或联系管理员 |

---

### 消息流转流程

#### 1. 连接与认证流程

```
客户端                                服务端
  |                                     |
  |--- WebSocket 连接 ----------------->|
  |                                     | 创建 WebSocketChannel
  |                                     | 注册处理方法
  |<--- 连接成功 -----------------------|
  |                                     |
  |--- messageChannel/handleAuth ------>|
  |    (accessToken)                    | 验证 Token
  |                                     | 获取用户信息
  |                                     | 获取/创建会话
  |                                     | 启动会话服务
  |<--- 认证成功 -----------------------|
  |    (sessionId)                      |
```

#### 2. 发送消息流程

```
客户端                                服务端
  |                                     |
  |--- fromWebUserMessage ------------->|
  |    (message, agent, docs, kbIds)    | 创建会话消息
  |<--- { success: true } -------------|
  |                                     | 异步处理消息
  |                                     | 调用 AI 模型
  |                                     |
  |<--- onWeb/toolCallBefore -----------| (如有工具调用)
  |<--- onWeb/toolCallSuccess ----------|
  |<--- onWeb/assistantMessage ---------| AI 回复
  |<--- onWeb/agentDone ----------------| 单轮完成
  |<--- onWeb/done ---------------------| 会话完成
```

#### 3. 询问用户流程

```
客户端                                服务端
  |                                     |
  |                                     | AI 需要用户输入
  |<--- onWeb/askUserMessage -----------|
  |    (askMessage, items)              |
  |                                     |
  |--- fromWebUserMessage ------------->| 用户回答
  |    (用户选择/输入)                   |
  |                                     | 继续处理
  |<--- onWeb/assistantMessage ---------|
```

#### 4. 新建会话流程

```
客户端                                服务端
  |                                     |
  |--- startNewSession ---------------->|
  |                                     | 创建新会话上下文
  |                                     | 注册新消息通道
  |                                     | 注销旧消息通道
  |                                     | 停止旧会话服务
  |                                     | 启动新会话服务
  |<--- { sessionId, success } ---------|
```

#### 5. 切换历史会话流程

```
客户端                                服务端
  |                                     |
  |--- switchToHistory ---------------->|
  |    (targetSessionId)                | 注销旧消息通道
  |                                     | 切换 sessionId
  |                                     | 注册新消息通道
  |                                     | 停止旧会话服务
  |                                     | 启动目标会话服务
  |<--- { sessionId, success } ---------|
```

---

## 附录：完整示例
## 前端 Transport 详细使用指南

### 需要导入的包

```typescript
// WebSocket Transport 核心库
import { WebSocketTransport } from '@xyxandwxx/transport';

// API 网关配置和类型
import {
    getWebSocketConfig,      // 获取 WebSocket 配置
    MessageRole,             // 消息角色枚举
    RunAgentType,            // 运行智能体类型枚举
} from '@xyxandwxx/api-gateway';

// 类型定义
import type {
    Agent,                          // 智能体信息
    HistoryMessage,                 // 历史消息
    SessionOverview,                // 会话概览
    DocumentInfo,                   // 文档信息
    UserMessage,                    // 用户消息
    RunAgentInfo,                   // 运行智能体信息
    AssistantMessageEventData,      // 助手消息事件数据
    ErrorEventData,                 // 错误事件数据
    OnceDoneEventData,              // 单次完成事件数据
    UserAnswerEventData,            // 用户回答事件数据
    AskAgentMessageEventData,       // 智能体询问事件数据
    ToolCallBeforeEventData,        // 工具调用前事件数据
    ToolCallSuccessEventData,       // 工具调用成功事件数据
    ToolCallFailedEventData,        // 工具调用失败事件数据
    WorkflowActionRunAskUserMessage, // 询问用户消息
    UpdateAgentTokensEventData,     // 更新智能体 Token 事件数据
} from '@xyxandwxx/api-gateway';
```

---

### WebSocketTransport 类详解

#### 构造函数

```typescript
new WebSocketTransport(
    name: string,           // 连接名称，用于日志标识
    host: string,           // WebSocket 服务器主机名
    port: number,           // WebSocket 服务器端口
    path: string,           // WebSocket 路径（含查询参数）
    reconnectDelay?: number // 重连延迟时间（毫秒）
)
```

**示例:**
```typescript
const wsConfig = getWebSocketConfig();
const token = localStorage.getItem('accessToken');
const sessionId = 'xxx';

const transport = new WebSocketTransport(
    'fromWeb',
    window.location.hostname,
    wsConfig.port,
    `${wsConfig.path}?token=${token}&sessionId=${sessionId}`,
    wsConfig.reconnectDelay
);
```

#### 属性

| 属性 | 类型 | 说明 |
|------|------|------|
| `showLog` | `boolean` | 是否显示日志，默认 `false` |
| `timeout` | `number` | 请求超时时间（毫秒），`-1` 表示永不超时 |

#### 事件回调

```typescript
// 连接建立事件
transport.onConnectedEvent = () => {
    console.log('WebSocket 已连接');
};

// 连接断开事件
transport.onDisconnectedEvent = () => {
    console.log('WebSocket 已断开');
};

// 重连事件
transport.onReconnectedEvent = () => {
    console.log('WebSocket 已重连');
};
```

---

### 核心方法

#### 1. `start()` - 启动连接

```typescript
transport.start(): Promise<void>
```

**说明:** 启动 WebSocket 连接，内置自动重连机制。

**示例:**
```typescript
await transport.start();
```

---

#### 2. `waitForConnect()` - 等待连接建立

```typescript
transport.waitForConnect(timeout: number): Promise<boolean>
```

**参数:**
| 参数 | 类型 | 说明 |
|------|------|------|
| `timeout` | `number` | 等待超时时间（毫秒） |

**返回:** `Promise<boolean>` - 是否连接成功

**示例:**
```typescript
const connected = await transport.waitForConnect(5000);
if (!connected) {
    console.error('连接超时');
}
```

---

#### 3. `request()` - 发送请求

```typescript
transport.request<T>(method: string, params: any[]): Promise<T>
```

**参数:**
| 参数 | 类型 | 说明 |
|------|------|------|
| `method` | `string` | RPC 方法名 |
| `params` | `any[]` | 方法参数数组 |

**返回:** `Promise<T>` - 响应结果

**示例:**
```typescript
// 认证
const authResult = await transport.request<{
    success: boolean;
    sessionId: string;
    message?: string;
}>('messageChannel/handleAuth', [accessToken]);

// 发送消息
await transport.request('messageChannel/fromWebUserMessage', [
    '你好',
    { name: 'main', type: 'agent' },
    [],
    []
]);

// 开始新会话
const newSession = await transport.request<{
    success: boolean;
    sessionId: string;
}>('messageChannel/startNewSession', []);
```

---

#### 4. `registerHandleMethod()` - 注册推送事件处理器

```typescript
transport.registerHandleMethod(
    method: string,
    handler: (...args: any[]) => void
): void
```

**参数:**
| 参数 | 类型 | 说明 |
|------|------|------|
| `method` | `string` | 事件方法名 |
| `handler` | `(...args: any[]) => void` | 事件处理函数 |

**示例:**
```typescript
transport.registerHandleMethod('onWeb/assistantMessage', (data) => {
    console.log('收到 AI 回复:', data);
});
```

---

#### 5. `dispose()` - 释放资源

```typescript
transport.dispose(): void
```

**说明:** 关闭连接并清理所有资源。

**示例:**
```typescript
transport.dispose();
```

---

### 推送事件订阅详解

#### 1. `onWeb/assistantMessage` - 助手消息（流式）

**触发时机:** AI 生成回复时，会分多次推送消息块

**数据结构:**
```typescript
interface AssistantMessageEventData {
    message: string;      // 消息内容（单次推送的文本片段）
    agentName: string;    // 响应的智能体名称
}
```

**使用示例:**
```typescript
// 当前正在接收的消息索引
let currentMessageIndex: number | null = null;

transport.registerHandleMethod('onWeb/assistantMessage', (data: AssistantMessageEventData) => {
    const { message, agentName } = data;

    if (currentMessageIndex === null) {
        // 第一次收到消息，创建新消息
        const newMessage: HistoryMessage = {
            id: `${Date.now()}`,
            role: MessageRole.Assistant,
            content: message,
            agent: agentName,
            timestamp: Date.now(),
            isStreaming: true  // 标记为正在流式接收
        };
        messages.push(newMessage);
        currentMessageIndex = messages.length - 1;
    } else {
        // 后续消息块，追加到现有消息
        messages[currentMessageIndex].content += message;
    }
});
```

**注意事项:**
- 消息是流式推送的，需要将多个片段拼接成完整消息
- 第一次收到时创建新消息，后续追加内容
- 使用 `isStreaming` 标记消息是否正在接收中

---

#### 2. `onWeb/agentDone` - 智能体单轮完成

**触发时机:** 单个智能体完成一轮回复时触发

**数据结构:**
```typescript
interface OnceDoneEventData {
    agentName: string;    // 完成的智能体名称
}
```

**使用示例:**
```typescript
transport.registerHandleMethod('onWeb/agentDone', (data: OnceDoneEventData) => {
    const { agentName } = data;
    console.log(`智能体 ${agentName} 完成回复`);

    // 结束该智能体的流式消息状态
    if (currentMessageIndex !== null && messages[currentMessageIndex]) {
        messages[currentMessageIndex].isStreaming = false;
    }
    currentMessageIndex = null;
});
```

---

#### 3. `onWeb/done` - 会话完成

**触发时机:** 所有智能体都完成回复，整个会话轮次结束

**数据结构:**
```typescript
// 无参数
```

**使用示例:**
```typescript
transport.registerHandleMethod('onWeb/done', () => {
    console.log('所有回复完成');

    // 结束所有流式消息
    messages.forEach(msg => {
        if (msg.isStreaming) {
            msg.isStreaming = false;
        }
    });

    // 重置状态
    currentMessageIndex = null;
    isLoading.value = false;
});
```

---

#### 4. `onWeb/error` - 错误消息

**触发时机:** 处理过程中发生错误

**数据结构:**
```typescript
interface ErrorEventData {
    error: string;        // 错误信息
    agentName: string;    // 发生错误的智能体名称
}
```

**使用示例:**
```typescript
transport.registerHandleMethod('onWeb/error', (data: ErrorEventData) => {
    const { error, agentName } = data;
    console.error(`智能体 ${agentName} 错误:`, error);

    // 添加错误消息
    messages.push({
        id: `${Date.now()}`,
        role: MessageRole.Error,
        content: error,
        agent: agentName,
        timestamp: Date.now()
    });

    // 重置状态
    currentMessageIndex = null;
    isLoading.value = false;
});
```

---

#### 5. `onWeb/askUserMessage` - 询问用户

**触发时机:** AI 需要用户提供更多信息或做出选择

**数据结构:**
```typescript
interface WorkflowActionRunAskUserMessage {
    agent: string;        // 询问的智能体名称
    askMessage: string;   // 询问内容
    items: string[];      // 可选项列表（如有）
}
```

**使用示例:**
```typescript
transport.registerHandleMethod('onWeb/askUserMessage', (data: WorkflowActionRunAskUserMessage) => {
    const { agent, askMessage, items } = data;
    console.log(`智能体 ${agent} 询问:`, askMessage);

    // 添加询问消息
    messages.push({
        id: `${Date.now()}`,
        role: MessageRole.AskUser,
        content: askMessage,
        agent: agent,
        timestamp: Date.now()
    });

    // 如果有选项，显示给用户选择
    if (items && items.length > 0) {
        // 显示选项列表
        showOptions(items);
    }
});

// 用户回答后发送
function answerUser(answer: string) {
    transport.request('messageChannel/fromWebUserMessage', [
        answer,
        { name: currentAgent, type: 'agent' },
        [],
        []
    ]);
}
```

---

#### 6. `onWeb/userAnswer` - 用户回答

**触发时机:** 用户回答智能体的询问时触发

**数据结构:**
```typescript
interface UserAnswerEventData {
    agentName: string;    // 智能体名称
    userAnswer: string;   // 用户回答内容
}
```

**使用示例:**
```typescript
transport.registerHandleMethod('onWeb/userAnswer', (data: UserAnswerEventData) => {
    const { agentName, userAnswer } = data;
    console.log(`用户回答智能体 ${agentName}:`, userAnswer);

    // 添加用户回答消息
    messages.push({
        id: `${Date.now()}`,
        role: MessageRole.UserAnswer,
        content: userAnswer,
        agent: agentName,
        timestamp: Date.now()
    });
});
```

---

#### 7. `onWeb/askAgentMessage` - 智能体间消息

**触发时机:** 智能体之间相互调用时触发

**数据结构:**
```typescript
interface AskAgentMessageEventData {
    message: {
        content: string;      // 消息内容
        fromAgent: string;    // 发起调用的智能体
        toAgent: string;      // 被调用的智能体
    };
}
```

**使用示例:**
```typescript
transport.registerHandleMethod('onWeb/askAgentMessage', (data: AskAgentMessageEventData) => {
    const { content, fromAgent, toAgent } = data.message;
    console.log(`智能体 ${fromAgent} 调用 ${toAgent}:`, content);

    // 添加智能体间消息
    messages.push({
        id: `${Date.now()}`,
        role: MessageRole.AskAgent,
        content: content,
        agent: toAgent,
        fromAgent: fromAgent,
        timestamp: Date.now()
    });

    // 确保两个智能体都在列表中
    addAgent({ name: fromAgent, description: '' });
    addAgent({ name: toAgent, description: '' });
});
```

---

#### 8. `onWeb/toolCallBefore` - 工具调用前

**触发时机:** 智能体准备调用工具时触发

**数据结构:**
```typescript
interface ToolCallBeforeEventData {
    toolName: string;     // 工具名称
    agentName: string;    // 调用工具的智能体
    args: Record<string, any>;  // 工具参数
}
```

**使用示例:**
```typescript
transport.registerHandleMethod('onWeb/toolCallBefore', (data: ToolCallBeforeEventData) => {
    const { toolName, agentName, args } = data;
    console.log(`智能体 ${agentName} 调用工具 ${toolName}:`, args);

    // 找到最后一条助手消息，添加工具调用记录
    const lastAssistantMsg = messages.findLast(
        m => m.agent === agentName && m.role === MessageRole.Assistant
    );

    if (lastAssistantMsg) {
        if (!lastAssistantMsg.toolCalls) {
            lastAssistantMsg.toolCalls = [];
        }
        lastAssistantMsg.toolCalls.push({
            toolName,
            args,
            status: 'pending',
            timestamp: Date.now()
        });
    }
});
```

---

#### 9. `onWeb/toolCallSuccess` - 工具调用成功

**触发时机:** 工具调用成功完成时触发

**数据结构:**
```typescript
interface ToolCallSuccessEventData {
    toolName: string;     // 工具名称
    agentName: string;    // 调用工具的智能体
    result: string;       // 工具返回结果
}
```

**使用示例:**
```typescript
transport.registerHandleMethod('onWeb/toolCallSuccess', (data: ToolCallSuccessEventData) => {
    const { toolName, agentName, result } = data;
    console.log(`智能体 ${agentName} 工具 ${toolName} 调用成功`);

    // 更新对应的工具调用状态
    const agentMessages = messages.filter(m => m.agent === agentName);
    for (let i = agentMessages.length - 1; i >= 0; i--) {
        const msg = agentMessages[i];
        if (msg.toolCalls) {
            const toolCall = msg.toolCalls.find(
                tc => tc.toolName === toolName && tc.status === 'pending'
            );
            if (toolCall) {
                toolCall.status = 'success';
                toolCall.result = result;
                break;
            }
        }
    }
});
```

---

#### 10. `onWeb/toolCallFailed` - 工具调用失败

**触发时机:** 工具调用失败时触发

**数据结构:**
```typescript
interface ToolCallFailedEventData {
    toolName: string;     // 工具名称
    agentName: string;    // 调用工具的智能体
    error: string;        // 错误信息
}
```

**使用示例:**
```typescript
transport.registerHandleMethod('onWeb/toolCallFailed', (data: ToolCallFailedEventData) => {
    const { toolName, agentName, error } = data;
    console.error(`智能体 ${agentName} 工具 ${toolName} 调用失败:`, error);

    // 更新对应的工具调用状态
    const agentMessages = messages.filter(m => m.agent === agentName);
    for (let i = agentMessages.length - 1; i >= 0; i--) {
        const msg = agentMessages[i];
        if (msg.toolCalls) {
            const toolCall = msg.toolCalls.find(
                tc => tc.toolName === toolName && tc.status === 'pending'
            );
            if (toolCall) {
                toolCall.status = 'failed';
                toolCall.error = error;
                break;
            }
        }
    }
});
```

---

#### 11. `onWeb/updateAgentTokens` - 更新 Token 数量

**触发时机:** 智能体上下文窗口 token 数量变化时触发

**数据结构:**
```typescript
interface UpdateAgentTokensEventData {
    agentName: string;    // 智能体名称
    tokens: number;       // 当前 token 数量
}
```

**使用示例:**
```typescript
const agentTokens = ref<Record<string, number>>({});

transport.registerHandleMethod('onWeb/updateAgentTokens', (data: UpdateAgentTokensEventData) => {
    const { agentName, tokens } = data;
    agentTokens.value[agentName] = tokens;
    console.log(`智能体 ${agentName} token 数量: ${tokens}`);
});
```

---

#### 12. `onWeb/issueBoardReplyMessage` - 问题看板回复

**触发时机:** 问题看板收到回复时触发

**数据结构:**
```typescript
interface IssueBoardReplyMessageData {
    issueBoardId: string;  // 问题看板 ID
    agentName: string;     // 回复的智能体名称
    message: string;       // 回复内容
}
```

**使用示例:**
```typescript
transport.registerHandleMethod('onWeb/issueBoardReplyMessage', (data: IssueBoardReplyMessageData) => {
    const { issueBoardId, agentName, message } = data;
    console.log(`问题看板 ${issueBoardId} 收到回复:`, message);

    // 更新问题看板消息列表
    addIssueBoardMessage(issueBoardId, {
        agent: agentName,
        content: message,
        timestamp: Date.now()
    });
});
```

---

### 完整集成示例

```typescript
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { WebSocketTransport } from '@xyxandwxx/transport';
import { getWebSocketConfig, MessageRole } from '@xyxandwxx/api-gateway';
import type {
    Agent,
    HistoryMessage,
    AssistantMessageEventData,
    ErrorEventData,
    WorkflowActionRunAskUserMessage,
    UserAnswerEventData,
    AskAgentMessageEventData,
    ToolCallBeforeEventData,
    ToolCallSuccessEventData,
    ToolCallFailedEventData,
    UpdateAgentTokensEventData,
} from '@xyxandwxx/api-gateway';

export const useChatStore = defineStore('chat', () => {
    // 状态
    const messages = ref<HistoryMessage[]>([]);
    const agents = ref<Agent[]>([]);
    const isConnected = ref(false);
    const isLoading = ref(false);
    const sessionId = ref('');
    const agentTokens = ref<Record<string, number>>({});

    // Transport 实例
    let transport: WebSocketTransport | null = null;
    let isAuthenticated = false;
    let currentMessageIndex: number | null = null;

    /**
     * 初始化 Transport
     */
    const initTransport = () => {
        if (transport) {
            transport.dispose();
        }

        const token = localStorage.getItem('accessToken');
        const wsConfig = getWebSocketConfig();
        const wsPath = `${wsConfig.path}?token=${token}${sessionId.value ? '&sessionId=' + sessionId.value : ''}`;

        transport = new WebSocketTransport(
            'fromWeb',
            window.location.hostname,
            wsConfig.port,
            wsPath,
            wsConfig.reconnectDelay
        );

        transport.showLog = false;
        transport.timeout = -1;

        // 连接事件
        transport.onConnectedEvent = () => {
            isConnected.value = true;
            if (token && !isAuthenticated) {
                authenticate(token);
            }
        };

        transport.onDisconnectedEvent = () => {
            isConnected.value = false;
            isAuthenticated = false;
        };

        transport.onReconnectedEvent = () => {
            isAuthenticated = false;
            if (token) {
                authenticate(token);
            }
        };

        // 注册消息处理器
        registerHandlers();

        return transport;
    };

    /**
     * 注册所有消息处理器
     */
    const registerHandlers = () => {
        if (!transport) return;

        // 助手消息（流式）
        transport.registerHandleMethod('onWeb/assistantMessage', (data: AssistantMessageEventData) => {
            const { message, agentName } = data;
            const agent = agentName || 'main';

            if (currentMessageIndex === null) {
                messages.value.push({
                    id: `${Date.now()}`,
                    role: MessageRole.Assistant,
                    content: message,
                    agent,
                    timestamp: Date.now(),
                    isStreaming: true
                });
                currentMessageIndex = messages.value.length - 1;
                addAgent({ name: agent, description: '' });
            } else {
                messages.value[currentMessageIndex].content += message;
            }
        });

        // 智能体完成
        transport.registerHandleMethod('onWeb/agentDone', (data) => {
            if (currentMessageIndex !== null && messages.value[currentMessageIndex]) {
                messages.value[currentMessageIndex].isStreaming = false;
            }
            currentMessageIndex = null;
        });

        // 会话完成
        transport.registerHandleMethod('onWeb/done', () => {
            messages.value.forEach(msg => {
                if (msg.isStreaming) msg.isStreaming = false;
            });
            currentMessageIndex = null;
            isLoading.value = false;
        });

        // 错误
        transport.registerHandleMethod('onWeb/error', (data: ErrorEventData) => {
            messages.value.push({
                id: `${Date.now()}`,
                role: MessageRole.Error,
                content: data.error,
                agent: data.agentName || 'main',
                timestamp: Date.now()
            });
            currentMessageIndex = null;
            isLoading.value = false;
        });

        // 询问用户
        transport.registerHandleMethod('onWeb/askUserMessage', (data: WorkflowActionRunAskUserMessage) => {
            messages.value.push({
                id: `${Date.now()}`,
                role: MessageRole.AskUser,
                content: data.askMessage,
                agent: data.agent,
                timestamp: Date.now()
            });
        });

        // 用户回答
        transport.registerHandleMethod('onWeb/userAnswer', (data: UserAnswerEventData) => {
            messages.value.push({
                id: `${Date.now()}`,
                role: MessageRole.UserAnswer,
                content: data.userAnswer,
                agent: data.agentName,
                timestamp: Date.now()
            });
        });

        // 智能体间消息
        transport.registerHandleMethod('onWeb/askAgentMessage', (data: AskAgentMessageEventData) => {
            const { content, fromAgent, toAgent } = data.message;
            messages.value.push({
                id: `${Date.now()}`,
                role: MessageRole.AskAgent,
                content,
                agent: toAgent,
                fromAgent,
                timestamp: Date.now()
            });
            addAgent({ name: fromAgent, description: '' });
            addAgent({ name: toAgent, description: '' });
        });

        // 工具调用前
        transport.registerHandleMethod('onWeb/toolCallBefore', (data: ToolCallBeforeEventData) => {
            const lastMsg = messages.value.findLast(
                m => m.agent === data.agentName && m.role === MessageRole.Assistant
            );
            if (lastMsg) {
                if (!lastMsg.toolCalls) lastMsg.toolCalls = [];
                lastMsg.toolCalls.push({
                    toolName: data.toolName,
                    args: data.args,
                    status: 'pending',
                    timestamp: Date.now()
                });
            }
        });

        // 工具调用成功
        transport.registerHandleMethod('onWeb/toolCallSuccess', (data: ToolCallSuccessEventData) => {
            updateToolCallStatus(data.agentName, data.toolName, 'success', data.result);
        });

        // 工具调用失败
        transport.registerHandleMethod('onWeb/toolCallFailed', (data: ToolCallFailedEventData) => {
            updateToolCallStatus(data.agentName, data.toolName, 'failed', undefined, data.error);
        });

        // Token 数量更新
        transport.registerHandleMethod('onWeb/updateAgentTokens', (data: UpdateAgentTokensEventData) => {
            agentTokens.value[data.agentName] = data.tokens;
        });
    };

    /**
     * 更新工具调用状态
     */
    const updateToolCallStatus = (
        agentName: string,
        toolName: string,
        status: 'success' | 'failed',
        result?: string,
        error?: string
    ) => {
        const agentMessages = messages.value.filter(m => m.agent === agentName);
        for (let i = agentMessages.length - 1; i >= 0; i--) {
            const msg = agentMessages[i];
            if (msg.toolCalls) {
                const tc = msg.toolCalls.find(t => t.toolName === toolName && t.status === 'pending');
                if (tc) {
                    tc.status = status;
                    if (result) tc.result = result;
                    if (error) tc.error = error;
                    break;
                }
            }
        }
    };

    /**
     * 添加智能体到列表
     */
    const addAgent = (agent: Agent) => {
        if (!agents.value.find(a => a.name === agent.name)) {
            agents.value.push(agent);
        }
    };

    /**
     * 连接并认证
     */
    const connect = async (token: string) => {
        if (isConnected.value && isAuthenticated) return;

        if (!transport) {
            initTransport();
        }

        await transport!.start();
        const connected = await transport!.waitForConnect(5000);
        if (!connected) {
            throw new Error('连接超时');
        }

        isConnected.value = true;
        await authenticate(token);
    };

    /**
     * 认证
     */
    const authenticate = async (token: string) => {
        if (!transport) return;

        const result = await transport.request<{
            success: boolean;
            sessionId: string;
            message?: string;
        }>('messageChannel/handleAuth', [token]);

        if (result.success) {
            isAuthenticated = true;
            sessionId.value = result.sessionId;

            // 启动消息通道
            await transport.request('messageChannel/startChannel', []);
        } else {
            throw new Error(result.message || '认证失败');
        }
    };

    /**
     * 发送消息
     */
    const sendMessage = async (
        content: string,
        agentName: string = 'main',
        documents: any[] = [],
        knowledgeIds: string[] = []
    ) => {
        if (!transport || !isAuthenticated) {
            throw new Error('未连接或未认证');
        }

        isLoading.value = true;
        currentMessageIndex = null;

        // 添加用户消息到列表
        messages.value.push({
            id: `${Date.now()}`,
            role: MessageRole.User,
            content,
            agent: agentName,
            timestamp: Date.now()
        });

        // 发送到后端
        await transport.request('messageChannel/fromWebUserMessage', [
            content,
            { name: agentName, type: 'agent' },
            documents,
            knowledgeIds
        ]);
    };

    /**
     * 开始新会话
     */
    const startNewSession = async () => {
        if (!transport || !isAuthenticated) {
            throw new Error('未连接或未认证');
        }

        const result = await transport.request<{
            success: boolean;
            sessionId: string;
        }>('messageChannel/startNewSession', []);

        if (result.success) {
            sessionId.value = result.sessionId;
            messages.value = [];
            agents.value = [];
            agentTokens.value = {};
        } else {
            throw new Error('创建新会话失败');
        }
    };

    /**
     * 切换到历史会话
     */
    const switchToHistory = async (targetSessionId: string) => {
        if (!transport || !isAuthenticated) {
            throw new Error('未连接或未认证');
        }

        const result = await transport.request<{
            success: boolean;
            sessionId: string;
        }>('messageChannel/switchToHistory', [targetSessionId]);

        if (result.success) {
            sessionId.value = result.sessionId;
            messages.value = [];
            agents.value = [];
        } else {
            throw new Error('切换会话失败');
        }
    };

    /**
     * 终止当前会话
     */
    const terminateSession = async () => {
        if (!transport || !isAuthenticated) return;
        await transport.request('onWeb/terminateSession', []);
    };

    /**
     * 断开连接
     */
    const disconnect = () => {
        if (transport) {
            transport.dispose();
            transport = null;
        }
        isConnected.value = false;
        isAuthenticated = false;
    };

    return {
        // 状态
        messages,
        agents,
        isConnected,
        isLoading,
        sessionId,
        agentTokens,

        // 方法
        connect,
        disconnect,
        sendMessage,
        startNewSession,
        switchToHistory,
        terminateSession,
    };
});
```

---

### 调用规则总结

| 规则 | 说明 |
|------|------|
| **先认证后使用** | 连接建立后必须先调用 `handleAuth` 认证，否则无法发送消息 |
| **流式消息拼接** | `assistantMessage` 是分块推送的，需要拼接成完整消息 |
| **状态管理** | 使用 `isStreaming` 标记消息是否正在接收中 |
| **消息顺序** | 先添加用户消息到列表，再发送到后端 |
| **错误处理** | 监听 `onWeb/error` 事件处理错误 |
| **自动重连** | `WebSocketTransport` 内置自动重连机制，重连后需要重新认证 |
| **资源释放** | 组件卸载时调用 `dispose()` 释放资源 |
