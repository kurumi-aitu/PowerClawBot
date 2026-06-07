# grep 实现说明

## 概要
`grep` 是一个基于 `ripgrep` 的文件内容搜索工具。它支持正则表达式模式、目录/文件路径、glob 过滤、不同输出模式、上下文行、大小写无关搜索、多行匹配、结果分页和权限/忽略规则。

## 输入 schema
- `pattern`: 正则表达式模式，必填。
- `path`: 可选，文件或目录路径，默认当前工作目录。
- `glob`: 可选，文件过滤模式，如 `*.js` 或 `*.{ts,tsx}`。
- `output_mode`: `content` / `files_with_matches` / `count`，默认 `files_with_matches`。
- `-B`: 上下文行数，输出模式为 `content` 时有效。
- `-A`: 后续上下文行数，输出模式为 `content` 时有效。
- `-C` / `context`: 上下文行数别名。
- `-n`: 是否显示行号，默认 `true`，仅在 `content` 模式有效。
- `-i`: 是否忽略大小写搜索。
- `type`: ripgrep 文件类型过滤。
- `head_limit`: 结果条数上限，默认 250；0 表示不限制。
- `offset`: 跳过前 N 条结果。
- `multiline`: 是否启用多行模式（`. matches newlines`）。

## 输出 schema
- `mode`: 输出模式。
- `numFiles`: 匹配文件数。
- `filenames`: 文件路径列表。
- `content`: 内容结果字符串。
- `numLines`: 匹配行数（content 模式）。
- `numMatches`: 总匹配数（count 模式）。
- `appliedLimit` / `appliedOffset`: 实际应用的分页信息。

## 主要逻辑
- `GrepTool` 通过 `buildTool({...})` 构建，且 `isConcurrencySafe() -> true`、`isReadOnly() -> true`。
- `searchHint`: `search file contents with regex (ripgrep)`。
- `userFacingName()` 返回 `Search`。
- `getPath()` 返回搜索路径或当前工作目录。
- `toAutoClassifierInput()` 返回 `pattern` 或 `pattern in path`，供自动分类器使用。
- `isSearchOrReadCommand()` 标记为 `isSearch: true, isRead: false`。


## 调用实现 (`call`) 细节
1. 计算 `absolutePath`，使用 `expandPath(path)` 或当前工作目录。
2. 初始化 `ripgrep` 参数：
   - `--hidden` 搜索隐藏文件。
   - 排除版本控制目录 `.git`, `.svn`, `.hg`, `.bzr`, `.jj`, `.sl`。
   - `--max-columns 500` 限制行长度，避免大量 base64/minified 内容。
   - 可选 `-U --multiline-dotall` 用于多行模式。
   - 可选 `-i`、`-n`、`-l`、`-c`、上下文行、类型过滤、glob 模式。
   - 如果 pattern 以 `-` 开头，使用 `-e` 避免被 ripgrep 解析为参数。
3. 处理 `glob`：支持逗号与空格分隔，保留大括号模式。
4. 添加忽略规则：
   - 从 `appState.toolPermissionContext` 中提取 `getFileReadIgnorePatterns`。
   - 规范化为工作目录相关路径，并转换成 ripgrep 的 `--glob !pattern` 形式。
5. 排除孤立插件缓存目录：调用 `getGlobExclusionsForPluginCache(absolutePath)`。
6. 执行 `ripGrep(args, absolutePath, abortController.signal)`。

## 结果处理
### content 模式
- 先应用 `head_limit` / `offset`，避免处理大量行。
- 将绝对路径转换为相对路径以节省 token。
- 返回 `content` 和 `numLines`，并附加分页说明。

### count 模式
- 同样先应用 `head_limit` / `offset`。
- 解析每行 `path:count`，计算总匹配数与文件数。
- 返回 `content` 与 `numMatches`。

### files_with_matches 模式
- 通过 `Promise.allSettled` 获取文件 mtime，并按修改时间降序排序；Windows 或 stat 失败时用 0 作为后备。
- 应用 `head_limit` / `offset`。
- 将绝对路径转成相对路径。
- 返回 `filenames` 与 `numFiles`。

## 工具结果映射
-  根据 `mode` 格式化输出文本。
  - `content`: 显示匹配内容，并在需要时附上分页说明。
  - `count`: 追加总匹配数与文件数摘要。
  - `files_with_matches`: 显示文件列表或 `No files found`。

## 辅助函数
- `applyHeadLimit(items, limit, offset)`: 实现分页；`limit=0` 表示不截断。
- `formatLimitInfo(appliedLimit, appliedOffset)`: 格式化分页提示文本。

## 重要行为与设计原则
- 通过 `--hidden` 搜索隐藏文件，确保覆盖工作区内所有内容。
- 通过 `--max-columns 500` 避免大行输出泛滥。
- 结果分页优先于路径转换，避免对无效数据进行额外处理。
- 排除 VCS 目录与插件缓存目录，减少噪声并提高性能。
- `files_with_matches` 模式按 mtime 排序，优先显示最近修改的文件。
- 兼顾安全：UNC 路径规避 stat、权限通过通用读取权限系统。

## 建议
- 对于大搜索结果，使用 `head_limit` 与 `offset` 控制输出。
- `content` 模式下启用 `-n` 可获得行号；默认展示为 `files_with_matches` 更节省 token。
- 对 `pattern` 以 `-` 开头的搜索必须使用 `-e` 传递。

## 示例输入
```json
{
  "pattern": "TODO",
  "path": "src",
  "glob": "*.ts",
  "output_mode": "content",
  "context": 2,
  "-n": true,
  "head_limit": 50
}
```
