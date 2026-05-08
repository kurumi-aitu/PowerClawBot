# Commit 2: 修改长期记忆的接口


## 针对`IAgentMemorySystem`接口的修改

``` typescript
/**
 * 智能体记忆系统接口
 * 提供单会话上下文压缩和跨会话长期记忆管理
 *
 * 实现说明：
 * - 默认实现 MemorySystem 通过文件系统存储长期记忆，支持纯文本匹配检索
 * - 可通过注入 ITextEmbedding 实现向量相似度检索增强
 * - 第三方组件（如 mem0）可通过实现此接口来替换默认实现
 */
export interface IAgentMemorySystem {

    // ---------------  这里接口主要考虑提供后续前端展示使用 -------------------
    /**
     * 获取用户的所有的长期记忆，条目，查询的时候可以不读取 content 字段，减少数据量
     */
    getUserMemorys(username: string) : Promise<Array<LongTermMemory>>;

    /**
     * 获取长期记忆详情, 就是content 字段
     */
    getMemoryDetail(memoryId: string) : Promise<string>;

    // ---------------  这里接口主要考虑提供后续前端展示使用 -------------------
    
    /**
     * 根据用户当前的输入消息，回忆相关的内容，提取相关记忆并且返回
     * 提取的会议片段数量，可以配置到 ChatSettings 配置中和从中读取
     * 
     * 这函数其中还需要涉及记忆整理，如果触发了对话压缩条件，则进行记忆整理，该进入短期记忆的就进行短期记忆，改进入长期记忆的就进入长期记忆
     */
    rememory(username: string, agent: IAgent, userMessage: string) : Promise<string>;
}

```
