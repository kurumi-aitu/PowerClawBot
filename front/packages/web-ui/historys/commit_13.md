# 0.0.13 修改和优化


## 项目
- [前端](oackages/web-ui)
- [后端](oackages/gateway)
- [接口](oackages/common)
- [知识库实现](packages/rag/src/KnowledgeManager.ts)
- [知识库页面](packages/web-ui/src/views/Knowledge)

## 前端
- 当在 `知识库页面` 时,用户点击查看知识库，如果知识库类型为文件的时候，需要提供当前知识库所有文件的下载地址，需要挨个提供并且展示，和提供下载按钮

## 后端
- [知识库接口](packages/gateway/src/routes/knowledge.ts) 需要在和获取知识库相关的接口中，处理知识库的文件连接，数据库存的应该是，本地路径，我们需要转换到允许前端下载的静态文件链接，这里需要同时考虑数据库存的是相对路径还是绝对路径，如果是相对路径则需要从 PowerClawConfig.knowledgeRagConfig.uploadDir 进行拼接相对路径.
- 上传 `知识库` 文件的时候，需要把文件存放到 `PowerClawConfig.knowledgeRagConfig.uploadDir` 目录下。然后数据库中保存相对路径即可
- 添加允许前端使用链接下载知识库文件的接口，下载链接根据上述生成的下载路径。
## 知识库实现
- 修改加载知识库文件的方式需要判断相对路径还是绝对路径，如果是相对路径则需要从 PowerClawConfig.knowledgeRagConfig.uploadDir 进行拼接相对路径，需要对整个类进行检查所有文件相关路径的部分都需要进行这个处理

