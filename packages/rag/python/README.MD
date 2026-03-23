# python 实现

## 功能
1. 从本地路径、魔搭社区、Hangface、OpenAI 来搭建一个文本向量映射
2. 提供一个 stdio 的接口来提供输入文本返回向量
3. 基于jsonrpc的接口协议

## 配置
1. 接受启动参数来接受需要启动的使用方式如：
   - `--embedding-mode local`
   - `--embedding-mode openai`
   - `--embedding-mode hangface`
2. 接受启动参数来接受需要启动的模型名称如：
   - `--model-name all-MiniLM-L6-v2`
   - `--model-name all-MiniLM-L6-v2-256`
   - `--model-name all-MiniLM-L6-v2-128`
3. 根据参数启动具体的向量映射模型
