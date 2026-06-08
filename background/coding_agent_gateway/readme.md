# coding_agent_gateway 后台技术文档

## 基于Go的coding agent后端网关实现

基于 `pkg/serverids` + `pkg/merr`，集成 coding_agent 的快照管理和提交历史功能。

## 技术栈

- Go
- pkg/ore (依赖注入)
- pkg/serverids (实例获取)
- logging/slog (日志)
- gateway (HTTP 网关)

## 功能概览

### Gateway（HTTP网关层）

- 快照创建 / 列表 / 删除（基于 git tag）
- 提交并推送（基于 git commit + push）
- 提交历史查询（基于 git log）

### Features（核心功能层）

- 快照管理（git tag 操作）
- 提交历史（git commit/push 操作）
- git 环境检测（启动时验证）

## API 路由

### 快照管理

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/coding-agent/snapshots` | 创建快照 |
| GET | `/api/coding-agent/snapshots` | 获取快照列表 |
| DELETE | `/api/coding-agent/snapshots/:name` | 删除快照 |

### 提交历史

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/coding-agent/history` | 提交并推送 |
| GET | `/api/coding-agent/history` | 获取提交历史 |

## git 操作说明

- 所有操作需要传递 `workspacePath` 参数
- 快照使用 `git tag -a` 创建带注释的 tag
- 提交执行 `git add -A && git commit -m <message> && git push`
- 启动时检测 git 环境，未安装则拒绝启动
