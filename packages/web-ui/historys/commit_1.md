# 0.0.1 修改

1. 主项目名称 : PowerClawBot
2. 项目角色图标 : 小橘猫
3. 项目主界面布局修改
- - [示例效果图](packages\web-ui\images\主界面顶部布局示例.jpg)
- - 切换白色和黑色需要有个开关灯的效果
- - 最左侧把菜单栏做成折叠侧边栏
- - 默认菜单栏展开

4. 聊天界面的修改
- - [输入框示例效果图](packages\web-ui\images\聊天界面的示例布局和效果.jpg)
- - 添加切换智能体的下拉框在聊天界面顶部
- - 默认选择 main 智能体

5. AI模型配置界面
- - 当选中某个模型的时候，需要根据 PowerClawConfig.useModelContext 中对应的模型配置信息，展示当前模型已经配置的，apikey,和 温度
- 
``` typescript
/**
 * 使用的模型
 */
export interface UseModelContext {
    /**
     * 模型ID
     */
    id: string;
    /**
     * API密钥 以及备选密钥
     */
    apiKeys: string[];
    /**
     * 模型温度
     */
    temperature: number;
}

```
- - 展示的 apikey 必须是加密的 * 只需要展示这个已经配置过了
- - 但是允许用户添加新的 apikey

6. 智能体配置界面
- - [示例效果图](packages\web-ui\images\智能体管理界面.jpg)
