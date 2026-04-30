# 渐进式披露记忆系统

## 记忆文件根目录
- config.rootDir / users / <username> / memory

## 记忆类型
1. 用户偏好记忆 - preference (user preference memory)
3. 长期实事记忆 - fact (Long-term fact memory)

## 记忆存储

|- memory 
  |- preference
    |- user_preference.json
  |- fact
    |- index.json
    |- fact_1.md
    |- fact_2.md
    |- ...

# 实事索引 （整个索引文件不超过2000个字）
- 格式
``` json
{
  "facts": [
    {
      "name": "事实名称",
      "description": "事实简短说明，不超过50个字，不能有换行符",
      "vector": [0.1, 0.2, 0.3, ...],
      "fileName": "fact_1.md"
    },
    ...
  ]
}
```

## 用户偏好格式
``` json
{
  "preferences": {
    "like": [
      {
        "contents": ["苹果", "梨"],
        "reason": "喜欢甜的水果"
      }
    ],
    "dislike": [
      {
        "contents": ["香蕉", "橙子"],
        "reason": "不喜欢甜的水果"
      }
    ],
  }
}
```


## 记忆后台更新机制
1. 需要有个定时任务，在每天的固定时间（例如凌晨1点）执行一次。
2. 把隔天的 情景记忆根据分类归档到长期记忆中，如何和原有的记忆冲突和语义相近的需要合并。（使用LLM 配合工具实现）
3. `archiveMemory` 需要调用压缩，如果触发上下文压缩后，提取压缩的内容中的事实，添加到长期记忆中。（使用LLM 配合工具实现）
4. 每隔一天触发一次，提取`agent`自身的笔记中的长期实事内容，添加到长期记忆中。

## 记忆的读取机制
1. 根据用户输入的内容，根据向量相似度，获取相关的记忆。



