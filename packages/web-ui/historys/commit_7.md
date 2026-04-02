# Commit 0.0.7

# bug
1. 知识库使用文件导入的时候报错
``` log
Failed to load resource: the server responded with a status of 400 (Bad Request)
index.ts:31 API Error: Invalid parameters
(匿名) @ index.ts:31
index.vue:215 Import failed: AxiosError: Request failed with status code 400
    at settle (settle.js:20:7)
    at XMLHttpRequest.onloadend (xhr.js:62:9)
    at Axios$1.request (Axios.js:46:41)
    at async Proxy.importFromFile (knowledge.ts:185:30)
    at async handleImportSubmit (index.vue:206:13)
```

# 新增 [后台](packages/gateway)
1. 在 `packages/gateway/src/managers` 目录下新增 `userManager.ts` 文件实现如下效果
- 新增用户
- 删除用户
- 更新用户
- 查询用户
- 初始化创建的时候，如果存在 PowerClawConfig.rootDir / datas / user.json 则加载，否则创建空文件，使用这个文件来存储用户信息，更新后保存到文件
2. 新增用户相关接口
- 注册
- 登录
- 刷新登录凭证
- 退出登录
- 查询用户信息
- 更新用户信息
- 注销用户
3. 当gateway 的WebSocketMessageChannel 连接成功后需要获取用户信息，根据用户名来获取 对话上下文信息
- 连接成功后, 对目录 PowerClawConfig.rootDir / workflow_contexts / <userName><time(时间戳)> 目录进行获取当前 userName 开头的所有目录，然后进行排序，排序规则是按时间戳从大到小排序获取最新的目录
- 获取最新目录的名称作为当前的上下文的sessionId，然后缓存到内存中下次改用户id获取的话就是使用这个sessionId，从内存中获取上下文信息，
- 修改[上下文管理器](packages\common\src\interfaces\IWorkflowPromptContextManager.ts) 它的实现类
- - 把上下文信息同时缓存一在内存中不用每次都需要从磁盘中读取
- 如果连接的时候是直接附带了userName 和 sessionId 那么直接使用该sessionId 来获取上下文信息使用
- 包括 `全局使用概览` 这边需要的上下文使用信息也通过同样的方式进行获取。
- 默认需要添加一个 账号 admin 密码 123456 的超级管理员账户。

