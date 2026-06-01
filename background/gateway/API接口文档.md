# Power Claw Bot API 接口文档

> 基础路径: `/api`

---

## 目录

- [健康检查](#健康检查)
- [用户管理](#用户管理)
- [智能体管理](#智能体管理)
- [智能体组管理](#智能体组管理)
- [技能管理](#技能管理)
- [工具管理](#工具管理)
- [模型管理](#模型管理)
- [配置管理](#配置管理)
- [知识库查询](#知识库查询)
- [知识库组](#知识库组)
- [会话管理](#会话管理)
- [消息管理](#消息管理)
- [问题看板](#问题看板)
- [MCP 服务](#mcp-服务)
- [文件上传](#文件上传)
- [工作空间](#工作空间)
- [定时任务](#定时任务)
- [日志](#日志)

---

## 健康检查

### 检查服务状态

```
GET /api/health
```

**响应:**
```json
{
    "success": true,
    "message": "网关服务正在运行",
    "timestamp": "2026-05-30T12:00:00+08:00"
}
```

---

## 用户管理

### 用户注册

```
POST /api/users/register
```

**请求体:**
```json
{
    "username": "string (必填, 3-30字符)",
    "password": "string (必填, 最少6位)",
    "role": "string (可选: admin/user/tenant, 默认user)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "用户注册成功",
    "data": {
        "id": "string",
        "username": "string",
        "role": "string",
        "agent": "string",
        "createdAt": "string"
    }
}
```

### 用户登录

```
POST /api/users/login
```

**请求体:**
```json
{
    "username": "string (必填)",
    "password": "string (必填)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "用户登录成功",
    "data": {
        "user": {
            "id": "string",
            "username": "string",
            "role": "string",
            "agent": "string"
        },
        "accessToken": "string",
        "refreshToken": "string"
    }
}
```

### 租户登录

```
POST /api/users/tenant-login
```

**请求体:**
```json
{
    "tenantName": "string (必填, 3-30字符)",
    "tenantSecret": "string (必填)",
    "tenantId": "string (创建时必填)"
}
```

**响应:**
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

### 退出登录

```
POST /api/users/logout
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "message": "用户退出登录成功"
}
```

### 获取当前用户信息

```
GET /api/users/me
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "data": {
        "id": "string",
        "username": "string",
        "role": "string",
        "agent": "string",
        "isEnabled": true,
        "createdAt": "string",
        "updatedAt": "string"
    }
}
```

### 更新当前用户信息

```
PUT /api/users/me
```

**请求头:** `Authorization: Bearer <token>`

**请求体:**
```json
{
    "password": "string (可选, 最少6位)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "用户信息更新成功"
}
```

### 获取所有用户列表（管理员）

```
GET /api/users/
```

**请求头:** `Authorization: Bearer <token>` (需要管理员权限)

**响应:**
```json
{
    "success": true,
    "data": [
        {
            "id": "string",
            "username": "string",
            "role": "string",
            "isEnabled": true,
            "agent": "string",
            "createdAt": "string",
            "updatedAt": "string"
        }
    ]
}
```

### 更新用户 Agent 绑定（管理员）

```
PUT /api/users/:userId/agent
```

**请求头:** `Authorization: Bearer <token>` (需要管理员权限)

**请求体:**
```json
{
    "agent": "string"
}
```

**响应:**
```json
{
    "success": true,
    "message": "用户 Agent 绑定更新成功",
    "data": {
        "id": "string",
        "username": "string",
        "role": "string",
        "agent": "string"
    }
}
```

---

## 智能体管理

### 获取所有智能体

```
GET /api/agents
```

**响应:**
```json
{
    "success": true,
    "data": [
        {
            "name": "string",
            "describe": "string",
            "systemPrompt": "string",
            "isEnabled": true,
            "tools": ["string"],
            "skills": ["string"],
            "subAgents": ["string"],
            "knowledgeIds": ["string"]
        }
    ]
}
```

### 创建智能体

```
POST /api/agents/
```

**请求体:**
```json
{
    "name": "string (必填)",
    "describe": "string (必填)",
    "systemPrompt": "string (必填)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "智能体创建成功",
    "data": { }
}
```

### 获取单个智能体

```
GET /api/agents/:name
```

**响应:**
```json
{
    "success": true,
    "data": { }
}
```

### 更新智能体

```
PUT /api/agents/:name
```

**请求体:**
```json
{
    "describe": "string",
    "systemPrompt": "string",
    "tools": ["string"],
    "skills": ["string"],
    "subAgents": ["string"],
    "knowledgeIds": ["string"],
    "isEnabled": true
}
```

**响应:**
```json
{
    "success": true,
    "message": "智能体更新成功",
    "data": { }
}
```

### 删除智能体

```
DELETE /api/agents/:name
```

**响应:**
```json
{
    "success": true,
    "message": "智能体删除成功",
    "data": { "name": "string" }
}
```

### 禁用/启用智能体

```
POST /api/agents/:name/disable
```

**请求体:**
```json
{
    "disabled": true
}
```

**响应:**
```json
{
    "success": true,
    "message": "智能体状态更新成功",
    "data": { "name": "string", "disabled": true }
}
```

### 克隆智能体

```
POST /api/agents/:name/clone
```

**请求体:**
```json
{
    "newName": "string (必填)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "智能体克隆成功",
    "data": { }
}
```

---

## 智能体组管理

### 获取所有智能体组

```
GET /api/agents/groups/list
```

**响应:**
```json
{
    "success": true,
    "data": [
        {
            "name": "string",
            "describe": "string",
            "entryAgent": "string",
            "members": ["string"]
        }
    ]
}
```

### 创建智能体组

```
POST /api/agents/groups/create
```

**请求体:**
```json
{
    "name": "string (必填)",
    "describe": "string",
    "entryAgent": "string"
}
```

**响应:**
```json
{
    "success": true,
    "message": "组创建成功",
    "data": { }
}
```

### 删除智能体组

```
DELETE /api/agents/groups/:name
```

**响应:**
```json
{
    "success": true,
    "message": "组删除成功",
    "data": { "name": "string" }
}
```

### 获取组成员

```
GET /api/agents/groups/:name/members
```

**响应:**
```json
{
    "success": true,
    "data": ["string"]
}
```

### 添加成员到组

```
POST /api/agents/groups/:name/members
```

**请求体:**
```json
{
    "agentName": "string (必填)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "成员添加成功",
    "data": { }
}
```

### 从组中移除成员

```
DELETE /api/agents/groups/:name/members/:agentName
```

**响应:**
```json
{
    "success": true,
    "message": "成员移除成功",
    "data": { }
}
```

### 导出智能体组

```
GET /api/agents/groups/:name/export
```

**响应:** ZIP 文件下载

### 导入智能体组

```
POST /api/agents/groups/import
```

**请求体:** `multipart/form-data`

| 字段 | 类型 | 说明 |
|------|------|------|
| file | File | ZIP 文件 |
| overwrite | string | 是否覆盖 ("true"/"false") |

**响应:**
```json
{
    "success": true,
    "message": "组导入成功"
}
```

---

## 技能管理

### 获取所有技能

```
GET /api/skills
```

**响应:**
```json
{
    "success": true,
    "data": [
        {
            "name": "string",
            "describe": "string",
            "prompt": "string",
            "global": true,
            "isEnabled": true
        }
    ]
}
```

### 上传技能包

```
POST /api/skills/upload
```

**请求体:** `multipart/form-data`

| 字段 | 类型 | 说明 |
|------|------|------|
| file | File | ZIP 文件 |

**响应:**
```json
{
    "success": true,
    "message": "技能 \"xxx\" 导入成功",
    "data": { "name": "string" }
}
```

### 获取单个技能

```
GET /api/skills/:name
```

**响应:**
```json
{
    "success": true,
    "data": {
        "name": "string",
        "describe": "string",
        "prompt": "string",
        "global": true
    }
}
```

### 创建技能

```
POST /api/skills/
```

**请求体:**
```json
{
    "name": "string (必填)",
    "describe": "string (必填)",
    "prompt": "string (必填)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "技能创建成功",
    "data": { }
}
```

### 更新技能

```
PUT /api/skills/:name
```

**请求体:**
```json
{
    "describe": "string",
    "prompt": "string",
    "global": true
}
```

**响应:**
```json
{
    "success": true,
    "message": "技能更新成功",
    "data": { }
}
```

### 删除技能

```
DELETE /api/skills/:name
```

**响应:**
```json
{
    "success": true,
    "message": "技能删除成功",
    "data": { "name": "string" }
}
```

### 禁用/启用技能

```
POST /api/skills/:name/disable
```

**请求体:**
```json
{
    "disabled": true
}
```

**响应:**
```json
{
    "success": true,
    "message": "技能禁用/启用成功",
    "data": { "name": "string", "disabled": true }
}
```

---

## 工具管理

### 获取所有工具

```
GET /api/tools
```

**响应:**
```json
{
    "success": true,
    "data": [
        {
            "name": "string",
            "describe": "string",
            "parameters": { }
        }
    ]
}
```

### 获取单个工具

```
GET /api/tools/:name
```

**响应:**
```json
{
    "success": true,
    "data": {
        "name": "string",
        "describe": "string",
        "parameters": { }
    }
}
```

---

## 模型管理

### 获取所有支持的模型

```
GET /api/models
```

**响应:**
```json
{
    "success": true,
    "data": [
        {
            "id": "string",
            "companyName": "string",
            "vendor": "string",
            "modelName": "string",
            "description": "string",
            "baseUrl": "string",
            "supports": ["string"],
            "maxContextTokenLength": 128000,
            "reasoning": false
        }
    ]
}
```

### 获取当前模型配置（脱敏）

```
GET /api/models/context
```

**响应:**
```json
{
    "success": true,
    "data": [
        {
            "id": "string",
            "apiKeys": ["sk-****xxxx"],
            "temperature": 1.0,
            "tokenUsage": { },
            "isEnable": true
        }
    ]
}
```

### 添加模型配置

```
POST /api/models/context
```

**请求体:**
```json
{
    "id": "string (必填)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "模型配置添加成功",
    "data": { }
}
```

### 更新模型配置

```
PUT /api/models/context/:id
```

**请求体:**
```json
{
    "temperature": 1.0,
    "isEnable": true
}
```

**响应:**
```json
{
    "success": true,
    "message": "模型配置更新成功"
}
```

### 删除模型配置

```
DELETE /api/models/context/:id
```

**响应:**
```json
{
    "success": true,
    "message": "模型配置删除成功"
}
```

### 添加 API Key

```
POST /api/models/context/:id/apikeys
```

**请求体:**
```json
{
    "apiKey": "string (必填)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "API Key 添加成功"
}
```

### 删除 API Key

```
DELETE /api/models/context/:id/apikeys
```

**请求体:**
```json
{
    "index": 0
}
```

**响应:**
```json
{
    "success": true,
    "message": "API Key 删除成功"
}
```

### 添加自定义模型

```
POST /api/models
```

**请求体:**
```json
{
    "id": "string (必填)",
    "companyName": "string (必填)",
    "vendor": "string (必填)",
    "modelName": "string (必填)",
    "baseUrl": "string (必填)",
    "supports": ["string"] (必填),
    "maxContextTokenLength": 128000 (必填)
}
```

**响应:**
```json
{
    "success": true,
    "message": "模型添加成功",
    "data": { }
}
```

### 更新模型信息

```
PUT /api/models/:id
```

**请求体:**
```json
{
    "companyName": "string",
    "vendor": "string",
    "modelName": "string",
    "description": "string",
    "baseUrl": "string",
    "supports": ["string"],
    "maxContextTokenLength": 128000
}
```

**响应:**
```json
{
    "success": true,
    "message": "模型更新成功",
    "data": { }
}
```

### 删除自定义模型

```
DELETE /api/models/:id
```

**响应:**
```json
{
    "success": true,
    "message": "模型删除成功"
}
```

---

## 配置管理

### 获取配置信息

```
GET /api/config
```

**响应:**
```json
{
    "success": true,
    "data": {
        "knowledgeRagConfig": { },
        "systemRuntimeInfo": { },
        "useModelContext": [ ],
        "version": "string",
        "contextCompactStrategyConfig": { },
        "toolCallConfig": { },
        "chatSettings": { }
    }
}
```

### 更新配置信息

```
PUT /api/config
```

**请求体:**
```json
{
    "knowledgeRagConfig": { },
    "contextCompactStrategyConfig": { },
    "toolCallConfig": { },
    "chatSettings": { }
}
```

**响应:**
```json
{
    "success": true,
    "message": "配置更新成功",
    "data": { }
}
```

---

## 知识库查询

### 查询知识库

```
POST /api/knowledge/query
```

**请求体:**
```json
{
    "query": "string (必填)",
    "knowledgeIds": ["string"]
}
```

**响应:**
```json
{
    "success": true,
    "data": "string (查询结果)"
}
```

### 语义搜索知识库

```
GET /api/knowledge/search?q=query&knowledgeIds=id1,id2
```

**查询参数:**

| 参数 | 类型 | 说明 |
|------|------|------|
| q | string | 必填，查询内容 |
| knowledgeIds | string | 可选，逗号分隔的知识库 ID |

**响应:**
```json
{
    "success": true,
    "data": "string (搜索结果)"
}
```

---

## 知识库组

### 获取知识库组列表

```
GET /api/knowledges/groups
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "data": {
        "groups": [
            {
                "id": "string",
                "name": "string",
                "description": "string",
                "username": "string",
                "workspace_id": "string",
                "doc_count": 0,
                "created_at": "string",
                "updated_at": "string"
            }
        ],
        "total": 0
    }
}
```

---

## 会话管理

### 获取用户会话历史

```
GET /api/session/history?username=xxx
```

**查询参数:**

| 参数 | 类型 | 说明 |
|------|------|------|
| username | string | 必填，用户名 |

**响应:**
```json
{
    "success": true,
    "data": [ ]
}
```

### 获取用户最新会话

```
GET /api/session/latest?username=xxx
```

**查询参数:**

| 参数 | 类型 | 说明 |
|------|------|------|
| username | string | 必填，用户名 |

**响应:**
```json
{
    "success": true,
    "data": {
        "sessionId": "string"
    }
}
```

---

## 消息管理

### 获取用户会话历史列表

```
GET /api/messages/history/sessions
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "data": [ ]
}
```

### 获取会话历史消息

```
GET /api/messages/:sessionId
```

**请求头:** `Authorization: Bearer <token>`

**查询参数:**

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| limit | int | 50 | 消息数量限制 (1-200) |
| offset | int | 0 | 偏移量 |
| beforeTimestamp | int | - | 时间戳过滤 |

**响应:**
```json
{
    "success": true,
    "data": {
        "title": "string",
        "agentGroups": [ ],
        "messages": [ ],
        "agents": [ ],
        "pagination": {
            "total": 0,
            "limit": 50,
            "offset": 0,
            "hasMore": false
        }
    }
}
```

### 获取会话概览

```
GET /api/messages/:sessionId/overview
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "data": {
        "tokens": 0,
        "startTime": "string",
        "usedModels": [ ],
        "workspaceDir": "string",
        "agentContexts": [ ]
    }
}
```

### 删除消息

```
DELETE /api/messages/:sessionId/:messageId?agentName=xxx
```

**请求头:** `Authorization: Bearer <token>`

**查询参数:**

| 参数 | 类型 | 说明 |
|------|------|------|
| agentName | string | 必填，智能体名称 |

**响应:**
```json
{
    "success": true,
    "message": "消息删除成功",
    "data": {
        "messageId": "string"
    }
}
```

---

## 问题看板

### 获取会话的所有问题看板

```
GET /api/issues/boards?sessionId=xxx
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "data": [
        {
            "issueBoardId": "string",
            "title": "string",
            "describe": "string",
            "createTime": 0,
            "subscribes": [ ],
            "messageCount": 0
        }
    ]
}
```

### 获取单个问题看板

```
GET /api/issues/boards/:boardId?sessionId=xxx
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "data": {
        "issueBoardId": "string",
        "title": "string",
        "describe": "string",
        "createTime": 0,
        "subscribes": [ ],
        "messageCount": 0
    }
}
```

### 创建问题看板

```
POST /api/issues/boards
```

**请求头:** `Authorization: Bearer <token>`

**请求体:**
```json
{
    "sessionId": "string (必填)",
    "title": "string (必填)",
    "describe": "string"
}
```

**响应:**
```json
{
    "success": true,
    "data": { }
}
```

### 更新问题看板

```
PUT /api/issues/boards/:boardId
```

**请求头:** `Authorization: Bearer <token>`

**请求体:**
```json
{
    "sessionId": "string (必填)",
    "title": "string",
    "describe": "string"
}
```

**响应:**
```json
{
    "success": true,
    "data": { }
}
```

### 删除问题看板

```
DELETE /api/issues/boards/:boardId?sessionId=xxx
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "message": "问题看板已删除"
}
```

### 获取看板订阅者

```
GET /api/issues/boards/:boardId/subscribes?sessionId=xxx
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "data": [
        {
            "name": "string",
            "type": "agent|group"
        }
    ]
}
```

### 添加订阅者

```
POST /api/issues/boards/:boardId/subscribes
```

**请求头:** `Authorization: Bearer <token>`

**请求体:**
```json
{
    "sessionId": "string (必填)",
    "name": "string (必填)",
    "type": "string (必填: agent|group)"
}
```

**响应:**
```json
{
    "success": true,
    "data": {
        "name": "string",
        "type": "agent|group"
    }
}
```

### 移除订阅者

```
DELETE /api/issues/boards/:boardId/subscribes/:subscriberName?sessionId=xxx&type=agent
```

**请求头:** `Authorization: Bearer <token>`

**查询参数:**

| 参数 | 类型 | 说明 |
|------|------|------|
| sessionId | string | 必填 |
| type | string | 必填，agent 或 group |

**响应:**
```json
{
    "success": true,
    "message": "订阅者已移除"
}
```

### 获取看板消息

```
GET /api/issues/boards/:boardId/messages?sessionId=xxx
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "data": {
        "board": {
            "issueBoardId": "string",
            "title": "string",
            "describe": "string",
            "subscribes": [ ]
        },
        "messages": [ ]
    }
}
```

---

## MCP 服务

### 获取所有 MCP 服务

```
GET /api/mcps
```

**响应:**
```json
{
    "success": true,
    "data": [
        {
            "name": "string",
            "type": "string",
            "config": { }
        }
    ]
}
```

### 添加 MCP 服务

```
POST /api/mcps
```

**请求体:**
```json
{
    "name": "string (必填)",
    "type": "string",
    "config": { }
}
```

**响应:**
```json
{
    "success": true,
    "message": "MCP 服务添加成功",
    "data": { }
}
```

### 更新 MCP 服务

```
PUT /api/mcps/:name
```

**请求体:**
```json
{
    "type": "string",
    "config": { }
}
```

**响应:**
```json
{
    "success": true,
    "message": "MCP 服务更新成功"
}
```

### 删除 MCP 服务

```
DELETE /api/mcps/:name
```

**响应:**
```json
{
    "success": true,
    "message": "MCP 服务删除成功"
}
```

### 获取 MCP 服务状态

```
GET /api/mcps/:name/status
```

**响应:**
```json
{
    "success": true,
    "data": {
        "name": "string",
        "connected": true
    }
}
```

---

## 文件上传

### 上传文件

```
POST /api/upload/
```

**请求体:** `multipart/form-data`

| 字段 | 类型 | 说明 |
|------|------|------|
| file | File | 文件 (最大 50MB) |

**响应:**
```json
{
    "success": true,
    "message": "文件上传成功",
    "data": {
        "filename": "string",
        "size": 0,
        "path": "string"
    }
}
```

### 上传头像

```
POST /api/upload/avatar
```

**请求体:** `multipart/form-data`

| 字段 | 类型 | 说明 |
|------|------|------|
| file | File | 图片文件 (最大 5MB, 支持 jpg/jpeg/png/gif) |

**响应:**
```json
{
    "success": true,
    "message": "头像上传成功",
    "data": {
        "path": "string"
    }
}
```

---

## 工作空间

### 浏览工作目录

```
GET /api/workspace/browse?path=xxx
```

**查询参数:**

| 参数 | 类型 | 说明 |
|------|------|------|
| path | string | 可选，目录路径，默认为根目录 |

**响应:**
```json
{
    "success": true,
    "data": {
        "path": "string",
        "items": [
            {
                "name": "string",
                "isDir": true,
                "size": 0,
                "modTime": "string"
            }
        ]
    }
}
```

### 创建目录

```
POST /api/workspace/mkdir
```

**请求体:**
```json
{
    "path": "string (必填)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "目录创建成功"
}
```

### 删除文件或目录

```
DELETE /api/workspace/
```

**请求体:**
```json
{
    "path": "string (必填)"
}
```

**响应:**
```json
{
    "success": true,
    "message": "删除成功"
}
```

---

## 定时任务

### 获取任务列表

```
GET /api/tasks
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "data": [ ]
}
```

### 获取单个任务

```
GET /api/tasks/:taskId
```

**请求头:** `Authorization: Bearer <token>`

**响应:**
```json
{
    "success": true,
    "data": { }
}
```

---

## 日志

### 日志流 (SSE)

```
GET /api/logs/stream
```

**响应:** Server-Sent Events 流

### 获取日志缓冲区

```
GET /api/logs/buffer
```

**响应:**
```json
{
    "success": true,
    "data": [ ]
}
```

---

## 错误响应格式

所有接口的错误响应格式统一为：

```json
{
    "success": false,
    "error": "错误信息"
}
```

## 认证

需要认证的接口需要在请求头中携带：

```
Authorization: Bearer <access_token>
```

Token 通过 `/api/users/login` 接口获取。
