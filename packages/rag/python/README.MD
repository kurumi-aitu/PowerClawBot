# python 实现

## 技术使用
1. python 3.11
2. openai
3. transformers

## 功能
1. 从本地路径、魔搭社区、Hangface、OpenAI 来搭建一个文本向量映射
2. 提供一个 stdio 的接口来提供输入文本返回向量
3. 基于jsonrpc的接口协议
4. 只进行文本到向量映射的功能
5. 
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

4. transformers 需要实现从 Hangface, Modescope 下载到本地模型来运行的支持.
