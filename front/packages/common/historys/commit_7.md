# 0.0.7 新增工具调用结果持久化配置


## 新增 [接口项目](packages/common)
1. 新增 `ToolCallConfig` 接口, 用于配置工具调用结果持久化,持久化字符数等
2. 新增 `enablePersistResults` 字段 类型 `boolean`, 是否启用工具结果持久化
3. 新增 `persistResultSizeChars` 字段 类型 `number`, 工具结果持久化字符数,如果工具调用结果超过该字符数,则会持久化到本地文件
4. 需要有个默认的值，当初始配置文件中不存在的时候需要有默认值,默认值为 `200` 字符
## 新增 [前端](packages/web-ui)
1. 在设置中新增 `工具调用结果持久化` 配置项

## 新增 [实现](packages/prompt)

1. `AgentBuildMessageContext` 实现中，在 call 接口中对结果进行文本化后，进行持久化判断,如果结果超过持久化字符数,则会持久化到本地文件
2. 持久化路径则为 `AgentBuildMessageContext.workspaceDir / toolResult / <timestamp>.txt` , 其中 `<timestamp>`  为当前时间戳


