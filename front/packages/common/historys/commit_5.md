# 0.0.5 新增执行过程数据收集

## 新增 [接口项目](packages/common)
1. [IAgentBuildMessageContext](packages/common/src/interfaces/IWorkflowPromptContext.ts) 新增 `toolUsage` 字段 类型 `CallUsage`, `skillUsage` 字段 类型 `CallUsage`, 用于记录工具调用和技能调用的统计情况
2. 新增 `appendErrorMessage` 和 `appendOptionMessage` 函数, 需要收集错误信息和选项信息,错误信息包含所有执行错误信息，选项信息包含额外的操作信息，包含 `自动压缩` 操作

## 新增 [实现项目](packages/prompt)
1. 针对接口新增的内容进行实现，同时需要注意保存和加载的时候需要考虑 `toolUsage` 和 `skillUsage` 字段的

## 新增 [前端项目](packages/web-ui)
1. 在[全局使用概览](packages/web-ui/src/vies/Dashboard/index.vue) 中新增 `工具调用统计` 和 `技能调用统计` 2个内容。

