# 实现 Power Claw Bot cli 命令行工具

## 功能
- 支持从命令行启动 Power Claw Bot
- 支持从命令行配置 Power Claw Bot 的运行参数
- 如果没有配置则模仿claude code 的形式 提供命令行交互来引导用户进行详细配置
- 最后和用户使用命令行进行交互

## 配置文件
- dev 启动测试默认rootDir 为 test_data 目录
- 默认用户配置文件为 rootDir/config.json
- 如果存在 config.json 文件则加载该文件，使用 PowerClawConfig.loadConfig 方法加载配置
- 当完成引导配置后，使用 PowerClawConfig.saveConfig 方法保存配置

## 命令行交互
1. 引导用户配置
- - 引导用户选择使用的模型，具体可选内容从 [配置](F:\workspace\nodejs\power-claw-bot\packages\common\src\config\StaticModelInfo.ts) 中获取
- - 引导用户输入 OpenAI API Key 配置到 config.useModelContext.useModels.apiKeys 中组,多次询问来添加多个 API Key，至少提供一个API密钥，提供至少一个后，提供退出选项。
2. 完成配置后进入ConsoleMessageChannel.startChannel() 消息循环，和用户进行交互，对话
