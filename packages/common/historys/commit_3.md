# Commit 0.0.3


##  [IAgent 接口](packages/common/src/interfaces/IAgent.ts)  新增
1. 新增 `knowledgeIds?` 字段 类型 `string[]` 标识当前代理允许访问的知识库的列表

##  [IAgentManager 接口](packages/common/src/interfaces/IAgentManager.ts) 和 [实现](packages/ai/src/impls/tools/AgentManager.ts)  更新
1. 加载和保存agent配置文件的时候需要考虑 `knowledgeIds?` 字段

## 前端(packages/web-ui) 更新
1. 在智能体配置组件的tags 标签页中添加一个标签页 `知识库` 配置, 形式和 `技能` 配置相同



