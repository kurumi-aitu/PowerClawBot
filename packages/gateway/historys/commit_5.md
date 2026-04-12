# 0.0.5

# 项目
- [前端](packages/web-ui/src/views/agents/index.vue)
- [后端](packages/gateway/src/routes/agents.ts)
- [接口](packages/common/src/interfaces/IAgentManager.ts)
- [实现](packages/ai/src/impls/tools/agentManager.ts)

## 主要目标
- 给 `智能体` 添加一个组的概念
- 允许把几个`智能体` 放到一个组里,这样前端的智能体管理界面，如果有组，就显示组的名称，如果没有组，就显示智能体的名称，组可以展开继续查看内部智能体

# 修改
- `前端` 主要实现 : 允许把几个`智能体` 放到一个组里,这样前端的智能体管理界面，如果有组，就显示组的名称，如果没有组，就显示智能体的名称，组可以展开继续查看内部智能体
- `接口` 主要提供 ：提供针对智能体组的接口
1. 允许给指定的组添加成员
2. 获取所有组的列表
3. 允许删除指定的组
4. 允许修改指定的组的名称
5. 允许删除组的成员（删除成员并不会把智能体本身删除，只是从组中移除）
6. 允许获取指定的组的所有成员
7. 添加一个数据结构 `AgentGroup` 
``` typescript
interface AgentGroup {
    name: string;
    members: string[];
}
```
- `实现` 主要实现接口的功能
1. 组的相关信息需要保存到 agentsDir / agent.json 文件中，在这个文件添加一个 `groups : AgentGroup[]` 字段,和组相关的数据都存放到这里，不要污染agent自身的数据结构

- `后端` 提供满足上述要求的接口，来满足前端的调用