# Commit 0.0.6 改进和优化

## 修改 [上下文自动压缩](packages/autoCompact/src/ContextAutoCompact.ts)
1. 实现类中的 `compactAgent` 字段，用于被fock 出来的 tmpAgentContext 中的agent 示例使用,需要针对 prompt 字段进行设置system prompt 提示词，让它能更符合压缩上下文的需求
``` typescript
private compactAgent : IAgent = {

    }
``` 
2. 取消 `preserveSystem` 的判断.
3. 顺着这个逻辑，改进当前实现类

## 修改 [接口项目](packages/common)
1. 去除 `ContextCompactStrategyConfig` 配置中的 `preserveSystemMessage` 字段.

## 修改 [前端项目](packages/web-ui)
1. 去除 [设置组件](packages/web-ui/src/views/Settings/index.vue) 中的关于 `preserveSystemMessage` 的配置项

## 修改 [后端](packages/gateway)
1. 去除 `ContextCompactStrategyConfig` 配置中的 `preserveSystemMessage` 字段.



