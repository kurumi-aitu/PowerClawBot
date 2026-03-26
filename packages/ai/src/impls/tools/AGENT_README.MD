# 实现 agent 类

## 目录结构
|- agentsDir (agentName)
    |- role.md
    |- agent.json

## 文件介绍
- role.md 代理角色描述
  - 代理角色描述文件，用于描述代理的角色和职责，赋值给 Agent 类的 prompt 属性。
- agent.json 代理配置文件
  - 代理配置文件，用于配置代理的系统提示、工具、技能等。
  - 配置文件的格式为 JSON，包含以下字段：
``` json
{
    "describe": "你是一个专业的助手，负责回答用户的问题。",
    "tools": [
        "toolName1",
        "toolName2"
    ],
    "skills": [
        "skillName1",
        "skillName2"
    ]
}
```



