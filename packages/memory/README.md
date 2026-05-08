# Agent Memory System

智能体记忆系统，提供单会话上下文压缩和跨会话长期记忆管理功能。

## 功能特性

### 1. 单会话上下文压缩
- 自动监控上下文 Token 使用情况
- 支持多种压缩策略（摘要、截断、滑动窗口）
- 通过 `IContextAutoCompact` 接口实现压缩逻辑

### 2. 长期记忆管理（跨会话持久化）
- 基于文件系统的记忆存储
- 支持按智能体、标签、关键词检索
- 可选的向量相似度检索增强（通过 `ITextEmbedding`）
- 自动生成记忆摘要并注入到 System Prompt

## 架构设计

### 接口定义

#### IAgentMemorySystem
```typescript
export interface IAgentMemorySystem {
    // 单会话上下文压缩
    autoAgentMemoryAfterMessage(agentContext: IAgentBuildMessageContext): Promise<void>;
    
    // 长期记忆管理
    getLongTermMemories(username: string, query?: LongTermMemoryQuery): Promise<LongTermMemory[]>;
    saveLongTermMemory(username: string, memory: LongTermMemory): Promise<LongTermMemory>;
    deleteLongTermMemory(username: string, id: string): Promise<boolean>;
    getAgentLongTermMemoryPrompt(username: string, agentName: string, maxTokens?: number): Promise<string>;
    archiveSessionMemory(username: string, agentName: string, title: string, content: string, tags?: string[]): Promise<LongTermMemory>;
}
```

#### ITextEmbedding（可选）
```typescript
export interface ITextEmbedding {
    embed(text: string): Promise<number[]>;
    embeds(texts: string[]): Promise<number[][]>;
}
```

### 默认实现

`MemorySystem` 类提供了完整的默认实现：

- **存储位置**: `{rootDir}/users/{username}/memory/{agentName}/`
- **文件结构**:
  - `index.json`: 记忆索引（元数据）
  - `vectors.json`: 向量索引（如果启用了嵌入）
  - `{memoryId}.md`: 记忆内容文件

### 向量检索增强

如果注入了 `ITextEmbedding` 实现，系统将：

1. 保存记忆时自动生成向量并存储
2. 检索时使用余弦相似度排序
3. 如果向量生成或检索失败，自动回退到纯文本匹配

## 使用示例

### 1. 获取长期记忆

```typescript
const memories = await agentMemorySystem.getLongTermMemories('alice', {
    agentName: 'coder',
    tags: ['project', 'bug-fix'],
    keyword: 'authentication',
    limit: 10
});
```

### 2. 保存长期记忆

```typescript
const memory: LongTermMemory = {
    id: 'mem_xxx',
    title: '修复登录认证Bug',
    content: '在 login.ts 中发现 token 验证逻辑存在问题...',
    agentName: 'coder',
    tags: ['bug-fix', 'authentication'],
    importance: 8,
    createdAt: Date.now(),
    updatedAt: Date.now()
};

await agentMemorySystem.saveLongTermMemory('alice', memory);
```

### 3. 归档会话记忆

```typescript
await agentMemorySystem.archiveSessionMemory(
    'alice',
    'coder',
    '项目重构方案',
    '讨论了将单体应用拆分为微服务架构...',
    ['architecture', 'refactoring']
);
```

### 4. 获取记忆摘要（用于 System Prompt）

```typescript
const prompt = await agentMemorySystem.getAgentLongTermMemoryPrompt(
    'alice',
    'coder',
    2000 // maxTokens
);

// 返回格式化的 Markdown 摘要，包含最相关的记忆
```

## API 接口

### REST API

#### GET /api/memory
获取长期记忆列表

**Query Parameters:**
- `agentName`: 智能体名称
- `tags`: 标签（逗号分隔）
- `keyword`: 关键词
- `limit`: 最大返回数量

#### POST /api/memory
保存长期记忆

**Request Body:**
```json
{
    "id": "mem_xxx",
    "title": "记忆标题",
    "content": "记忆内容",
    "agentName": "coder",
    "tags": ["tag1", "tag2"],
    "importance": 8
}
```

#### DELETE /api/memory/:id
删除长期记忆

#### POST /api/memory/archive
归档会话记忆

**Request Body:**
```json
{
    "agentName": "coder",
    "title": "会话摘要",
    "content": "会话内容",
    "tags": ["tag1", "tag2"]
}
```

### 前端 API

```typescript
import { memoryApi } from '@xyxandwxx/api-gateway';

// 获取记忆列表
const result = await memoryApi.getAll({
    agentName: 'coder',
    keyword: 'authentication'
});

// 保存记忆
await memoryApi.save(memory);

// 删除记忆
await memoryApi.delete('mem_xxx');

// 归档会话
await memoryApi.archive({
    agentName: 'coder',
    title: '会话摘要',
    content: '会话内容'
});
```

## 集成到 Agent 运行时

系统已经自动集成到 Agent 运行时：

1. **自动压缩**: 每次 Agent 回复后自动触发上下文压缩检查
2. **长期记忆注入**: 在构建 System Prompt 时自动注入相关的长期记忆
3. **记忆向量化**: 如果配置了 `ITextEmbedding`，自动为记忆生成向量

## 扩展第三方实现

可以实现 `IAgentMemorySystem` 接口来对接第三方记忆服务（如 mem0）：

```typescript
import { IAgentMemorySystem } from '@xyxandwxx/common';

export class Mem0MemorySystem implements IAgentMemorySystem {
    async autoAgentMemoryAfterMessage(agentContext: IAgentBuildMessageContext): Promise<void> {
        // 对接 mem0 API
    }
    
    async getLongTermMemories(username: string, query?: LongTermMemoryQuery): Promise<LongTermMemory[]> {
        // 对接 mem0 检索 API
    }
    
    // ... 其他方法实现
}
```

然后在依赖注入容器中注册：

```typescript
standaloneService.register(
    agentMemorySystemId,
    new SyncDescriptor(Mem0MemorySystem, [], true)
);
```

## 配置项

可以通过配置系统调整记忆行为：

```typescript
{
    "chatSettings": {
        // 上下文压缩配置
        "compactEnabled": true,
        "compactThreshold": 120000,
        "compactStrategy": "summarize"
    }
}
```

## 注意事项

1. **Token 估算**: 记忆摘要使用简单的 Token 估算（中文 1:1，英文 4:1），可能不完全准确
2. **向量维度**: 向量相似度计算要求两个向量维度一致
3. **文件权限**: 确保应用对 `{rootDir}/users/` 目录有读写权限
4. **并发安全**: 当前实现使用文件锁保证并发安全
