
import { standaloneService } from "@xyxandwxx/autofac";
import { ITools, IToolsLibrary, IParamInfo, IWorkflowPromptContext, IAgentBuildMessageContext, IMessageEngineContext, messageEngineContextId } from "@xyxandwxx/common";


/**
 * 代理和技能管理工具
 */
class AgentAndSkillsTool implements ITools {
    public name: string;
    public describe: string;
    public params: IParamInfo[];
    public toolLibrary: IToolsLibrary;
    private handler: (context: IAgentBuildMessageContext, args: Map<string, any>) => Promise<any>;

    constructor(
        name: string,
        describe: string,
        params: IParamInfo[],
        toolLibrary: IToolsLibrary,
        handler: (context: IAgentBuildMessageContext, args: Map<string, any>) => Promise<any>
    ) {
        this.name = name;
        this.describe = describe;
        this.params = params;
        this.toolLibrary = toolLibrary;
        this.handler = handler;
    }

    async execute(context: IAgentBuildMessageContext, args: Map<string, any>): Promise<any> {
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
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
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
                        context.skill = skill;
                        return { success: true, message: `技能加载成功: ${skillName}`, skill: { name: skill.name, description: skill.description } };
                    } catch (error: any) {
                        return { success: false, message: `技能加载失败: ${error.message}` };
                    }
                }
            ),

            // 2. 运行代理工具
            new AgentAndSkillsTool(
                "runAgent",
                "根据智能体名称运行智能体代理，使代理及其工具可用，让智能体执行指定任务",
                [
                    { name: "agentName", type: "string", description: "要运行的智能体名称", required: true },
                    { name: "message", type: "string", description: "要发送给智能体的消息", required: true }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const agentName = args.get("agentName");
                    
                    const agentContext = await context.workflowPromptContext?.loadAgentContext(agentName);
                    if (!agentContext) {
                        return { success: false, message: `代理不存在: ${agentName}` };
                    }
                    return (await standaloneService.get<IMessageEngineContext>(messageEngineContextId).runAgent(agentContext, args.get("message") as string)).content;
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
    public async call(context: IAgentBuildMessageContext, toolName: string, args: Map<string, any>): Promise<any> {
        const tool = this.tools.find(t => t.name === toolName);
        if (!tool) {
            throw new Error(`工具未找到: ${toolName}`);
        }
        return tool.execute(context, args);
    }

}

