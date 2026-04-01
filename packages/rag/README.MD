# nodejs 实现 RAG 知识库体系

## 技术栈
- nodejs
- typescript
- LanceDB 向量数据库

## 功能
- 知识库体系
- 知识库检索（基于向量相似度）
- 知识库更新（智能差异检测）
- 知识库删除（级联删除切片）
- 知识库查询（元数据查询）
- 知识库排序

## 配置

在 `KnowledgeRagConfig` 中配置以下参数：
- `dbPath`: LanceDB 存储路径
- `topK`: 检索返回的最大结果数（默认 5）
- `confidenceThreshold`: 置信度阈值 0-1（默认 0.7）
- `chunkSize`: 文档切块大小（默认 1000 字符）
- `chunkOverlap`: 切块重叠大小（默认 200 字符）

## 注意
- 使用 `ITextEmbedding` 接口进行文本到向量的映射
- 文档内容通过 `documentUrl` 字段传递（当前为文本内容，可扩展为 URL）
- 智能更新通过 SHA256 哈希对比实现差异检测
