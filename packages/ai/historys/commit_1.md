# 0.0.1 新增

# [接口](packages/common/src/interfaces/IToolsManager.ts) (已新增接口)
``` typescript
 /** ************** 特殊工具，不注册到工具库 ************** */
    /**
     * 运行智能体工具
     */
    runAgent : ITools;

    /**
     * 加载技能
     */
    loadSkill : ITools;

    /**
     * 加载技能资源
     */
    loadSkillResource : ITools;

    /**
     * 加载技能脚本
     */
    loadSkillScript : ITools;

    /**
     * 加载智能体记忆缓存
     */
    loadAgentMemory : ITools;

    /**
     * 加载智能体知识库
     */
    loadAgentKnowledge : ITools;

    /** ************** 特殊工具，不注册到工具库 ************** */
```
1. 以上属性是已经新增的字段

# [实现](packages\ai\src\impls\innerTools\AgentAndSkillsManagerLibrary.ts)
1. 需要实现上述每个新增的特殊工具，在当前的文件中
2. 当前文件已经实现了技能加载，智能体加载等工具
3. 智能体记忆缓存文档存放位置应该是 agentContext.workspace / memory.md 文件
4. 智能体知识库需要根据当前智能体中的 knowledgeIds? : [] 字段从 `IKnowledgeManager` 接口中获取，`IKnowledgeManager` 需要使用构造函数传入
5. 技能的脚本和资源可以调用当前 agentContext 中使用的 `skill.loadResource`  和 `skill.loadScript` 方法加载


# [实现](packages/ai/src/tools/ToolsManager.ts)
1. AgentAndSkillsManagerLibrary 实现的特殊工具，需要单独赋值到当前的字段中，不能放入 `tools` 数组中