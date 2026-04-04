# Commit 0.0.4 需求

# 新增
1. 把当前 [IContextAutoCompact](packages/common/src/interfaces/IContextAutoCompact.ts) 中的内容迁移到 [上下文压缩配置](@packages/common/src/config/ContextCompactStrategyConfig.ts) 中
2. 在 [全局配置](packages/common/src/config/PowerClawConfig.ts) 中新增 `contextCompactStrategyConfig?` 字段 类型 `ContextCompactStrategyConfig` 标识上下文压缩策略配置,并且需要保存和加载这个内容
3. 在 [自动压缩接口](packages/common/src/interfaces/IContextAutoCompact.ts) 中新增 `autoCompact` 方法, 用于自动压缩上下文
``` typescript
/**
 * 自动压缩上下文
 * @param context 智能体构建消息上下文
 * @returns 是否成功压缩上下文
 */
autoCompact(context : IAgentBuildMessageContext): Promise<boolean>;
```
4. 在[自动压缩上下文实现中](packages/autoCompact) 项目中新增 `IContextAutoCompact` 接口的实现
5. 在 [前端](packages/web-ui) 中的设置路由界面添加针对上下文压缩配置选项的配置
6. 在 [后端](packages/gateway) 中提供前端需要的针对上下文压缩策略配置的 加载和保存接口
7. 在 [执行端](packages/execute) 项目最终的 MessageEngineContext.ts 中`runAgent` 函数在执行`model` 预测之前需要根据当前agent使用的模型的总上下文长度，来判断是否需要压缩上下文，如果符合压缩条件，需要调用自动压缩上下文接口，压缩上下文后，再执行`model` 预测