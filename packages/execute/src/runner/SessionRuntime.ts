import { autoWired, paramInject, standaloneService } from "@xyxandwxx/autofac";
import { agentMemorySystemId, AskAgentMessage, AskUserMessage, AssistantMessage, 
    BaseMessage, CallFunction, ChannelMessageType, commandMessageHandleId, 
    ErrorMessage, IAgentBuildMessageContext, IAgentMemorySystem, IAgentManager, 
    agentManagerId, IHandleCommandMessage, ILogger, IMessageOrientedMiddleware, IModel, 
    ISessionRuntime, IUserWorkflowSessionContext, IWorkflowPromptContextManager, IWorkflowStack, loggerId, messageMiddlewareId, modelId, 
    IPowerClawConfig, powerClawConfigId, ToolResultMessage, truncateText, truncateValue, UserAnswer, UserMessage, WorkflowAction, WorkflowActionRunAgentMessage, WorkflowActionRunAskUserMessage, WorkflowActionRunUserMessage, workflowPromptContextManagerId, WorkflowState, RunAgentType, 
    fakeAgentToAsk,
    MessageSession,
    messageBusId,
    IMessageBusManager,
    pushToWorkflowStackMessage,
    MessageFromChannelType,
    IIssueBoardSessionMessage,
    RunAgentInfo,
    getRunAgent} from "@xyxandwxx/common";
import { handleCommandMessage } from "./handles/HandleCommandHandle.js";
import { createTitleHandle } from "./handles/CreateTitleHandle.js";
import { callFunctions } from "./handles/FunctionCallHandle.js";
import { Runner } from "./Runner.js";

/**
 * 会话运行时
 */
export class SessionRuntime implements ISessionRuntime {
 
    /**
     * 会话 ID
     */
    public sessionId?: string;

    /**
     * 工作流上下文
     */
    public context?: IUserWorkflowSessionContext;
    /**
     * 配置
     */
    public config : IPowerClawConfig;

    /**
     * 消息中间件
     */
    public messageMiddleware: IMessageOrientedMiddleware;

    /**
     * 日志记录器
     */
    public logger: ILogger;

    /**
     * 工作流上下文管理器
     */
    public workflowContextManager: IWorkflowPromptContextManager;
    
    /**
     * 命令消息处理函数
     */
    public commandMessageHandle : IHandleCommandMessage;
    /**
     * 智能体记忆系统
     */
    public agentMemorySystem : IAgentMemorySystem;
    /**
     * 智能体管理器
     */
    public agentManager : IAgentManager;

    /**
     * 消息总线管理器
     */
    public messageBus : IMessageBusManager;    
    /**
     * 用户名称
     */
    public username?: string | undefined;
    /**
     * 获取会话状态
     */
    private state: WorkflowState = WorkflowState.Running;



    constructor(
    @paramInject(powerClawConfigId) config : IPowerClawConfig, 
    @paramInject(messageMiddlewareId) messageMiddleware : IMessageOrientedMiddleware, 
    @paramInject(loggerId) logger : ILogger, 
    @paramInject(workflowPromptContextManagerId) workflowContextManager : IWorkflowPromptContextManager,
    @paramInject(commandMessageHandleId) commandMessageHandle : IHandleCommandMessage,
    @paramInject(agentMemorySystemId) agentMemorySystem : IAgentMemorySystem,
    @paramInject(agentManagerId) agentManager : IAgentManager,
    @paramInject(messageBusId) messageBus : IMessageBusManager,
) {
        this.config = config;
        this.messageMiddleware = messageMiddleware;
        this.logger = logger;
        this.workflowContextManager = workflowContextManager;
        this.commandMessageHandle = commandMessageHandle;
        this.agentMemorySystem = agentMemorySystem;
        this.agentManager = agentManager;
        this.messageBus = messageBus;
    }
    terminateAgentOrGroup(): Promise<void> {
        throw new Error("Method not implemented.");
    }
    
    public runAgent(stacks: IWorkflowStack[], stack: IWorkflowStack, agentContext: IAgentBuildMessageContext): Promise<string> {
        const runner = new Runner(this.context!);
        return runner.runAgent(stacks, stack, agentContext);
    }

    
    
    stopSession(): Promise<void> {
        throw new Error("Method not implemented.");
    }


    public async run(message: MessageSession): Promise<void> {
        if(message.from === MessageFromChannelType.MessageBoard) {
            this.messageBus.publish(message as IIssueBoardSessionMessage);
            return;
        } 
        const targetAgentName = getRunAgent(message, this.agentManager);
        if(!targetAgentName) {
            throw new Error(`无法获取运行的智能体名称，消息来源: ${message.from}, 消息内容: ${truncateText(message.newMessage, 50)}`);
        }
        const runner = new Runner(this.context!);
        await runner.run(this.context!.runAgentOrGroupMessageStack, message, targetAgentName);
    }

    /**
     * 获取会话状态
     */
    getState(): WorkflowState {
        return this.state;
    }


    /**
     * 运行会话
     */
    public async runSession(): Promise<void> {
        this.logger?.debug(`[MessageEngineContext] 开始运行消息引擎，sessionId: ${this.sessionId}`);
        
        // 获取工作流上下文管理器
        if(!this.context) {
        this.context = await this.workflowContextManager!.createContext(this.sessionId!);
        }
        
        this.state = WorkflowState.Running;
    }


    terminate(): Promise<void> {
        throw new Error("Method not implemented.");
    }
    
    terminateIssueBoard(issureBoardId: string): Promise<void> {
        throw new Error("Method not implemented.");
    }
    
}