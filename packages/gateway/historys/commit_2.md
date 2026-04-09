# commit_2 0.0.2

## 注意
1. `前端` 需要考虑多语言的翻译文件


## [前端](packages/web-ui) 修改
1. 修改[日志](packages/web-ui/src/views/logs/index.vue) 中的连接方式从 sse 到 StreamableHttp
2. [知识库](packages/web-ui/src/views/knowledge/index.vue) 关于导入部分的修改
- 需要允许一个知识库同时导入多个文件
3. [工具页面](packages/web-ui/src/views/tools/index.vue) 需要实现工具测试页面的功能
- 需要创建一个测试工具的弹窗
- 左侧展示工具的参数以json字符串的形式展示
- 右侧提供一个json编辑器，让用户可以输入参数值
- 中间提供`测试`的按钮
- 下面展示返回值内容，以 json 只读格式化的方式展示
4. [智能体路由页面的知识库配置标签](packages/web-ui/src/views/agent/index.vue) 
- 需要给下面可选的知识库同时显示知识库的标签
- 如果知识库数量多的情况下需要提供翻页功能
- 需要提供搜索框，根据知识库的标签和描述还有名称进行模糊匹配
5. 针对聊天界面的修改
- 现在需要多个agent能在同一个聊天界面展示，以群聊的方式展示
- 每条消息标注是哪个agent的消息，聊天气泡顶部的agent名称标识需要更加醒目一些
- 方式需要参考微信的界面简单的描述为, 左边为智能体的`icon`字段作为头像 `头像` 右边为智能体的消息 `markdown 消息正文`
- 用户的消息始终以右边展示，智能体消息始终以左边为基础展示
- [聊天](packages/web-ui/src/stores/chat.ts) 中的 `'onWeb/userMessage'` 这个消息的话，如果 from : 'user'，则这个就是用户发送的消息，否则，就是智能体 fromAgent 发送给 智能体 agent 的消息,前端展示的时候需要以,`fromAgent` 的消息，内容则展示为 '@<agent><换行><消息正文>' 表示这条消息是`fromAgent` 告诉`agent` 要做的事情
- 同样在读取历史消息的时候`UserMessage` 中也添加了 `from` 字段同上述.

## [后端](packages/gateway) 修改
1. 修改[日志](packages/gateway/src/routes/logs.ts) 中的连接方式从 sse 到 StreamableHttp
2. [知识库](packages/gateway/src/routes/knowledge.ts) 关于导入部分的修改
- 需要允许一个知识库同时导入多个文件
