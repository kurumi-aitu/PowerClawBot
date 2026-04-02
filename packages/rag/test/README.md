# KnowledgeManager 测试

这个测试套件全面测试了 `KnowledgeManager` 类的所有功能。

## 测试覆盖范围

### 1. 配置验证测试
- ✅ 验证 topK 参数
- ✅ 验证 confidenceThreshold 参数
- ✅ 验证 chunkSize 参数
- ✅ 验证 chunkOverlap 参数

### 2. 添加知识库 (addKnowledge)
- ✅ 成功添加新知识库
- ✅ 自动生成 UUID
- ✅ 拒绝重复的 ID
- ✅ 验证必填字段（name, documentUrl）
- ✅ 嵌入服务可用性检查

### 3. 获取知识库 (getKnowledge)
- ✅ 成功获取存在的知识库
- ✅ 处理不存在的知识库
- ✅ 验证 ID 参数

### 4. 列出知识库 (listKnowledge)
- ✅ 返回所有知识库
- ✅ 按 updatedAt 降序排序
- ✅ 处理空列表情况

### 5. 删除知识库 (deleteKnowledge)
- ✅ 成功删除知识库
- ✅ 同时删除关联的切片
- ✅ 处理不存在的知识库
- ✅ 验证 ID 参数

### 6. 更新知识库 (updateKnowledge)
- ✅ 更新元数据（内容不变时）
- ✅ 更新内容（智能差异更新）
- ✅ 保持 createdAt 时间戳
- ✅ 更新 updatedAt 时间戳
- ✅ 验证必填字段

### 7. 查询知识库 (queryKnowledges)
- ✅ 返回相关的知识切片
- ✅ 计算置信度分数
- ✅ 过滤低置信度结果
- ✅ 限制返回数量（topK）
- ✅ 处理空查询
- ✅ 嵌入服务可用性检查

### 8. 并发操作
- ✅ 并发添加多个知识库
- ✅ 并发执行查询

### 9. 边界情况
- ✅ 处理超长文档
- ✅ 处理特殊字符
- ✅ 处理 Unicode 字符（中文、日文、韩文、阿拉伯文、Emoji）

## 运行测试

### 安装依赖
```bash
pnpm install
```

### 运行所有测试
```bash
pnpm test
```

### 运行测试（一次性）
```bash
pnpm test:run
```

### 运行测试并生成覆盖率报告
```bash
pnpm test:coverage
```

### 在监视模式下运行测试
```bash
pnpm test
```

## 测试架构

### Mock 服务
测试使用 `MockTextEmbedding` 类来模拟文本嵌入服务，避免实际调用外部 API：
- 生成固定长度的向量（1536 维）
- 使用数学函数生成可预测但独特的向量
- 支持单个和批量嵌入

### 临时数据库
每个测试使用独立的临时 LanceDB 数据库：
- 在 `beforeEach` 中创建
- 在 `afterEach` 中清理
- 确保测试之间相互隔离

### 测试辅助函数
- `createTestConfig`: 创建测试配置
- `createTestKnowledge`: 创建测试知识库数据

## 注意事项

1. **数据库清理**: 测试会自动清理临时数据库，但如果测试被强制中断，可能会留下一些临时文件夹（`.test-db-*`），可以手动删除。

2. **并发测试**: 并发测试可能会因为数据库锁定而偶尔失败，这是 LanceDB 的正常行为。

3. **时间戳测试**: 一些测试依赖时间戳的顺序，使用了 `setTimeout` 来确保时间戳不同。

4. **Mock 嵌入**: Mock 嵌入服务生成的向量不是真实的语义向量，因此查询结果的相关性可能不如实际的嵌入服务。

## 测试框架

使用 [Vitest](https://vitest.dev/) 作为测试框架：
- 快速执行
- 与 TypeScript 原生集成
- 支持监视模式
- 内置覆盖率报告
- 与 Jest 兼容的 API
