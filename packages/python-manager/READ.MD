# 基于 uv 的 python 版本管理工具

## 技术实现
- 基于 uv 实现 python 版本管理
- 提供命令行工具
- 支持 windows, mac, linux 等系统
- 使用 typescript 实现

## 功能
- 根据系统版本和架构在rootDir 目录下 创建 .uv 文件夹 并且下载uv 到目录下解压
- 列出所有的 python 版本
- 获取所有的已经安装的python版本
- 安装指定版本的python 到 .uv 目录下的 python/${version} 目录下
- 获取指定版本的python所在的目录
- 删除所有已经安装的python版本
- 删除指定版本的python
- 默认安装最新的 lts 版本
- 使用指定版本执行指定 py 文件
