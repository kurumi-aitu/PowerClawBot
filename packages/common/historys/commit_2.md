# 0.0.2 修改

1. 修改 [智能体接口](packages/common/src/interfaces/IAgent.ts) 
- - 修改 subAgents 为 string[], tools 为 string[], skills 为 string[]
- - 添加 getSubAgents, getTools, getSkills 方法 ，用于获取子代理、工具、技能