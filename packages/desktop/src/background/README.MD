# 前端和后端 electron 通信的方式


## 通信方式
- 前端通过 `getCurrentWindow` 获取当前窗口对象
- 前端通过 `window.request` 调用后端函数
- 后端的`controller` 注册的函数，前端可以通过 `window.request` 调用
