# API 数据结构规范

本文档记录了前后端接口的数据结构规范，确保Go版本与TypeScript源项目保持一致。

## Messages API

### GET /api/messages/:sessionId

获取指定会话的历史消息。

#### 请求参数

**URL参数：**
- `sessionId` (string, required) - 会话ID

**Query参数：**
- `limit` (integer, optional) - 每页消息数量，默认50，范围1-200
- `offset` (integer, optional) - 跳过的消息数量，默认0
- `beforeTimestamp` (integer, optional) - 获取该时间戳之前的消息

#### 响应格式

```json
{
  "success": true,
  "data": {
    "title": "会话标题",
    "agentGroups": ["group1", "group2"],
    "messages": [
      {
        "role": "user",
        "content": "消息内容",
        "timestamp": 1234567890,
        "id": "msg-id-123",
        "agent": "agent-name"
      }
    ],
    "agents": [
      {
        "name": "agent-name",
        "description": "智能体描述"
      }
    ],
    "pagination": {
      "total": 100,
      "limit": 50,
      "offset": 0,
      "hasMore": true
    }
  }
}
```

#### ⚠️ 重要提示

**前端期望的数据结构：**

✅ **正确** - 嵌套结构，messages在data.messages中：
```json
{
  "success": true,
  "data": {
    "messages": []  // ← messages是data的属性
  }
}
```

❌ **错误** - 直接返回数组：
```json
{
  "success": true,
  "data": []  // ← 前端尝试遍历data.messages会报错
}
```

**错误示例：**
如果返回错误的结构，前端会报错：
```
TypeError: historyMessages is not iterable
```

这是因为前端代码期望：
```javascript
const { messages } = response.data;  // 期望messages是数组
for (const msg of messages) { ... }  // 遍历messages
```

如果返回 `data: []`，则 `messages` 是 `undefined`，导致遍历失败。

---

## Messages类型定义

### HistoryMessage

历史消息的数据结构：

```typescript
interface HistoryMessage {
  role: MessageRole;           // 消息角色
  content: string;             // 消息内容
  reasonContent?: string;      // 推理内容
  timestamp: number;           // 时间戳（毫秒）
  id: string;                  // 消息ID
  agent: string;               // 智能体名称
  
  // 用户消息特有字段
  documents?: Array<{
    path: string;
    content: string;
  }>;
  
  // 助手消息特有字段
  toolCalls?: Array<{
    toolName: string;
    args: string;
    status: 'success' | 'failed';
    result?: string;
    error?: string;
  }>;
  
  // 智能体间消息特有字段
  fromAgent?: string;
  toAgent?: string;
}
```

### MessageRole

消息角色枚举：

```typescript
enum MessageRole {
  User = 'user',
  Assistant = 'assistant',
  ToolResult = 'tool_result',
  AskUser = 'ask_user',
  AskAgent = 'ask_agent',
  System = 'system'
}
```

---

## Pagination

分页信息结构：

```json
{
  "total": 100,      // 总消息数
  "limit": 50,       // 每页数量
  "offset": 0,       // 当前偏移量
  "hasMore": true    // 是否有更多消息
}
```

**分页逻辑：**

1. **默认行为**（`offset=0` 且无 `beforeTimestamp`）：
   - 返回最新的 `limit` 条消息
   - `hasMore` 表示是否有更早的消息

2. **明确分页**（指定 `offset`）：
   - 从 `offset` 位置开始返回 `limit` 条消息
   - `hasMore` 表示后面是否还有消息

3. **滚动加载**（指定 `beforeTimestamp`）：
   - 返回该时间戳之前的 `limit` 条消息
   - 用于向上滚动加载更早的消息

---

## 其他相关API

### GET /api/messages/history/sessions

获取用户的会话历史列表。

**响应：**
```json
{
  "success": true,
  "data": [
    {
      "sessionId": "session-123",
      "title": "会话标题",
      "lastMessageTime": 1234567890,
      "messageCount": 10
    }
  ]
}
```

### GET /api/messages/:sessionId/overview

获取会话概览数据。

**响应：**
```json
{
  "success": true,
  "data": {
    "tokens": 1000,
    "startTime": 1234567890,
    "usedModels": [...],
    "workspaceDir": "/path/to/workspace",
    "agentContexts": [...]
  }
}
```

### DELETE /api/messages/:sessionId/:messageId

删除指定消息。

**响应：**
```json
{
  "success": true,
  "message": "Message deleted successfully",
  "data": {
    "messageId": "msg-123"
  }
}
```

---

## Go实现示例

### messages.go 正确实现

```go
messageRouter.GET("/:sessionId", func(c *gin.Context) {
    sessionId := c.Param("sessionId")
    limit, _ := strconv.Atoi(c.DefaultQuery("limit", "50"))
    offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))

    // 返回符合前端期望的嵌套结构
    c.JSON(http.StatusOK, gin.H{
        "success": true,
        "data": gin.H{
            "title":       "",
            "agentGroups": []string{},
            "messages":    []interface{}{},  // ← 必须是数组
            "agents":      []interface{}{},
            "pagination": gin.H{
                "total":   0,
                "limit":   limit,
                "offset":  offset,
                "hasMore": false,
            },
        },
    })
})
```

### ❌ 错误实现

```go
// 错误示例1：直接返回数组
c.JSON(http.StatusOK, gin.H{
    "success": true,
    "data":    []interface{}{},  // ❌ 前端期望data.messages
})

// 错误示例2：缺少messages字段
c.JSON(http.StatusOK, gin.H{
    "success": true,
    "data": gin.H{
        "title": "",
        // ❌ 缺少messages字段
    },
})

// 错误示例3：messages不是数组
c.JSON(http.StatusOK, gin.H{
    "success": true,
    "data": gin.H{
        "messages": nil,  // ❌ 应该是[]而不是nil
    },
})
```

---

## 测试验证

### 测试命令

```bash
# 测试messages API
curl "http://localhost:3000/api/messages/test-session?limit=10"
```

### 预期输出

```json
{
  "success": true,
  "data": {
    "title": "",
    "agentGroups": [],
    "messages": [],
    "agents": [],
    "pagination": {
      "total": 0,
      "limit": 10,
      "offset": 0,
      "hasMore": false
    }
  }
}
```

### 验证清单

- ✅ `success` 字段为 `true`
- ✅ `data` 是对象（不是数组）
- ✅ `data.messages` 存在且是数组
- ✅ `data.pagination` 存在且包含所有字段
- ✅ 所有数组字段使用 `[]` 而不是 `null`

---

## 常见问题

### Q: 为什么前端报 "historyMessages is not iterable"？

**A:** 因为API返回的数据结构不正确。前端期望：
```javascript
const { messages } = response.data;
```

如果返回 `data: []`，则 `messages` 是 `undefined`，无法遍历。

**解决方法：** 确保返回 `data: { messages: [] }` 结构。

---

### Q: 空数组应该用 `[]` 还是 `null`？

**A:** 应该用 `[]`。

```go
// ✅ 正确
"messages": []interface{}{}

// ❌ 错误
"messages": nil
```

原因：前端代码会直接遍历数组，`null` 会导致错误。

---

### Q: 如何确保Go和TypeScript版本一致？

**A:** 参考步骤：

1. 查看源项目TypeScript代码
2. 理解数据结构
3. 在Go中实现相同结构
4. 使用curl测试验证
5. 对比JSON输出

---

## 参考

- 源项目TypeScript实现：`F:\workspace\nodejs\power-claw-bot\packages\gateway\src\routes\messages.ts`
- Go版本实现：`F:\workspace\go\power-claw-bot_go\gateway\routes\messages.go`
