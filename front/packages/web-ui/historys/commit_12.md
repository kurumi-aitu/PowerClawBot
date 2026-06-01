# commit 0.0.12 优化


# [前端](packages/web-ui)

1. 针对 [聊天消息管理](packages/web-ui/src/stores/chat.ts)
- `messages` 需要是字典的类型, key 是 agentName, value 是消息数组,因为 `'onWeb/assistantMessage'` 事件可能在流式没结束的情况下，参杂不同的agentName 发来的消息，不能直接使用当前 `messages` 数组的最后一条消息拼接
- 需要考虑性能问题
2. 针对 [聊天界面](packages/web-ui/src/views/chat/index.vue)
- 由于 `chat.ts` 上面的修改，所以这个界面也需要跟进修改。
- 切换不同`agent`的时候需要动态更新到对应`agent`的消息列表展示.
1. [后端知识库导入](packages/gateway/src/routes/knowledge.ts)
- 导入接口调用报错,文件导入的方式需要修改和优化,并且目前后端没有日志记录错误信息，需要后端添加一个全局记录请求错误的中间件，并且记录到日志中
``` txt
Import failed: AxiosError: Request failed with status code 500
    at settle (settle.js:20:7)
    at XMLHttpRequest.onloadend (xhr.js:62:9)
    at Axios$1.request (Axios.js:46:41)
    at async Proxy.importFromFile (knowledge.ts:185:30)
    at async handleImportSubmit (index.vue:206:13)
```

