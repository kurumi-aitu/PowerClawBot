# Coding Agent Gateway (后台服务)


## 功能描述
- 实现和 `gateway` 后台的对接


## 技术栈
- go 语言
- gin 框架

## 后台
- 根据用户的 `session` 工作目录，来映射工作目录里面 `build` 后的`dist` 目录静态文件，来启动一个前端预览服务

## 提供给 `coding-agent` 前端的接口
- 提供一个基于用户当前 `sessionId` 的 `LSP` 服务，允许前端使用 monaco-editor 连接该服务
- 提供一个获取当前 `session` 编辑的代码的启动的前端预览地址, 允许前端进行预览


## 和 `gateway` 的交互
- 通过前端传入的 `token` 来和 `gateway` 的指定接口进行通信
- 根据 `sessionId` 来获取当前项目的工作目录
- 根据 `sessionId` 来启动一个前端预览服务




