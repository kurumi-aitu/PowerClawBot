# 文本嵌入测试指南

本目录包含 3 个文本嵌入实现的测试文件。

## 测试文件

### 1. test_HuggingFaceEmbed.ts ✅
测试本地 HuggingFace 模型嵌入功能。

**特点:**
- 完全本地运行，无需 API
- 首次运行会自动下载模型
- 支持量化模型以节省内存

**运行:**
```bash
npx tsx packages/embed/test/test_HuggingFaceEmbed.ts
```

**注意:** 需要网络连接下载模型（首次），约 23MB

---

### 2. test_OpenAIEmbed.ts ✅
测试 OpenAI API 嵌入功能。

**特点:**
- 高质量嵌入
- 支持多语言（包括中文）
- 需要 API Key 和网络连接

**运行:**
```bash
# 设置 API Key
export OPENAI_API_KEY=sk-...

# 运行测试
npx tsx packages/embed/test/test_OpenAIEmbed.ts
```

**模型选择:**
- `text-embedding-3-small`: 高性价比，1536 维
- `text-embedding-3-large`: 最高质量，3072 维

---

### 3. test_ModelscopeEmbed.ts ⚠️
Modelscope 配置验证（当前受限）。

**当前状态:**
- ⚠️ 大多数 Modelscope 模型未提供 ONNX 格式
- ⚠️ 无法直接使用原生 Modelscope 模型
- ✅ 配置验证功能正常

**运行:**
```bash
npx tsx packages/embed/test/test_ModelscopeEmbed.ts
```

**替代方案:** 查看 `MODELSCOPE_NOTES.md`

---

## Sharp 依赖问题已解决

如果遇到 `sharp` native 依赖错误，已通过 mock 方式解决。修改文件：
```
node_modules/.pnpm/sharp@0.32.6/node_modules/sharp/lib/sharp.js
```

此修改仅在 node_modules 中，不会持久化。如需长期解决，建议：
1. 升级 @xenova/transformers 到支持无图像功能的版本
2. 或创建 postinstall 脚本自动 patch

---

## 推荐使用顺序

### 对于英文文本:
```typescript
import { HuggingFaceEmbed } from "@xyxandwxx/embed";

const embed = new HuggingFaceEmbed({
    model: "Xenova/all-MiniLM-L6-v2",
    quantized: true,
});
```

### 对于中文/多语言文本:
```typescript
// 方案1: 本地模型（免费）
import { HuggingFaceEmbed } from "@xyxandwxx/embed";

const embed = new HuggingFaceEmbed({
    model: "Xenova/multilingual-e5-small", // 支持中文
    quantized: true,
});

// 方案2: OpenAI API（高质量）
import { OpenAIEmbed } from "@xyxandwxx/embed";

const embed = new OpenAIEmbed({
    model: "text-embedding-3-small",
});
```

---

## 测试输出示例

每个测试都会显示：
- 嵌入向量维度
- 前几个值（供检查）
- 相似度计算结果
- 向量归一化验证

---

## 故障排除

### 问题: sharp 依赖错误
**解决:** 已通过 mock 修复，见上文

### 问题: 网络连接失败
**原因:** HuggingFace 模型下载被墙
**解决:**
- 配置代理
- 或使用已下载的模型
- 或使用 OpenAI API

### 问题: Modelscope 模型无法加载
**原因:** 模型未提供 ONNX 格式
**解决:** 查看 `MODELSCOPE_NOTES.md`

---

## 相关文档

- `MODELSCOPE_NOTES.md` - Modelscope 使用限制详解
- `mock-sharp.js` - Sharp 依赖 mock 实现
- `../src/impls/` - 各实现类源码
