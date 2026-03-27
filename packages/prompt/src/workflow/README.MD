# 实现工作流上下文管理器

## 功能
- 保存上下文
- 创建上下文

## 基础目录
- config.rootDir + 'workflow_contexts/<sessionId>'


## 保存
- 根据具体的内容需要针对 sessionId 创建目录
- 保存当前上下文到文件，挑出必要的字段进行保存不要把所有都保存进去,保存字段
- - systemPrompt
- - messages
- - workspaceDir

- 需要有整体的统计信息，把当前 sessionId 产生的如下内容单独保存到 <sessionId>/statistics.json 中
- - 执行耗时
- - 消耗 token 数量
- - 执行是否成功
- - ... 根据具体内容把需要也统计进来

## 创建
- 根据sessionId 从对应目录中查询上下文
- 如果不存在，创建一个新的上下文
- - 需要使用 standaloneService 来获取实例
- - workspaceDir 字段创建 config.rootDir + 'workspace' + '<sessionId>'

- 如果存在，加载上下文内容， 加载完成，需要把必要的字段重新赋值
- - messageChannel 字段
- - startTime 字段
- - endTime 字段
- - session 字段
- - useModels 字段 从 config 中获取配置
- 加载 systemPrompt, messages, workspaceDir 字段
