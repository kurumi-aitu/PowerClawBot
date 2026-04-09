# commit_2 0.0.2

# [前端](packages/web-ui) 修改
1. 修改[日志](packages/web-ui/src/views/logs/index.vue) 中的连接方式从 sse 到 StreamableHttp
2. [知识库](packages/web-ui/src/views/knowledge/index.vue) 关于导入部分的修改
- 需要允许一个知识库同时导入多个文件
3. [工具页面](packages/web-ui/src/views/tools/index.vue) 需要实现工具测试页面的功能
- 当工具的参数是 IParamInfo[] 时，允许打开测试工具弹窗，根据参数信息，生成一个测试界面，提供对应的输入框或者其他方式交互的控件，主要根据参数字段类型来生成
- 需要创建一个测试工具的弹窗
4. [智能体路由页面的知识库配置标签](packages/web-ui/src/views/agent/index.vue) 
- 需要给下面可选的知识库同时显示知识库的标签
- 如果知识库数量多的情况下需要提供翻页功能
- 需要提供搜索框，根据知识库的标签和描述还有名称进行模糊匹配

# [后端](packages/gateway) 修改
1. 修改[日志](packages/gateway/src/routes/logs.ts) 中的连接方式从 sse 到 StreamableHttp
2. [知识库](packages/gateway/src/routes/knowledge.ts) 关于导入部分的修改
- 需要允许一个知识库同时导入多个文件
