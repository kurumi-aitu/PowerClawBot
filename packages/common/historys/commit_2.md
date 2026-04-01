# 0.0.2 修改

## 项目说明
1. [接口项目](packages/common)
2. [实现项目](packages/ai)
3. [前端项目](packages/web-ui)
4. [后台项目](packages/gateway)

## 需要实现的新内容
### 智能体修改部分
1. 针对 [智能体接口](packages/common/src/interfaces/IAgent.ts)
- - 添加 allowAllAgents? 字段，用于指示，当前智能体是否允许调用其他所有的智能体，当从文件加载的时候如果不存在默认为false
- - 添加 allowAllTools? 字段，用于指示，当前智能体是否允许调用其他所有的工具，当从文件加载的时候如果不存在默认为 true
- - 添加 allowAllSkills? 字段，用于指示，当前智能体是否允许调用其他所有的技能，当从文件加载的时候如果不存在默认为 true
- - 同时需要修改 实现中的 getSubAgents, getTools, getSkills 方法 ，用于获取子代理、工具、技能
- - - 当 allowAllAgents 为 true 时，返回agentManager下的所有启用的子智能体
- - - 当 allowAllTools 为 true 时，返回toolsManager下的所有启用的工具
- - - 当 allowAllSkills 为 true 时，返回skillsManager下的所有启用的技能

2. 针对前端部分调整
- - 前端需要在【子智能体配置】标签添加一个开关来控制allowAllAgents这个字段的值
- - 当allowAllAgents为true时，不可以操作以下的子智能体的添加和删除，即 subAgents 字段, 只有false时，才可以继续操作
- - 前端需要在【工具配置】标签添加一个开关来控制allowAllTools这个字段的值
- - 当allowAllTools为true时，不可以操作以下的工具的添加和删除，即 tools 字段, 只有false时，才可以继续操作
- - 前端需要在【技能配置】标签添加一个开关来控制allowAllSkills这个字段的值
- - 当allowAllSkills为true时，不可以操作以下的技能的添加和删除，即 skills 字段, 只有false时，才可以继续操作

3. 针对 ai 项目中的 [智能体管理](packages/ai/src/tools/AgentManager.ts),[技能管理器](packages/ai/src/tools/SkillsManager.ts), [工具管理器](packages/ai/src/tools/ToolsManager.ts)中更新的函数,更新要求
- - 不能直接把传入的参数直接赋值到当前管理器的数组中。
- - 而是针对属性进行对当前数组内存中的对象进行赋值更新，因为传入的对象可能只是一个数据结构，而不是一个具体的实现类，没有可执行函数

