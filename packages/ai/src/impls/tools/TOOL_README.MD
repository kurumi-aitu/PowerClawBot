# tool 和 toolsManager 的实现

## 要求
- 沙箱执行
- 支持异步函数的执行
- 沙箱使用 safeify
- 需要支持 js 和 ts 类型的工具文件

## tool 类执行的实现
- 使用 safeify 库，创建沙箱环境运行脚本文件获取输出
- 最好是能支持异步函数的执行

## toolManager 类的加载实现
- 扫描目录 ： config.rootDir/tools
- 加载所有工具文件，创建 tool 实例，添加到 tools 数组中
- 提供 getTool 方法，根据工具名称返回 tool 实例
- 目录结构如下
  
|- config.rootDir/tools
    |- toolsLibiary (工具库目录)
        |- tools.json
        |- toolName1.js (工具文件)
        |- toolName2.js (工具文件)
        |- toolName3.js (工具文件)
        |- toolName4.ts (工具文件)
        |- toolName5.ts (工具文件)

## tools.json 文件的实现
``` json
{
    "name": "<工具库名称>",
    "describe": "<工具库描述>",
    "tools": [
        {
            "name": "toolName1",
            "describe": "工具1的描述",
            "params": [
                {
                    "name": "param1",
                    "type": "string",
                    "description": "参数1的描述",
                    "required": true,
                    "enum": ["value1", "value2", "value3"],
                    "default": "value1"
                },
                {
                    "name": "param2",
                    "type": "number",
                    "description": "参数2的描述",
                    "default": 100
                }
            ],
            "type": "js",
            "path": "toolsLibiary/toolName1.js"
        },
        {
            "name": "toolName2",
            "describe": "工具2的描述",
            "type": "js",
            "path": "toolsLibiary/toolName2.js"
        },
        {
            "name": "toolName3",
            "describe": "工具3的描述",
            "type": "js",
            "path": "toolsLibiary/toolName3.js"
        },
        {
            "name": "toolName4",
            "describe": "工具4的描述",  
            "type": "ts",
            "path": "toolsLibiary/toolName4.ts"
        },
        {
            "name": "toolName5",
            "describe": "工具5的描述",  
            "type": "ts",
            "path": "toolsLibiary/toolName5.ts"
        }
    ]
}
```

/execute createFile {"filePath":"F:\\workspace\\nodejs\\power-claw-bot\\packages\\cli\\test_data\\test.txt"}


