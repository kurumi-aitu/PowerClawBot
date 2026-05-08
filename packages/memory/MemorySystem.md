# MemorySystem 类文档

`MemorySystem` 实现 `IAgentMemorySystem` 接口，提供三层记忆架构：上下文压缩 -> 中短期记忆 -> 长期记忆，支持自动归档、自动遗忘、召回率统计和 LLM 记忆精炼。

## 目录

- [数据模型](#数据模型)
- [属性](#属性)
- [路径工具方法](#路径工具方法)
- [文件读写方法](#文件读写方法)
- [工具方法](#工具方法)
- [内部查询方法](#内部查询方法)
- [中短期记忆管理](#中短期记忆管理)
- [公开接口](#公开接口)
- [回忆相关私有方法](#回忆相关私有方法)

---

## 数据模型

### ShortTermMemory

中短期记忆条目结构：

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 唯一标识，格式 `stm_<timestamp>_<random>` |
| `title` | `string` | 记忆标题（从第一条用户消息提取前50字） |
| `createdAt` | `number` | 创建时间戳 |
| `lastRecalledAt` | `number` | 最后一次被召回的时间戳 |
| `recallCount` | `number` | 被召回次数 |
| `dateFolder` | `string` | 日期文件夹，格式 `YYYY-MM-DD` |

### 存储目录结构

```
<rootDir>/users/<username>/memory/
  <agentName>/
    index.json          # 长期记忆索引
    vectors.json        # 向量索引
    <id>.md             # 长期记忆内容文件
    short-term/
      index.json        # 中短期记忆索引
      YYYY-MM-DD/
        <id>.md         # 中短期记忆内容文件
```

---

## 属性

### `agentMemoryPrompt?: string`

代理内存提示，可供外部设置。

### `contextAutoCompact: ContextAutoCompact | undefined` (getter)

懒加载的上下文自动压缩器。首次访问时通过 `new ContextAutoCompact(config, logger)` 实例化。

### `logger: ILogger | undefined`

日志记录器，通过 `@autoWired` 依赖注入。

### `messageMiddleware?: IMessageOrientedMiddleware`

消息中间件，用于发送压缩通知事件。

### `config?: IPowerClawConfig`

系统配置，包含 `rootDir` 和 `chatSettings`。

### `textEmbedding?: ITextEmbedding`

文本嵌入模型（可选），用于向量相似度检索增强。

---

## 路径工具方法

### `getUserMemoryDir(username: string): string`

获取用户记忆根目录路径。

**返回**: `<rootDir>/users/<username>/memory`

### `getAgentMemoryDir(username: string, agentName: string): string`

获取指定智能体的记忆目录路径。

**返回**: `<userMemoryDir>/<agentName>`

### `getAgentIndexFile(username: string, agentName: string): string`

获取长期记忆索引文件路径。

**返回**: `<agentMemoryDir>/index.json`

### `getAgentVectorsFile(username: string, agentName: string): string`

获取向量索引文件路径。

**返回**: `<agentMemoryDir>/vectors.json`

### `getShortTermDir(username: string, agentName: string): string`

获取中短期记忆根目录路径。

**返回**: `<agentMemoryDir>/short-term`

### `getShortTermDateDir(username: string, agentName: string, dateFolder: string): string`

获取中短期记忆按日期分组的目录路径。

**返回**: `<shortTermDir>/<dateFolder>`

### `getShortTermIndexFile(username: string, agentName: string): string`

获取中短期记忆索引文件路径。

**返回**: `<shortTermDir>/index.json`

### `formatDate(ts: number): string`

将时间戳格式化为 `YYYY-MM-DD` 字符串，用于日期文件夹命名。

---

## 文件读写方法

### `readAgentIndex(username, agentName): Promise<LongTermMemory[]>`

读取长期记忆索引文件，文件不存在时返回空数组。

### `writeAgentIndex(username, agentName, memories): Promise<void>`

写入长期记忆索引文件。

### `readAgentVectors(username, agentName): Promise<Record<string, number[]>>`

读取向量索引文件，文件不存在时返回空对象。

### `writeAgentVectors(username, agentName, vectors): Promise<void>`

写入向量索引文件。

### `readMemoryContent(username, agentName, id): Promise<string>`

读取指定长期记忆的内容（`.md` 文件）。

### `writeMemoryContent(username, agentName, id, content): Promise<void>`

写入指定长期记忆的内容。

### `deleteMemoryContent(username, agentName, id): Promise<void>`

删除指定长期记忆的内容文件。

### `readShortTermIndex(username, agentName): Promise<ShortTermMemory[]>`

读取中短期记忆索引文件。

### `writeShortTermIndex(username, agentName, memories): Promise<void>`

写入中短期记忆索引文件。

### `readShortTermContent(username, agentName, dateFolder, id): Promise<string>`

读取指定中短期记忆的内容文件。

### `writeShortTermContent(username, agentName, dateFolder, id, content): Promise<void>`

写入指定中短期记忆的内容文件。

### `deleteShortTermContent(username, agentName, dateFolder, id): Promise<void>`

删除指定中短期记忆的内容文件。

---

## 工具方法

### `limitMemories(memories, limit?): LongTermMemory[]`

对记忆列表进行数量限制。当 `limit` 存在且大于 0 时，返回前 `limit` 条；否则返回全部。

---

## 内部查询方法

### `queryLongTermMemories(username, opts?): Promise<LongTermMemory[]>`

查询长期记忆列表。

**参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `username` | `string` | 用户名 |
| `opts.agentName` | `string?` | 按智能体名称过滤 |
| `opts.keyword` | `string?` | 关键词检索 |
| `opts.limit` | `number?` | 返回数量上限 |
| `opts.includeContent` | `boolean?` | 是否读取 content 内容，默认 `true` |

**检索逻辑**:
1. 如果配置了 `textEmbedding`，优先使用向量相似度检索（余弦相似度）
2. 向量检索失败或无配置时，回退到文本关键词匹配（title + content 包含关键词）
3. 无关键词时按 `updatedAt` 降序排列

**返回**: 匹配的长期记忆列表

### `queryShortTermMemories(username, agentName, keyword?): Promise<Array<ShortTermMemory & { content }>>`

查询中短期记忆列表。

**参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `username` | `string` | 用户名 |
| `agentName` | `string` | 智能体名称 |
| `keyword` | `string?` | 关键词过滤 |

**检索逻辑**:
1. 遍历中短期记忆索引
2. 如有关键词，匹配 `title + content` 的文本包含
3. 按 `createdAt` 降序排列

**返回**: 匹配的中短期记忆列表（包含内容）

### `saveLongTermMemory(username, memory): Promise<LongTermMemory>`

保存或更新一条长期记忆。

**逻辑**:
- 新记忆：自动生成 `id`（格式 `mem_<timestamp>_<random>`），设置 `createdAt` 和 `updatedAt`
- 已存在记忆：合并更新，刷新 `updatedAt`
- 如有 `textEmbedding`，自动生成并保存向量

**返回**: 保存后的记忆对象

### `deleteLongTermMemory(username, id): Promise<boolean>`

删除指定 ID 的长期记忆。

**逻辑**: 遍历所有智能体目录查找对应 ID，删除索引条目、内容文件和向量。

**返回**: 是否删除成功

---

## 中短期记忆管理

### `saveShortTermMemory(username, agentName, messages): Promise<void>`

将一组消息保存为中短期记忆。

**逻辑**:
1. 生成日期文件夹 `YYYY-MM-DD` 和唯一 ID
2. 从第一条用户消息提取标题（前50字）
3. 将消息列表格式化为 Markdown 文本（`role: content` 格式）
4. 写入索引文件和内容文件

### `scanAndPromoteShortTermMemories(username, agentName): Promise<void>`

扫描中短期记忆，将重要度达标的归档到长期记忆。

**重要度计算公式**:
```
importance = recallCount / daysSinceCreated
daysSinceCreated = max(1, (now - createdAt) / (1000 * 60 * 60 * 24))
```

**逻辑**:
1. 遍历所有中短期记忆，计算重要度
2. 重要度 >= `memoryArchiveThreshold`（默认 1.0）的记忆被归档
3. 归档时：创建长期记忆 -> 删除中短期记忆文件 -> 更新索引
4. 归档的长期记忆标签为 `['auto-promoted', 'short-term']`

---

## 公开接口

### `getUserMemorys(username): Promise<LongTermMemory[]>`

获取用户的所有长期记忆列表。**不读取 content 字段**，减少数据量，适合前端展示。

### `getMemoryDetail(memoryId): Promise<string>`

获取指定长期记忆的详情（content 字段）。

**逻辑**: 遍历所有用户的所有智能体目录查找对应 ID 的记忆内容文件。

**返回**: 记忆内容字符串，未找到时返回空字符串。

### `rememory(userMessage, context?): Promise<string | undefined>`

根据用户当前输入消息，回忆相关内容。

**参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `userMessage` | `string` | 用户输入消息 |
| `context` | `IAgentBuildMessageContext?` | 智能体构建消息上下文 |

**逻辑**:
1. 从 `context` 中提取 `username` 和 `agent.name`
2. 根据 `chatSettings.memoryRefineEnabled` 决定走哪个分支：
   - `true` 且 `context` 存在：调用 `rememoryWithRefine`（LLM 精炼）
   - `false` 或 `context` 不存在：调用 `rememoryWithoutRefine`（直接截断）

**返回**: 组装后的记忆提示文本，无相关记忆时返回 `undefined`

### `archiveMemory(agentContext): Promise<void>`

归档上下文为记忆。这是记忆系统的入口方法。

**执行流程**:
1. **上下文压缩**：调用 `contextAutoCompact.autoCompact()` 检查是否需要压缩
   - 如压缩成功，发送事件通知，将被压缩的原始消息存入中短期记忆
   - 如未压缩，记录原因
2. **扫描归档**：调用 `scanAndPromoteShortTermMemories` 将达标的中短期记忆提升为长期记忆

---

## 回忆相关私有方法

### `assembleCandidates(longTermMemories, shortTermMemories, extractCount)`

组装候选记忆，为每条记忆分配顺序 ID。

**逻辑**:
1. 长期记忆优先分配顺序 ID（`00001`, `00002`...）
2. 中短期记忆补足到 `extractCount` 条
3. 建立 `seq -> {type, realId}` 映射表

**返回**:
```typescript
{
  candidates: Array<{ seq: string; type: 'long'|'short'; realId: string; title: string; content: string }>;
  seqToReal: Map<string, { type: 'long'|'short'; realId: string }>;
}
```

### `buildMemoryPromptText(candidates): string`

根据候选记忆构建带顺序标记的记忆提示文本。

**输出格式示例**:
```markdown
# 历史记忆

[00001]
## 记忆标题1
记忆内容1...

[00002]
## 记忆标题2
记忆内容2...
```

### `parseRecalledBySeqIds(memoryText): Set<string>`

从文本中解析被保留的顺序 ID。使用正则 `/\[(\d{5})\]/g` 匹配所有 `[00001]` 格式的标记。

### `updateRecallStats(username, agentName, recalledSeqIds, seqToReal): Promise<void>`

更新被召回记忆的统计信息。

**逻辑**:
1. 通过 `seqToReal` 映射将顺序 ID 转回真实 ID
2. 分别更新长期记忆索引和中短期记忆索引中的：
   - `recallCount` + 1
   - `lastRecalledAt` = 当前时间
3. 写回索引文件

### `rememoryWithoutRefine(userMessage, username, agentName): Promise<string | undefined>`

**不经过 LLM 精炼**的回忆流程。

**执行步骤**:
1. 查询长期记忆（limit = `memoryExtractCount`）
2. 查询中短期记忆
3. 组装候选记忆并分配顺序 ID
4. 构建带标记的记忆文本
5. **Token 控制**：如超过 2000 tokens，逐步截断至目标范围内
6. 解析文本中保留的 `[00001]` 标记
7. 更新召回统计
8. 检查并遗忘低召回率长期记忆

### `rememoryWithRefine(userMessage, username, agentName, context): Promise<string | undefined>`

**经过 LLM 精炼**的回忆流程。

**执行步骤**:
1-4. 同 `rememoryWithoutRefine`
5. 构建 LLM 精炼提示词，要求输出严格 JSON 格式：
   ```json
   { "ids": ["00001", "00002"], "content": "筛选后的精炼记忆内容" }
   ```
6. 调用 `fakeAgentToAsk` 执行 LLM 查询
7. 从 LLM 输出中提取 JSON 块
8. 解析 `ids` 数组，通过 `seqToReal` 映射更新召回统计
9. 返回 `content` 字段内容（LLM 精炼后的文本）

**失败回退**: JSON 解析失败时自动回退到 `rememoryWithoutRefine`

### `forgetLowRecallLongTermMemories(username, agentName): Promise<void>`

遗忘低召回率的长期记忆。

**遗忘条件**（满足其一即遗忘）：
1. 存在超过 7 天 且 `importance < memoryForgetThreshold`（默认 0.1）
2. 从未被召回（recallCount = 0）且存在超过 30 天

**重要度计算公式**:
```
importance = recallCount / daysSinceCreated
```

**逻辑**: 遍历长期记忆索引，计算每条记忆的重要度，删除符合条件的记忆文件和向量，更新索引。

---

## 配置项

通过 `ChatSettings` 控制记忆系统行为：

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| `memoryExtractCount` | `number` | 5 | rememory 时提取的记忆片段数量上限 |
| `memoryRefineEnabled` | `boolean` | true | 是否启用 LLM 记忆精炼 |
| `memoryArchiveThreshold` | `number` | 3.0 | 中短期记忆自动归档阈值（recallCount / days） |
| `memoryForgetThreshold` | `number` | 0.1 | 长期记忆遗忘阈值 |
