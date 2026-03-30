
import { ITools, IToolsLibrary, IParamInfo, IWorkflowPromptContext } from "@xyxandwxx/common";

/**
 * 代理和技能管理工具
 */
class AgentAndSkillsTool implements ITools {
    public name: string;
    public describe: string;
    public params: IParamInfo[];
    public toolLibrary: IToolsLibrary;
    private handler: (context: IWorkflowPromptContext, args: Map<string, any>) => Promise<any>;

    constructor(
        name: string,
        describe: string,
        params: IParamInfo[],
        toolLibrary: IToolsLibrary,
        handler: (context: IWorkflowPromptContext, args: Map<string, any>) => Promise<any>
    ) {
        this.name = name;
        this.describe = describe;
        this.params = params;
        this.toolLibrary = toolLibrary;
        this.handler = handler;
    }

    async execute(context: IWorkflowPromptContext, args: Map<string, any>): Promise<any> {
        return this.handler(context, args);
    }
}

export class AgentAndSkillsManagerLibrary implements IToolsLibrary {
    /**
     * 工具库名称
     */
    public name: string = "agentAndSkillsManagerLibrary";
    /**
     * 工具库描述
     */
    public describe: string = "提供代理(Agent)和技能(Skill)的加载和卸载管理";
    /**
     * 工具库工具列表
     */
    public tools: ITools[];

    constructor() {
        this.tools = this.initializeTools();
    }

    /**
     * 初始化工具列表
     */
    private initializeTools(): ITools[] {
        return [
            // 1. 加载技能工具
            new AgentAndSkillsTool(
                "loadSkill",
                "根据技能名称加载技能到当前上下文，使技能可用",
                [
                    { name: "skillName", type: "string", description: "要加载的技能名称", required: true }
                ],
                this,
                async (context: IWorkflowPromptContext, args: Map<string, any>) => {
                    const skillName = args.get("skillName");

                    try {
                        // 从技能管理器获取技能
                        const skillManager = (context as any).skillManager;
                        if (!skillManager) {
                            return { success: false, message: "技能管理器未初始化" };
                        }

                        const skill = await skillManager.getSkill(skillName);
                        if (!skill) {
                            return { success: false, message: `技能不存在: ${skillName}` };
                        }

                        // 加载技能到上下文
                        context.pushSkill(skill);
                        return { success: true, message: `技能加载成功: ${skillName}`, skill: { name: skill.name, description: skill.description } };
                    } catch (error: any) {
                        return { success: false, message: `技能加载失败: ${error.message}` };
                    }
                }
            ),

            // 2. 加载代理工具
            new AgentAndSkillsTool(
                "loadAgent",
                "根据代理名称加载代理到当前上下文，使代理及其工具可用",
                [
                    { name: "agentName", type: "string", description: "要加载的代理名称", required: true }
                ],
                this,
                async (context: IWorkflowPromptContext, args: Map<string, any>) => {
                    const agentName = args.get("agentName");

                    try {
                        // 检查代理是否已经加载
                        const currentAgent = context.peekAgent();
                        if (currentAgent) {
                            return { success: false, message: `已有代理加载中: ${currentAgent.name}，请先卸载当前代理` };
                        }

                        // 从代理管理器获取代理
                        const agentManager = (context as any).agentManager;
                        if (!agentManager) {
                            return { success: false, message: "代理管理器未初始化" };
                        }

                        const agent = await agentManager.getAgent(agentName);
                        if (!agent) {
                            return { success: false, message: `代理不存在: ${agentName}` };
                        }

                        // 加载代理到上下文
                        context.pushAgent(agent);
                        return {
                            success: true,
                            message: `代理加载成功: ${agentName}`,
                            agent: {
                                name: agent.name,
                                description: agent.description,
                                toolsCount: agent.tools?.length || 0
                            }
                        };
                    } catch (error: any) {
                        return { success: false, message: `代理加载失败: ${error.message}` };
                    }
                }
            ),
            
        ];
    }

    /**
     * 调用工具
     * @param context 工作流上下文
     * @param toolName 工具名称
     * @param args 工具参数
     */
    public async call(context: IWorkflowPromptContext, toolName: string, args: Map<string, any>): Promise<any> {
        const tool = this.tools.find(t => t.name === toolName);
        if (!tool) {
            throw new Error(`工具未找到: ${toolName}`);
        }
        return tool.execute(context, args);
    }

}

