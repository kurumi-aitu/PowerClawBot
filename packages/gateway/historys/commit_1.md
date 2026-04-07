# 0.0.1 修改

## 修改项目
- [前端](packages/web-ui)
- [后端](packages/gateway)

## 修改内容
- `后端` 
1. `IWorkflowPromptContext` 和 `IAgentBuildMessageContext` 接口的字段我已经修改过了删除了原先的 `useModels` 字段
2. `IWorkflowPromptContextManager` 新增了 `usedModels` 字段，用于记录模型tokens使用情况, 所以需要修改 `WebSocketMessageChannel` 中的实现，关于全局使用统计部分的代码。

3. `前端` 中也需要修改全局使用统计部分的代码，[全局使用统计](packages/web-ui/src/views/Dashboard/index.vue)，需要根据 `usedModels` 字段来更新全局使用统计，显示每个模型的tokens使用情况。
