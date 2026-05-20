# 0.0.1 修改

## 新增接口
- [IAgent](packages/common/src/interfaces/IAgent.ts)  新增 isEnabled 字段
- [ISkill](packages/common/src/interfaces/ISkill.ts)  新增 isEnabled 字段
- [ITools](packages/common/src/interfaces/ITools.ts)  新增 isEnabled 字段
- [IAgentManager](packages/common/src/interfaces/IAgentManager.ts)  新增 getEnabledAgents 方法
- [ISkillManager](packages/common/src/interfaces/ISkillManager.ts)  新增 getEnabledSkills 方法
- [IToolsManager](packages/common/src/interfaces/IToolsManager.ts)  新增 getEnabledTools 方法


## 修改实现 
- [Agent](packages/ai/src/impls/tools/Agent.ts)  新增 isEnabled 字段
- [Skill](packages/ai/src/impls/tools/Skill.ts)  新增 isEnabled 字段
- [Tool](packages/ai/src/impls/tools/Tool.ts)    新增 isEnabled 字段
- [AgentManager](packages/ai/src/impls/tools/AgentManager.ts)  新增 getEnabledAgents 方法
- [SkillManager](packages/ai/src/impls/tools/SkillManager.ts)  新增 getEnabledSkills 方法
- [ToolManager](packages/ai/src/impls/tools/ToolManager.ts)  新增 getEnabledTools 方法

## 具体实现注意
1. AgentManager 需要从 agents/agents.json 中读取以下json 格式内容,根据disabledAgents 字段在加载所有智能体后，给被禁用的智能体设置 isEnabled 为 false
``` json
{
    "disabledAgents": [
        "女仆"
    ]
}
```
2. SkillManager 需要从 skills/skills.json 中读取以下json 格式内容,根据disabledSkills 字段在加载所有技能后，给被禁用的技能设置 isEnabled 为 false
``` json
{
    "disabledSkills": [
        "技能1"
    ]
}
```
3. ToolManager 需要从 tools/tools.json 中读取以下json 格式内容,根据disabledTools 字段在加载所有工具后，给被禁用的工具设置 isEnabled 为 false
``` json
{
    "disabledTools": [
        "工具1"
    ]
}
```
4. [model](packages/ai/src/impls/ais/Model.ts) 使用以上方法获取启用的智能体，技能，工具的时候需要根据 isEnabled 字段进行筛选

5. 如果不存在 agents/agents.json 文件，需要创建一个空文件
6. 如果不存在 skills/skills.json 文件，需要创建一个空文件
7. 如果不存在 tools/tools.json 文件，需要创建一个空文件
8. 给 IAgentManager, ISkillManager, IToolsManager 新增 disabledAgents, disabledSkills, disabledTools 函数, 参数是 智能体名称，技能名称，工具名称对应的内容
9. 给 AgentManager, SkillManager, ToolManager 新增 disabledAgent, disabledSkill, disabledTool 方法实现, 禁用对应的智能体，技能，工具,然后更新对应的 json 文件，需要考虑线程安全问题
10. 给 AgentManager, SkillManager, ToolManager 新增 disabledAgents : string[], disabledSkills : string[], disabledTools : string[] 字段第一次加载的时候缓存进来，后续在内存中维护这个列表来管理禁用的智能体，技能，工具。disabledAgent, disabledSkill, disabledTool 方法被调用后，需要更新对应的 json 文件，
