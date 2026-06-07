# glob 实现说明


## 概述
`glob` 用于根据 glob 模式查找匹配的文件路径。它是只读的、并发安全的工具，返回匹配文件列表及执行时长，并对结果做截断保护以避免过大结果集。

## 输入 schema
- `pattern` (string) - 必填，glob 模式，用于匹配文件名。
- `path` (string, optional) - 搜索目录；省略时使用当前工作目录。注意：若要使用默认目录，请省略该字段（不要填 `undefined` 或 `null`）。

## 输出 schema
- `durationMs` (number) - 执行耗时（毫秒）。
- `numFiles` (number) - 匹配到的文件数量。
- `filenames` (string[]) - 匹配文件路径数组（已相对化以节省 token）。
- `truncated` (boolean) - 是否因结果上限被截断（默认上限为 100）。

## 主要逻辑
- 通过 `buildTool({...})` 导出；`isConcurrencySafe() => true`、`isReadOnly() => true`。
- 默认结果上限：100
- 使用 `glob(input.pattern, GlobTool.getPath(input), { limit, offset: 0 }, abortController.signal, appState.toolPermissionContext)` 执行匹配；该 `glob` 会应用权限/忽略规则并返回 `files` 和 `truncated` 标志。
- 将匹配的绝对路径通过 `toRelativePath` 转换为相对路径以节省模型上下文 token。

## 验证与权限
- `validateInput({ path })`：若提供 `path`，展开为绝对路径并验证其存在性且为目录。
  - 对 UNC 路径短路返回 true（避免触发 NTLM 认证泄露）。
  - 若路径不存在，使用 `suggestPathUnderCwd` 提供 cwd 建议并返回错误（errorCode:1）。
  - 若路径存在但非目录，返回错误（errorCode:2）。
- `checkPermissions()`：调用 `checkReadPermissionForTool(GlobTool, input, appState.toolPermissionContext)`，使用通用读取权限系统决定是否允许。
- `preparePermissionMatcher`：为权限规则匹配提供通配符匹配器。

## 结果映射
- `mapToolResultToToolResultBlockParam`：当 `filenames` 为空返回 `No files found`，否则返回按行连接的文件列表；若 `truncated` 为 true，会在结果末尾添加截断提示建议更具体的路径或模式。

## 设计要点与安全性
- 通过 `globLimits` 控制默认返回数量，避免将大量文件路径注入模型上下文。
- 对 UNC 路径与其他工具保持一致的安全短路策略，以避免触发网络身份验证。
- 使用 `toRelativePath` 相对化路径以节省 token 并避免泄露绝对系统路径细节。
- 与其它搜索类工具（如 `GrepTool`）一致：权限与忽略模式由 `toolPermissionContext` 驱动，保证跨工具策略一致性。

## 建议
- 若期望遍历非常大的目录，先缩小 `path` 或更具体的 `pattern`，并调整 `globLimits` 以分页获取结果。
- 若想要文件内容匹配而非仅文件名，使用 `GrepTool`（基于 ripgrep）。

## 示例
请求示例：
```json
{ "pattern": "**/*.ts", "path": "src" }
```

返回示例：
```json
{
  "durationMs": 12,
  "numFiles": 3,
  "filenames": ["src/index.ts", "src/utils/foo.ts", "src/tools/GlobTool/GlobTool.ts"],
  "truncated": false
}
```
