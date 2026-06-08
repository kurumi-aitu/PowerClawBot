# Coding Agent Gateway API 文档

## 基础信息

- **Base URL**: `http://localhost:3001/api`
- **Content-Type**: `application/json`

## 响应格式

所有接口统一返回格式：

```json
{
  "success": true,
  "data": {},
  "message": "操作成功"
}
```

错误响应：

```json
{
  "success": false,
  "error": "错误信息"
}
```

---

## 快照管理（Snapshot）

### 创建快照

创建一个 git tag 作为代码快照。

**请求**

```
POST /api/coding-agent/snapshots
```

**请求体**

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| workspacePath | string | 是 | 工作目录路径 |
| name | string | 是 | 快照名称（tag 名称） |
| message | string | 否 | 快照描述 |

**请求示例**

```json
{
  "workspacePath": "/home/user/projects/my-app",
  "name": "v1.0.0",
  "message": "首个正式版本"
}
```

**响应**

```json
{
  "success": true,
  "message": "快照创建成功"
}
```

---

### 获取快照列表

获取所有快照（git tag）列表，按创建时间倒序排列。

**请求**

```
GET /api/coding-agent/snapshots?workspacePath=/home/user/projects/my-app
```

**查询参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| workspacePath | string | 是 | 工作目录路径 |

**响应**

```json
{
  "success": true,
  "data": [
    {
      "name": "v1.2.0",
      "message": "新增动画效果",
      "createdAt": "2026-06-07T10:30:00+08:00",
      "commitHash": "a1b2c3d"
    },
    {
      "name": "v1.1.0",
      "message": "修复样式问题",
      "createdAt": "2026-06-06T15:20:00+08:00",
      "commitHash": "e4f5g6h"
    }
  ]
}
```

**响应字段说明**

| 字段 | 类型 | 说明 |
|------|------|------|
| name | string | 快照名称（tag 名称） |
| message | string | 快照描述 |
| createdAt | string | 创建时间（ISO 8601 格式） |
| commitHash | string | 关联的 commit hash（短格式） |

---

### 删除快照

删除指定的快照（git tag）。

**请求**

```
DELETE /api/coding-agent/snapshots/:name?workspacePath=/home/user/projects/my-app
```

**路径参数**

| 参数 | 类型 | 说明 |
|------|------|------|
| name | string | 快照名称 |

**查询参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| workspacePath | string | 是 | 工作目录路径 |

**响应**

```json
{
  "success": true,
  "message": "快照已删除"
}
```

---

## 提交历史（History）

### 提交并推送

提交当前所有更改并推送到远程仓库。

**请求**

```
POST /api/coding-agent/history
```

**请求体**

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| workspacePath | string | 是 | 工作目录路径 |
| message | string | 是 | 提交说明 |

**请求示例**

```json
{
  "workspacePath": "/home/user/projects/my-app",
  "message": "feat: 新增用户登录功能"
}
```

**响应**

```json
{
  "success": true,
  "message": "提交并推送成功"
}
```

**说明**

该接口会依次执行：
1. `git add -A`（暂存所有更改）
2. `git commit -m <message>`（提交）
3. `git push`（推送到远程）

---

### 获取提交历史

获取提交历史记录。

**请求**

```
GET /api/coding-agent/history?workspacePath=/home/user/projects/my-app&limit=20
```

**查询参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| workspacePath | string | 是 | 工作目录路径 |
| limit | number | 否 | 返回条数，默认 50 |

**响应**

```json
{
  "success": true,
  "data": [
    {
      "hash": "a1b2c3d",
      "message": "feat: 新增用户登录功能",
      "author": "张三",
      "createdAt": "2026-06-07T10:30:00+08:00"
    },
    {
      "hash": "e4f5g6h",
      "message": "fix: 修复样式问题",
      "author": "李四",
      "createdAt": "2026-06-06T15:20:00+08:00"
    }
  ]
}
```

**响应字段说明**

| 字段 | 类型 | 说明 |
|------|------|------|
| hash | string | commit hash（短格式） |
| message | string | 提交说明 |
| author | string | 提交作者 |
| createdAt | string | 提交时间（ISO 8601 格式） |

---

## 健康检查

**请求**

```
GET /api/health
```

**响应**

```json
{
  "success": true,
  "message": "coding agent 网关服务正在运行",
  "timestamp": "2026-06-07T10:30:00+08:00"
}
```

---

## 错误码

| HTTP 状态码 | 说明 |
|-------------|------|
| 200 | 请求成功 |
| 201 | 创建成功 |
| 400 | 请求参数错误 |
| 500 | 服务器内部错误 |

---

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| CODING_AGENT_PORT | 服务端口 | 3001 |
| CODING_AGENT_HOST | 服务主机 | 0.0.0.0 |
| CODING_AGENT_CORS_ENABLED | 是否启用 CORS | true |
| GATEWAY_BASE_URL | 主 gateway 服务地址 | http://localhost:3000/api |
