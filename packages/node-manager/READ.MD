# 基于 nvm 的 node 版本管理工具

## 技术实现
- 基于 nvm 实现 node 版本管理
- 提供命令行工具
- 支持 windows, mac, linux 等系统
- 使用 typescript 实现
- 
## 功能
- 根据系统版本和架构在rootDir 目录下 创建 .nvm 文件夹 并且下载nvm 到目录下解压
- 列出所有的 node 版本
- 获取所有的已经安装的node版本
- 安装指定版本的node 到 .nvm 目录下的 node/${version} 目录下
- 获取指定版本的node所在的目录
- 删除所有已经安装的node版本
- 删除指定版本的node
- 默认安装最新的 lts 版本
- 使用指定版本执行指定 js 文件