# 提交1：记忆模块的实现

## 一、设计目标

1. **跨会话持久化**：支持用户在不同会话间共享记忆
2. **用户维度隔离**：记忆按用户目录组织，确保多用户场景下的数据隔离
3. **插件化兼容**：提供统一接口 `IAgentMemorySystem`，兼容 mem0 等第三方记忆组件
4. **低 Token 消耗**：默认组件避免频繁调用 LLM，仅在必要时使用
5. **分层架构**：单会话压缩（短期）+ 跨会话记忆（长期）双层设计
6. **向量检索增强**：通过 `ITextEmbedding` 接口可选接入向量模型，提升记忆检索质量

## 二、架构总览

```
┌─────────────────────────────────────────────────────────────┐
│                    IAgentMemorySystem                        │
│              (记忆系统统一接口，支持替换实现)                   │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  类型定义（内聚在接口文件中）                           │   │
│  │  ├─ LongTermMemory          长期记忆条目              │   │
│  │  └─ LongTermMemoryQuery     记忆查询条件              │   │
│  └─────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐      ┌─────────────────────────────┐  │
│  │  MemorySystem   │      │  第三方记忆插件 (mem0 等)    │  │
│  │  (默认实现)      │      │  (通过适配器注入)            │  │
│  └────────┬────────┘      └─────────────────────────────┘  │
│           │                                                  │
│           ▼                                                  │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              上下文自动压缩 (ContextAutoCompact)       │    │
│  │  ├─ 摘要压缩 (Summarize) ── 调用 LLM 生成摘要         │    │
│  │  ├─ 截断丢弃 (Truncate) ── 直接移除旧消息             │    │
│  │  └─ 滑动窗口 (SlidingWindow) ── 保留最近 N 条         │    │
│  └─────────────────────────────────────────────────────┘    │
│           │                                                  │
│           ▼                                                  │
│  ┌─────────────────────────────────────────────────────┐    │
│  │           长期记忆管理 (LongTermMemory)                │    │
│  │  存储: {rootDir}/users/{username}/memory/{agent}/    │    │
│  │  ├─ index.json    (记忆索引：元数据，无 LLM 开销)     │    │
│  │  ├─ vectors.json  (向量索引：可选，用于相似度检索)    │    │
│  │  └─ {id}.md       (记忆内容：按需读取)                 │    │
│  │                                                      │    │
│  │  检索策略：                                           │    │
│  │  ├─ 向量检索（优先）：通过 ITextEmbedding 生成向量    │    │
│  │  │                    计算余弦相似度排序              │    │
│  │  └─ 文本匹配（回退）：keyword 对标题+内容 includes    │    │
│  └─────────────────────────────────────────────────────┘    │
│           │                                                  │
│           ▼                                                  │
│  ┌─────────────────────────────────────────────────────┐    │
│  │           短期文件记忆 (SessionMemory)                 │    │
│  │  存储: {workspaceDir}/memorys/                       │    │
│  │  ├─ index.md  (记忆目录)                             │    │
│  │  └─ memory_{n}.md (原始记忆内容)                     │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

## 三、统一接口：IAgentMemorySystem

所有记忆组件（默认实现和第三方适配器）都必须实现此接口：

```typescript
interface IAgentMemorySystem {
    /** 智能体处理记忆上下文提示词（注入到 system prompt） */
    agentMemoryPrompt?: string;

    /** 单会话消息处理后的自动整理 */
    autoAgentMemoryAfterMessage(agentContext: IAgentBuildMessageContext): Promise<void>;

    // ==================== 长期记忆管理 ====================

    /** 获取用户的长期记忆列表 */
    getLongTermMemories(username: string, query?: LongTermMemoryQuery): Promise<LongTermMemory[]>;

    /** 保存一条长期记忆（id 已存在则更新） */
    saveLongTermMemory(username: string, memory: LongTermMemory): Promise<LongTermMemory>;

    /** 删除一条长期记忆 */
    deleteLongTermMemory(username: string, id: string): Promise<boolean>;

    /** 获取 Agent 的记忆摘要文本（用于注入到 System Prompt） */
    getAgentLongTermMemoryPrompt(username: string, agentName: string, maxTokens?: number): Promise<string>;

    /** 将短期会话记忆归档为长期记忆 */
    archiveSessionMemory(username: string, agentName: string, title: string, content: string, tags?: string[]): Promise<LongTermMemory>;
}

// 长期记忆条目（内聚在接口文件中，无需额外接口声明）
interface LongTermMemory {
    id: string;
    title: string;
    content: string;
    agentName?: string;
    createdAt: number;
    updatedAt: number;
    tags?: string[];
    importance?: number;
}

// 查询条件
interface LongTermMemoryQuery {
    agentName?: string;
    tags?: string[];
    keyword?: string;   // 支持向量相似度或文本匹配
    limit?: number;
}
```

## 四、默认实现：MemorySystem

### 4.1 依赖注入

```typescript
@autoWired(contextAutoCompactId)   // 上下文自动压缩器
@autoWired(loggerId)                // 日志记录器
@autoWired(messageMiddlewareId)     // 消息中间件
@autoWired(powerClawConfigId)       // 系统配置
@autoWired(textEmbeddingId)         // 文本嵌入模型（可选）
```

`ITextEmbedding` 为**可选注入**：
- 若容器中存在 `ITextEmbedding` 实现（如本地 ONNX 嵌入模型），则自动启用向量检索
- 若不存在，则完全回退到纯文本匹配，功能不受影响

### 4.2 单会话上下文压缩

与 `ContextAutoCompact` 配合，在每次 Agent 完成一轮对话后触发压缩：

```typescript
触发条件：
- 当前 Token 数 > 模型最大上下文 × percentageThreshold (默认 80%)

保留策略：
- 始终保留最近 reserveRecentMessages 条消息不参与压缩 (默认 4 条)
- 可压缩消息数 < minMessagesToCompact 时不压缩 (默认 2 条)

三种压缩策略：
├─ Summarize：调用 LLM 生成摘要（唯一使用 LLM 的场景）
├─ Truncate：直接移除旧消息（零 LLM 开销）
└─ SlidingWindow：保留最近 N 条（零 LLM 开销）
```

### 4.3 长期记忆管理

#### 4.3.1 存储目录结构

```
{config.rootDir}/
└── users/
    └── {username}/
        └── memory/
            └── {agentName}/
                ├── index.json      # 记忆索引（元数据数组）
                ├── vectors.json    # 向量索引（可选，{id: vector} 映射）
                ├── mem_123456_abc.md  # 记忆内容 1
                ├── mem_123789_def.md  # 记忆内容 2
                └── ...
```

**文件格式**：

- **`index.json`**：JSON 数组，每条记录包含元数据（不含完整内容，加速加载）
  ```json
  [
    {
      "id": "mem_123456_abc",
      "title": "用户偏好：喜欢 Python 语言",
      "agentName": "coder",
      "createdAt": 1714387200000,
      "updatedAt": 1714387200000,
      "tags": ["preference", "language"],
      "importance": 5
    }
  ]
  ```
- **`vectors.json`**：向量索引，记录每条记忆的嵌入向量
  ```json
  {
    "mem_123456_abc": [0.12, -0.34, 0.56, ...],
    "mem_123789_def": [-0.23, 0.45, -0.67, ...]
  }
  ```
- **`{id}.md`**：Markdown 格式的记忆内容文件

#### 4.3.2 记忆保存与向量生成

```typescript
public async saveLongTermMemory(username, memory): Promise<LongTermMemory> {
    // 1. 写入 index.json + {id}.md
    // 2. 若 ITextEmbedding 可用：
    //    - 调用 embed(title + "\n" + content) 生成向量
    //    - 写入 vectors.json
}
```

**向量生成策略**：
- 使用 `title + "\n" + content` 作为嵌入文本，确保标题权重
- 失败时仅记录 warn 日志，不影响记忆保存
- 无 ITextEmbedding 时跳过向量生成，vectors.json 不存在

#### 4.3.3 双重检索策略

**检索流程**：

```
用户输入 keyword
    │
    ▼
是否存在 ITextEmbedding？
    │
    ├─ 是 ──▶ embed(keyword) 生成查询向量
    │          │
    │          ▼
    │          遍历每个 agent 的 vectors.json
    │          计算余弦相似度
    │          │
    │          ▼
    │          按相似度降序排列
    │          过滤掉 score = 0 的结果
    │          │
    │          ▼
    │          返回结果
    │
    └─ 否 ──▶ 回退到纯文本匹配
               keyword.toLowerCase()
               对 title + content 做 includes 过滤
               按 updatedAt 降序排列
               返回结果
```

**余弦相似度计算**：

```typescript
private cosineSimilarity(a: number[], b: number[]): number {
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
```

**兜底机制**：
- 向量检索失败（嵌入模型异常、向量文件缺失）→ 自动回退到文本匹配
- 某条记忆无对应向量 → 回退到文本匹配（匹配成功给 0.3 分）

#### 4.3.4 记忆注入到 System Prompt

```typescript
const prompt = await memorySystem.getAgentLongTermMemoryPrompt('alice', 'coder', 2000);
// 返回示例：
// # 历史记忆（长期）
//
// ## 用户偏好：喜欢 Python 语言
// Alice 主要使用 Python 进行开发，偏好 FastAPI 框架...
//
// ## 项目背景：正在开发 AI 助手
// 当前项目是基于 React + Node.js 的 AI 助手桌面应用...
```

**注入策略**：
- 在 `SessionRuntime` 创建 Agent 上下文时调用
- 按 `updatedAt` 降序加载记忆，直到接近 `maxTokens` 阈值
- 通过 `maxTokens` 参数控制注入长度（默认 2000），避免占用过多上下文窗口

### 4.4 短期文件记忆（单会话）

由 `AgentBuildMessageContext` 提供，Agent/工具主动调用：

```typescript
// 保存记忆
await agentContext.saveToMemory(1, '用户偏好', 'Alice 喜欢 Python 语言');

// 加载记忆索引
const index = await agentContext.loadMemoryIndexContext();

// 加载指定记忆内容
const content = await agentContext.loadMemoryContent(['1', '3']);
```

存储目录：`{workspaceDir}/memorys/`

## 五、第三方组件适配

所有第三方组件通过实现 `IAgentMemorySystem` 接口来替换默认实现：

### 5.1 mem0 适配示例

```typescript
class Mem0MemoryAdapter implements IAgentMemorySystem {
    private mem0: Mem0Client;

    async autoAgentMemoryAfterMessage(agentContext: IAgentBuildMessageContext): Promise<void> {
        const messages = agentContext.messages.slice(-2);
        await this.mem0.add(messages, {
            user_id: agentContext.workflowPromptContext?.username,
            agent_id: agentContext.agent?.name,
        });
    }

    async getLongTermMemories(username: string, query?: LongTermMemoryQuery): Promise<LongTermMemory[]> {
        const results = await this.mem0.search(query?.keyword || '', {
            user_id: username,
            agent_id: query?.agentName,
        });
        return results.map(r => ({
            id: r.id,
            title: r.memory.slice(0, 50),
            content: r.memory,
            agentName: query?.agentName,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
        }));
    }

    async saveLongTermMemory(username: string, memory: LongTermMemory): Promise<LongTermMemory> {
        await this.mem0.add(memory.content, {
            user_id: username,
            agent_id: memory.agentName,
        });
        return memory;
    }

    async getAgentLongTermMemoryPrompt(username: string, agentName: string): Promise<string> {
        const memories = await this.mem0.getAll({ user_id: username, agent_id: agentName });
        return memories.map(m => m.memory).join('\n');
    }

    // deleteLongTermMemory、archiveSessionMemory 类似委托
}
```

### 5.2 注册方式

```typescript
// 注册默认 MemorySystem
container.register(agentMemorySystemId, MemorySystem);

// 注册 mem0 适配器（覆盖默认实现）
// container.register(agentMemorySystemId, Mem0MemoryAdapter);
```

## 六、LLM 使用策略（最小化 Token 消耗）

| 操作 | 是否使用 LLM | 说明 |
|------|-------------|------|
| 长期记忆读写 | 否 | 纯文件 I/O，JSON + Markdown |
| 长期记忆向量检索 | 否 | 纯数学计算（余弦相似度） |
| 长期记忆文本匹配 | 否 | 字符串 `includes` |
| 记忆注入 Prompt | 否 | 字符串拼接 + Token 估算截断 |
| 文件记忆读写 | 否 | 纯文件 I/O |
| 截断/滑动窗口压缩 | 否 | 数组操作 |
| 索引更新 | 否 | JSON 序列化 |
| Token 估算 | 否 | 字符数近似 |
| **摘要压缩** | **是** | 唯一使用 LLM 的场景，触发条件严格 |

**摘要压缩控制**：
- 仅当上下文超过 80% 模型最大长度时触发
- 使用专用轻量 Agent，temperature=1
- 输入仅发送需要压缩的旧消息（排除保留的最近消息）
- 可通过配置切换到 `Truncate` 或 `SlidingWindow` 实现零 LLM 开销

## 七、配置项

```typescript
interface ContextCompactStrategyConfig {
    enabled?: boolean;              // 是否启用压缩（默认 true）
    thresholdTokens?: number;       // 固定触发阈值
    percentageThreshold?: number;   // 百分比触发阈值（默认 0.8）
    targetTokens?: number;          // 固定目标 Token 数
    targetPercentage?: number;      // 百分比目标（默认 0.4）
    strategy?: ContextCompactStrategy; // 策略：summarize/truncate/slidingWindow
    reserveRecentMessages?: number; // 保留最近消息数（默认 4）
    summaryPrompt?: string;         // 自定义摘要提示词
    minMessagesToCompact?: number;  // 最小可压缩消息数（默认 2）
}
```

## 八、未来扩展

1. **记忆自动归档**：会话结束时自动提取关键信息保存为长期记忆
2. **记忆重要性评分**：基于访问频率和时效性动态调整 `importance`
3. **记忆过期机制**：支持 TTL，自动清理过时的记忆
4. **跨 Agent 共享**：同一用户下不同 Agent 共享公共记忆
5. **向量索引优化**：大规模场景下可选 HNSW 等近似最近邻算法替代线性扫描
