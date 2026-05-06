import { ITools, IToolsLibrary, IToolsManager, IParamInfo, IAgentBuildMessageContext,
    ISkillManager, IAgentManager, IKnowledgeManager,
    IKnowledgeMate, IAgent, ISkill, UserMessage, ILogger, ToolCallContext,
    fakeAgentToAsk, WorkflowAction, 
    IAgentMemorySystem,
    ToolsLibraryType,
    pushToWorkflowStackMessage,
    } from "@xyxandwxx/common";
import fs from "node:fs/promises";
import path from "node:path";
import { regenerateQueries } from "../utils/index.js";
import { SimpleTool } from './datastructs/index.js';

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

    /**
     * 特殊工具：运行智能体
     */
    public runAgent: ITools;

    /**
     * 特殊工具：加载技能
     */
    public loadSkill: ITools;

    /**
     * 特殊工具：卸载技能
     */
    public unloadSkill: ITools;

    /**
     * 特殊工具：加载技能资源
     */
    public loadSkillResource: ITools;

    /**
     * 特殊工具：加载技能脚本
     */
    public loadSkillScript: ITools;


    /**
     * 特殊工具：加载智能体知识库
     */
    public loadAgentKnowledge: ITools;

    /**
     * 保存用户偏好记忆
     */
    public saveUserPreferenceMemory : ITools;

    /**
     * 保存到笔记
     */
    public saveNoteBook : ITools;

    /**
     * 读取笔记
     */
    public readNoteBook : ITools;

    /**
     * 读取当前智能体临时笔记索引内容
     */
    public readNodeBookIndexContent : ITools;
    /**
     * 读取用户长期记忆
     */
    public readFactMemory : ITools;
    /**
     * 保存用户长期记忆
     */
    public saveFactMemory : ITools;


    constructor(
        private skillManager: ISkillManager,
        private agentManager: IAgentManager,
        private knowledgeManager: IKnowledgeManager,
        private toolsManager: IToolsManager,
        private logger : ILogger,
        private agentMemorySystem : IAgentMemorySystem
    ) {
        const specialTools = this.initializeSpecialTools();
        this.runAgent = specialTools.runAgent;
        this.loadSkill = specialTools.loadSkill;
        this.loadSkillResource = specialTools.loadSkillResource;
        this.loadSkillScript = specialTools.loadSkillScript;
        this.loadAgentKnowledge = specialTools.loadAgentKnowledge;
        this.saveUserPreferenceMemory = specialTools.saveUserPreferenceMemory;
        this.saveNoteBook = specialTools.saveNoteBook;
        this.readNoteBook = specialTools.readNoteBook;
        this.readNodeBookIndexContent = specialTools.readNodeBookIndexContent;
        this.unloadSkill = specialTools.unloadSkill;
        this.readFactMemory = specialTools.readFactMemory;
        this.saveFactMemory = specialTools.saveFactMemory;
        this.tools = this.initializeTools();
    }
    toolsLibraryType: ToolsLibraryType = ToolsLibraryType.system;

    /**
     * 初始化特殊工具
     */
    private initializeSpecialTools() {
        return {
            // 运行代理工具
            runAgent: new SimpleTool(
                "runAgent",
                "根据智能体名称运行智能体代理，指定一个智能体代理来完成指定任务，返回智能体的回复",
                [
                    { name: "agentName", type: "string", description: "要运行的智能体名称", required: true },
                    { name: "message", type: "string", description: "需要智能体执行的任务描述，要包含任务的所有必要信息", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const agentName = args["agentName"];
                    const message = args["message"];

                    const agent = await this.agentManager.getAgent(agentName);
                    if (!agent) {
                        throw new Error(`智能体 ${agentName} 不存在`);
                    }
                    // await context.stacks.push(create);
                    pushToWorkflowStackMessage(context.stacks, WorkflowAction.runAgent, {
                        agent: agentName,
                        functionCallId: context.toolCallId,
                        fromAgent: context.context.agent!.name,
                        message,
                        fromStackIndex: context.context.currentRunStackIndex
                    })
                    return true;
                }
            ),



            // 加载技能工具
            loadSkill: new SimpleTool(
                "loadSkill",
                "根据技能名称加载技能到当前上下文，使技能可用",
                [
                    { name: "skillName", type: "string", description: "要加载的技能名称", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const skillName = args["skillName"];
                    // 从技能管理器获取技能
                    const skill = await this.skillManager.getSkill(skillName);
                    if (!skill) {
                        context.context.skillUsage?.addFail(skillName);
                        throw new Error(`技能不存在: ${skillName}`);
                    }
                    context.context.skillUsage?.addSuccess(skillName);
                    // 加载技能到上下文
                    context.context.skill = skill;
                    return { success: true, message: `技能加载成功: ${skillName}` };
                }
            ),
            unloadSkill : new SimpleTool(
                "unloadSkill",
                "卸载当前上下文中的技能，使技能不可用",
                [],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    if (!context.context.skill) {
                        return { success: true, message: "当前上下文中没有加载技能" };
                    }
                    context.context.skill = undefined;
                    return { success: true, message: "技能卸载成功" };
                }
            ),
            // 加载技能资源工具
            loadSkillResource: new SimpleTool(
                "loadSkillResource",
                "加载当前技能的资源文件内容",
                [
                    { name: "resourcePath", type: "string", description: "资源文件的相对路径", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const resourcePath = args["resourcePath"];
                    if (!context.context.skill) {
                        throw new Error("当前上下文中没有加载技能");
                    }

                    // 调用技能的 loadResource 方法
                    const content = await context.context.skill.loadResource(resourcePath);
                    return { success: true, content };
                }
            ),

            // 加载技能脚本工具
            loadSkillScript: new SimpleTool(
                "loadSkillScript",
                "加载当前技能的脚本文件内容",
                [
                    { name: "scriptPath", type: "string", description: "脚本文件的相对路径", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const scriptPath = args["scriptPath"];
                    if (!context.context.skill) {
                        throw new Error("当前上下文中没有加载技能");
                    }

                    // 调用技能的 loadScript 方法
                    const content = await context.context.skill.loadScript(scriptPath);
                    return { success: true, content };
                }
            ),
            // 保存用户偏好工具
            saveUserPreferenceMemory: new SimpleTool(
                "saveUserPreferenceMemory",
                `
保存用户偏好相关内容如:
{
    "islike": true,
    "contents": ["苹果", "梨"],
    "reason": "喜欢甜的水果"
}
                `,
                [
                    { name: "content", type: "array", description: "要记忆的内容", required: true },
                    { name: "islike", type: "boolean", description: "是否喜欢", required: true },
                    { name: "reason", type: "string", description: "记忆原因", required: true },
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    // 验证 content 参数
                    const content = args["content"];
                    if (!content || content.length === 0) {
                        throw new Error("记忆内容(content)不能为空");
                    }
                    // 验证 islike 参数
                    if (!args["islike"]) {
                        throw new Error("是否喜欢(islike)不能为空");
                    }
                    // 验证 reason 参数
                    if (!args["reason"]) {
                        throw new Error("记忆原因(reason)不能为空");
                    }

                    // 保存用户偏好问题
                    this.agentMemorySystem.saveUserPreference(
                        context.context.userSessionContext!.username!,
                        {
                            islike: args["islike"],
                            contents: content,
                            reason: args["reason"]
                        });

                    return {
                        success: true,
                        message: "用户偏好记忆保存成功",
                    };
                }
            ),
            // 保存到临时笔记工具
            saveNoteBook: new SimpleTool(
                "saveNoteBook",
                "保存符合当前智能体人设的需要记忆的内容到临时笔记",
                [
                    { name: "index", type: "number", description: "记忆索引", required: true },
                    { name: "title", type: "string", description: "记忆标题", required: true },
                    { name: "content", type: "string", description: "要记忆的内容", required: true },
                ],
                this,
                async (context : ToolCallContext, args: Record<string, any>) =>{
                    const index = args["index"];
                    const title = args["title"];
                    const content = args["content"];
                    if(!index || !title || !content) {
                        throw new Error("记忆索引、标题、内容不能为空");
                    }
                    await context.context.saveToMemory(index, title, content);
                    return {
                        success: true,
                        message: `记忆索引 ${index} 已保存`,
                    };
                }
            ),
            // 读取临时笔记内容
            readNoteBook: new SimpleTool(
                "readNoteBook",
                "读取临时笔记内容",
                [
                    { name: "indexes", type: "array", description: "要读取的笔记序号列表", required: true },
                ],
                this,
                async (context : ToolCallContext, args: Record<string, any>) =>{
                    let indexes = args["indexes"];
                    if(typeof indexes === "string") {
                        indexes = indexes.split(",");
                    }
                    if(!indexes || indexes.length === 0) {
                        throw new Error("要读取的笔记序号列表不能为空");
                    }   
                    const memoryIndex = await context.context.loadMemoryContent(indexes);
                    return {
                        success: true,
                        memoryIndex,
                    };
                }
            ),

            readNodeBookIndexContent: new SimpleTool(
                "readNodeBookIndexContent",
                "读取当前智能体临时笔记索引内容",
                [],
                this,
                async (context : ToolCallContext, args: Record<string, any>) =>{
                    const memoryIndex = await context.context.loadMemoryIndexContext();
                    return {
                        success: true,
                        memoryIndex,
                    };
                }
            ),

            // 读取用户长期记忆工具
            readFactMemory: new SimpleTool(
                "readFactMemory",
                "查询用户长期实事记忆",
                [
                    { name: "query", type: "string", description: "查询用户长期记忆的相关内容,查询的问题", required: true },
                ],
                this,
                async (context : ToolCallContext, args: Record<string, any>) =>{
                    const query = args["query"];
                    const memory = await this.agentMemorySystem.rememory(query, context.context);
                    return {
                        success: true,
                        memory,
                    };
                }
            ),
            // 保存用户长期事实记忆工具
            saveFactMemory: new SimpleTool(
                "saveFactMemory",
                "保存用户长期实事记忆",
                [
                    { name: "name", type: "string", description: "记忆名称", required: true },
                    { name: "describe", type: "string", description: "记忆描述", required: true },
                    { name: "fact", type: "string", description: "记忆内容", required: true },
                ],
                this,
                async (context : ToolCallContext, args: Record<string, any>) =>{
                    const name = args["name"];
                    const describe = args["describe"];
                    const fact = args["fact"];
                    if(!name || !describe || !fact) {
                        throw new Error("记忆名称、描述、内容不能为空");
                    }
                    await this.agentMemorySystem.saveFactMemory(name, describe, fact, context.context);
                    return {
                        success: true,
                        message: "用户长期记忆保存成功",
                    };
                }
            ),

            // 加载智能体知识库工具
            loadAgentKnowledge: new SimpleTool(
                "loadAgentKnowledge",
                "根据查询内容加载当前智能体可访问的知识库内容",
                [
                    { name: "query", type: "string", description: "需要查询的内容，这个参数必须简洁明了包含关键内容的意图和关键词", required: true },
                    { name: "knowledgeIds", type: "array", description: "要查询的知识库ID列表", required: false }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const query = args["query"];
                    if (!context.context.agent) {
                        throw new Error("当前上下文中没有智能体");
                    }

                    // 从智能体中获取 knowledgeIds
                    const knowledgeIds = args["knowledgeIds"] as string[] || context.context.agent.knowledgeIds;
                    if (!knowledgeIds || knowledgeIds.length === 0) {
                        throw new Error("当前智能体没有配置知识库访问权限");
                    }
                    this.logger.info(`查询 : ${query}, 查询知识库: ${knowledgeIds.join(', ')}`);
                    // 使用 knowledgeManager 查询知识库
                    let knowledgeSlices = await this.knowledgeManager.queryKnowledges(query, knowledgeIds);

                    // 如果第一次查询未找到结果，使用大模型重新生成查询语句
                    if (!knowledgeSlices || knowledgeSlices.length === 0) {
                        this.logger.info(`首次查询未找到结果`);

                        try {
                            // 使用工具函数重新生成查询语句
                            const newQueries = await regenerateQueries(query, context.context, this.logger);

                            // 使用新生成的查询语句重新查询知识库
                            for (const newQuery of newQueries) {
                                const newSlices = await this.knowledgeManager.queryKnowledges(newQuery, knowledgeIds);
                                if (newSlices && newSlices.length > 0) {
                                    knowledgeSlices = newSlices;
                                    this.logger.info(`使用新查询语句 "${newQuery}" 找到了${newSlices.length}个片段`);
                                    break;
                                }
                            }

                            // 如果所有新查询都没有结果，抛出错误
                            if (!knowledgeSlices || knowledgeSlices.length === 0) {
                                this.logger.warn('使用所有新查询语句仍未找到相关知识');
                                throw new Error("未找到相关知识");
                            }
                        } catch (error) {
                            this.logger.error(`重新生成查询语句失败: ${error}`);
                            throw new Error("未找到相关知识");
                        }
                    }

                    this.logger.info(`查询到${knowledgeSlices.length}个知识库片段`);

                    // 构建知识库内容供agent分析
                    const slicesForAnalysis = knowledgeSlices.map((slice, index) =>
                        `片段[${slice.id}]:\n${slice.content}`
                    ).join('\n\n---\n\n');


                    const knowledgeContent = await fakeAgentToAsk(
                        `
你是一个精准的知识筛选助手。你的任务是分析用户查询和知识库片段，找出与查询真正相关的片段。
规则：
1. 仔细分析用户查询的意图和关键词
2. 评估每个知识片段与查询的相关性
3. 只保留直接相关或间接有用（提供背景信息）的片段
4. 剔除完全无关的内容
5. 尽量保留原文，不要改写
`,
`
# 知识内容如下:
${slicesForAnalysis}

主要任务 : 帮我提取出与查询的主题 \`${query}\` 相关的知识内容，剔除无关的消息。
`,
                        context.context,
                        'knowledge_filter',
                        '从知识库中筛选与用户查询相关的片段'
                    );

                    return {
                        success: true,
                        knowledgeContent,
                    };
                }
            ),
   
        };
    }

    /**
     * 初始化工具列表
     */
    private initializeTools(): ITools[] {
        return [
            new SimpleTool(
                "askUserQuestion",
                "询问用户一些问题，等待用户根据问题提供反馈",
                [
                    { name: "question", type: "string", description: "要询问用户的问题", required: true },
                    { name: 'items', type: "array", description: "提供给用户选择的方案/选项列表，或者给用户提供信息列表", required: false }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const question = args["question"];
                    const items = args["items"];
                    pushToWorkflowStackMessage(context.stacks, WorkflowAction.runAskUser, {
                        askMessage: question,
                        items,
                        agent: context.context.agent!.name,
                        functionCallId: context.toolCallId,
                        fromStackIndex: context.context.currentRunStackIndex
                    })
                    return true;
                }
            ),
            // 创建技能工具
            new SimpleTool(
                "createSkill",
                "创建一个新的技能(Skill)，需要提供技能名称、描述和提示词等必要信息",
                [
                    { name: "name", type: "string", description: "技能名称，唯一标识符,只能包含中文（路径允许的中文）、字母、数字、下划线和横线", required: true },
                    { name: "describe", type: "string", description: "技能描述，说明技能的用途", required: true },
                    { name: "prompt", type: "string", description: "技能提示词，定义技能的行为和能力", required: true },
                    { name: "isEnabled", type: "boolean", description: "是否启用该技能，默认true", required: false }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const name = args["name"]?.trim();
                    const describe = args["describe"]?.trim();
                    const prompt = args["prompt"]?.trim();
                    const isEnabled = args["isEnabled"] ?? true;

                    // 内容检测：必填字段验证
                    if (!name) {
                        throw new Error("技能名称(name)不能为空");
                    }
                    if (!describe) {
                        throw new Error("技能描述(describe)不能为空");
                    }
                    if (!prompt) {
                        throw new Error("技能提示词(prompt)不能为空");
                    }

                    // 名称格式验证：只允许中文（路径允许的中文）、字母、数字、下划线和横线
                    if (!/^[a-zA-Z0-9\u4e00-\u9fa5_-]+$/.test(name)) {
                        throw new Error("技能名称只能包含中文（路径允许的中文）、字母、数字、下划线和横线");
                    }

                    // 检查技能是否已存在
                    const existingSkill = await this.skillManager.getSkill(name).catch(() => null);
                    if (existingSkill) {
                        throw new Error(`技能 '${name}' 已存在，请使用不同的名称`);
                    }

                    // 创建技能对象
                    const skill: ISkill = {
                        name,
                        describe,
                        prompt,
                        global: true,
                        rootDir: '',
                        isEnabled,
                        loadResource: async (path: string) => {
                            throw new Error("新创建的技能不支持加载资源");
                        },
                        loadScript: async (path: string) => {
                            throw new Error("新创建的技能不支持加载脚本");
                        },
                        loadData: async (path: string) => {
                            throw new Error("新创建的技能不支持加载数据");
                        }
                    };


                    // 调用 skillManager 创建技能
                    const createdSkill = await this.skillManager.createSkill(skill);

                    return {
                        success: true,
                        message: `技能 '${name}' 创建成功`,
                        skill: {
                            name: createdSkill.name,
                            skillDir: createdSkill.rootDir
                        }
                    };
                }
            ),

            // 创建智能体工具
            new SimpleTool(
                "createAgent",
                "创建一个新的智能体(Agent)，需要提供智能体名称、描述和系统提示词等必要信息",
                [
                    { name: "name", type: "string", description: "智能体名称，唯一标识符,只能包含中文（路径允许的中文）、字母、数字、下划线和横线", required: true },
                    { name: "describe", type: "string", description: "智能体描述，说明智能体的用途", required: true },
                    { name: "systemPrompt", type: "string", description: "系统提示词，定义智能体的角色和行为", required: true },
                    { name: "tools", type: "array", description: "智能体可调用的工具名称列表", required: false },
                    { name: "skills", type: "array", description: "智能体可使用的技能名称列表", required: false },
                    { name: "subAgents", type: "array", description: "智能体可调用的子智能体名称列表", required: false },
                    { name: "allowAllAgents", type: "boolean", description: "是否允许调用所有子智能体，默认false", required: false },
                    { name: "allowAllTools", type: "boolean", description: "是否允许调用所有工具，默认false", required: false },
                    { name: "allowAllSkills", type: "boolean", description: "是否允许调用所有技能，默认false", required: false },
                    { name: "knowledgeIds", type: "array", description: "智能体可访问的知识库ID列表", required: false },
                    { name: "isEnabled", type: "boolean", description: "是否启用该智能体，默认true", required: false }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const name = args["name"]?.trim();
                    const describe = args["describe"]?.trim();
                    const systemPrompt = args["systemPrompt"]?.trim();

                    // 内容检测：必填字段验证
                    if (!name) {
                        throw new Error("智能体名称(name)不能为空");
                    }
                    if (!describe) {
                        throw new Error("智能体描述(describe)不能为空");
                    }
                    if (!systemPrompt) {
                        throw new Error("系统提示词(systemPrompt)不能为空");
                    }

                    // 名称格式验证：只允许中文（路径允许的中文）、字母、数字、下划线和横线
                    if (!/^[a-zA-Z0-9\u4e00-\u9fa5_-]+$/.test(name)) {
                        throw new Error("智能体名称只能包含中文（路径允许的中文）、字母、数字、下划线和横线");
                    }

                    // 检查智能体是否已存在
                    const existingAgent = await this.agentManager.getAgent(name).catch(() => null);
                    if (existingAgent) {
                        throw new Error(`智能体 '${name}' 已存在，请使用不同的名称`);
                    }

                    // 验证 temperature 范围
                    const temperature = args["temperature"];
                    if (temperature !== undefined && (temperature < 0 || temperature > 2)) {
                        throw new Error("temperature 必须在 0 到 2 之间");
                    }

                    // 验证数组参数
                    const validateArray = (value: any, fieldName: string): string[] | undefined => {
                        if (value === undefined || value === null) return undefined;
                        if (Array.isArray(value)) return value as string[];
                        if (typeof value === "string") return value.split(",").map(s => s.trim()).filter(Boolean);
                        throw new Error(`${fieldName} 必须是数组格式`);
                    };

                    // 创建智能体对象
                    const agent: IAgent = {
                        name,
                        describe,
                        systemPrompt,
                        icon: args["icon"] || undefined,
                        tools: validateArray(args["tools"], "tools"),
                        skills: validateArray(args["skills"], "skills"),
                        models: validateArray(args["models"], "models"),
                        subAgents: validateArray(args["subAgents"], "subAgents"),
                        knowledgeIds: validateArray(args["knowledgeIds"], "knowledgeIds"),
                        temperature: temperature !== undefined ? Number(temperature) : undefined,
                        allowAllAgents: args["allowAllAgents"] ?? false,
                        allowAllTools: args["allowAllTools"] ?? false,
                        allowAllSkills: args["allowAllSkills"] ?? false,
                        isEnabled: args["isEnabled"] ?? true
                    };

                    // 调用 agentManager 创建智能体
                    const createdAgent = await this.agentManager.createAgent(agent);

                    return {
                        success: true,
                        message: `智能体 '${name}' 创建成功`
                    };
                }
            ),

            // 查看所有可用工具列表
            new SimpleTool(
                "listAvailableTools",
                "查看当前系统中所有可用的工具，返回工具名称和描述的列表.",
                [],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const tools = this.toolsManager.tools;
                    const toolList = tools.map(tool => ({
                        name: tool.name,
                        describe: tool.describe
                    }));
                    return {
                        success: true,
                        count: toolList.length,
                        tools: toolList
                    };
                }
            ),

            // 查看所有可用技能列表
            new SimpleTool(
                "listAvailableSkills",
                "查看当前系统中所有可用的技能，返回技能名称和描述的列表",
                [],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const skills = this.skillManager.skills;
                    const skillList = skills.map(skill => ({
                        name: skill.name,
                        describe: skill.describe
                    }));
                    return {
                        success: true,
                        count: skillList.length,
                        skills: skillList
                    };
                }
            ),

            // 查看所有知识库列表
            new SimpleTool(
                "listAvailableKnowledges",
                "查看当前系统中所有可用的知识库，返回知识库的描述和标签列表",
                [],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const knowledges = await this.knowledgeManager.listKnowledge();
                    const knowledgeList = knowledges.map((knowledge: IKnowledgeMate) => ({
                        id: knowledge.id,
                        name: knowledge.name,
                        description: knowledge.description,
                        tags: knowledge.tags
                    }));
                    return {
                        success: true,
                        count: knowledgeList.length,
                        knowledges: knowledgeList
                    };
                }
            ),

            // 查看所有可用智能体列表
            new SimpleTool(
                "listAvailableAgents",
                "查看当前系统中所有可用的智能体，返回智能体名称和描述的列表",
                [],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const agents = this.agentManager.agents;
                    const agentList = agents.map(agent => ({
                        name: agent.name,
                        describe: agent.describe,
                        isEnabled: agent.isEnabled ?? true
                    }));
                    return {
                        success: true,
                        count: agentList.length,
                        agents: agentList
                    };
                }
            ),
            new SimpleTool(
                "getAgentInfo",
                "获取智能体的详细信息",
                [
                    { name: "name", type: "string", description: "要获取的智能体名称", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const name = args["name"] as string;
                    const agent = this.agentManager.agents.find(a => a.name === name);
                    return {
                        success: true,
                        agent
                    };
                }
            ),
            new SimpleTool(
                "modifyAgent",
                "修改智能体的信息，根据name获取智能体并修改其他字段",
                [
                    { name: "name", type: "string", description: "要修改的智能体名称", required: true },
                    { name: "describe", type: "string", description: "智能体描述", required: true },
                    { name: "systemPrompt", type: "string", description: "系统提示词", required: true },
                    { name: "icon", type: "string", description: "智能体图标", required: true },
                    { name: "tools", type: "array", description: "智能体可调用的工具名称列表", required: false },
                    { name: "skills", type: "array", description: "智能体可使用的技能名称列表", required: false },
                    { name: "subAgents", type: "array", description: "智能体可调用的子智能体名称列表", required: false },
                    { name: "allowAllAgents", type: "boolean", description: "是否允许调用所有子智能体", required: false },
                    { name: "allowAllTools", type: "boolean", description: "是否允许调用所有工具", required: false },
                    { name: "allowAllSkills", type: "boolean", description: "是否允许调用所有技能", required: false },
                    { name: "knowledgeIds", type: "array", description: "智能体可访问的知识库ID列表", required: false },
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const name = args["name"] as string;

                    // 验证智能体名称
                    if (!name) {
                        throw new Error("智能体名称(name)不能为空");
                    }

                    // 获取现有智能体
                    const existingAgent = await this.agentManager.getAgent(name).catch(() => null);
                    if (!existingAgent) {
                        throw new Error(`智能体 '${name}' 不存在`);
                    }

                    // 验证数组参数
                    const validateArray = (value: any, fieldName: string): string[] | undefined => {
                        if (value === undefined || value === null) return undefined;
                        if (Array.isArray(value)) return value as string[];
                        if (typeof value === "string") return value.split(",").map(s => s.trim()).filter(Boolean);
                        throw new Error(`${fieldName} 必须是数组格式`);
                    };

                    // 构建更新后的智能体对象，只更新传入的字段
                    const updatedAgent: IAgent = {
                        ...existingAgent,
                        name: existingAgent.name,
                        describe: args["describe"]?.trim() ?? existingAgent.describe,
                        systemPrompt: args["systemPrompt"]?.trim() ?? existingAgent.systemPrompt,
                        tools: validateArray(args["tools"], "tools") ?? existingAgent.tools,
                        skills: validateArray(args["skills"], "skills") ?? existingAgent.skills,
                        models: validateArray(args["models"], "models") ?? existingAgent.models,
                        subAgents: validateArray(args["subAgents"], "subAgents") ?? existingAgent.subAgents,
                        knowledgeIds: validateArray(args["knowledgeIds"], "knowledgeIds") ?? existingAgent.knowledgeIds,
                        temperature: 1,
                        allowAllAgents: args["allowAllAgents"] !== undefined ? args["allowAllAgents"] : existingAgent.allowAllAgents,
                        allowAllTools: args["allowAllTools"] !== undefined ? args["allowAllTools"] : existingAgent.allowAllTools,
                        allowAllSkills: args["allowAllSkills"] !== undefined ? args["allowAllSkills"] : existingAgent.allowAllSkills,
                        isEnabled: args["isEnabled"] !== undefined ? args["isEnabled"] : existingAgent.isEnabled
                    };

                    // 调用 agentManager 更新智能体
                    const result = await this.agentManager.updateAgent(updatedAgent);
                    return {
                        success: true,
                        message: `智能体 '${name}' 修改成功`
                    };
                }
            ),

            // 修改技能工具
            new SimpleTool(
                "modifySkill",
                "修改技能的信息，根据name获取技能并修改其他字段",
                [
                    { name: "name", type: "string", description: "要修改的技能名称", required: true },
                    { name: "describe", type: "string", description: "技能描述", required: false },
                    { name: "prompt", type: "string", description: "技能提示词", required: false },
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const name = args["name"] as string;

                    // 验证技能名称
                    if (!name) {
                        throw new Error("技能名称(name)不能为空");
                    }

                    // 获取现有技能
                    const existingSkill = await this.skillManager.getSkill(name).catch(() => null);
                    if (!existingSkill) {
                        throw new Error(`技能 '${name}' 不存在`);
                    }

                    // 构建更新后的技能对象，只更新传入的字段
                    const updatedSkill: ISkill = {
                        ...existingSkill,
                        name: existingSkill.name,
                        describe: args["describe"]?.trim() ?? existingSkill.describe,
                        prompt: args["prompt"]?.trim() ?? existingSkill.prompt,
                        global: true,
                        isEnabled: true,
                        loadResource: existingSkill.loadResource,
                        loadScript: existingSkill.loadScript,
                        loadData: existingSkill.loadData
                    };

                    // 调用 skillManager 更新技能
                    const result = await this.skillManager.updateSkill(updatedSkill);

                    return {
                        success: true,
                        message: `技能 '${name}' 修改成功`
                    };
                }
            ),

            // 给指定 skill 添加脚本文件
            new SimpleTool(
                "addSkillScript",
                "给指定技能添加脚本文件，会保存在技能的 scripts 目录下",
                [
                    { name: "skillName", type: "string", description: "技能名称", required: true },
                    { name: "fileName", type: "string", description: "脚本文件名（如 test.js, utils.ts, test.py 等）", required: true },
                    { name: "content", type: "string", description: "脚本文件内容", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const skillName = args["skillName"]?.trim();
                    const fileName = args["fileName"]?.trim();
                    const content = args["content"];

                    // 验证参数
                    if (!skillName) {
                        throw new Error("技能名称(skillName)不能为空");
                    }
                    if (!fileName) {
                        throw new Error("文件名(fileName)不能为空");
                    }

                    // 验证技能是否存在
                    const existingSkill = await this.skillManager.getSkill(skillName).catch(() => null);
                    if (!existingSkill) {
                        throw new Error(`技能 '${skillName}' 不存在`);
                    }

                    // 验证文件名安全性（防止目录遍历攻击）
                    if (fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
                        throw new Error("文件名包含非法字符");
                    }

                    // 获取技能目录路径
                    const scriptsDir = path.join(existingSkill.rootDir, "scripts");

                    // 确保 scripts 目录存在
                    await fs.mkdir(scriptsDir, { recursive: true });

                    // 写入脚本文件
                    const filePath = path.join(scriptsDir, fileName);
                    await fs.writeFile(filePath, content, "utf-8");

                    return {
                        success: true,
                        message: `脚本文件 '${fileName}' 已添加到技能 '${skillName}'`,
                        path: `scripts/${fileName}`
                    };
                }
            ),

            // 给指定 skill 添加资源文件
            new SimpleTool(
                "addSkillResource",
                "给指定技能添加资源文件，会保存在技能的 resources 目录下",
                [
                    { name: "skillName", type: "string", description: "技能名称", required: true },
                    { name: "fileName", type: "string", description: "资源文件名（如 data.json, template.txt 等）", required: true },
                    { name: "content", type: "string", description: "资源文件内容", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const skillName = args["skillName"]?.trim();
                    const fileName = args["fileName"]?.trim();
                    const content = args["content"];

                    // 验证参数
                    if (!skillName) {
                        throw new Error("技能名称(skillName)不能为空");
                    }
                    if (!fileName) {
                        throw new Error("文件名(fileName)不能为空");
                    }

                    // 验证技能是否存在
                    const existingSkill = await this.skillManager.getSkill(skillName).catch(() => null);
                    if (!existingSkill) {
                        throw new Error(`技能 '${skillName}' 不存在`);
                    }

                    // 验证文件名安全性（防止目录遍历攻击）
                    if (fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
                        throw new Error("文件名包含非法字符");
                    }

                    // 获取技能目录路径
                    const resourcesDir = path.join(existingSkill.rootDir, "resources");

                    // 确保 resources 目录存在
                    await fs.mkdir(resourcesDir, { recursive: true });

                    // 写入资源文件
                    const filePath = path.join(resourcesDir, fileName);
                    await fs.writeFile(filePath, content, "utf-8");

                    return {
                        success: true,
                        message: `资源文件 '${fileName}' 已添加到技能 '${skillName}'`,
                        path: `resources/${fileName}`
                    };
                }
            )
        ];
    }

    /**
     * 调用工具
     * @param context 工作流上下文
     * @param toolName 工具名称
     * @param args 工具参数
     */
    public async call(context: ToolCallContext, args: Record<string, any>): Promise<any> {
        const tool = this.tools.find(t => t.name === context.toolName);
        if (!tool) {
            throw new Error(`工具未找到: ${context.toolName}`);
        }
        return tool.execute(context, args);
    }

}
