// 首先导入 reflect-metadata，确保在所有装饰器执行之前加载
import 'reflect-metadata';

// 然后导入其他依赖
import { createDecorator, standaloneService, SyncDescriptor } from "@xyxandwxx/autofac";
import { agentManagerId, messageChannelId, agentRuntimeId, modelId, 
    IPowerClawConfig, 
    powerClawConfigId, 
    skillManagerId, toolsManagerId,  workflowPromptContextManagerId, loggerId, LogLevel, 
    envManagerId,
    // workflowPromptContextId,
    // agentBuildMessageContextId,
    IWorkflowPromptContext,
    ILogger,
    workflowPromptContextId,
    agentBuildMessageContextId,
    commandMessageHandleId,
    agentMemorySystemId,
    sessionAgentRuntimeId,
    messageMiddlewareId} from '@xyxandwxx/common';
import { AgentManager, ModelAI, SkillManager, ToolsManager } from '@xyxandwxx/ai';
import { AgentRuntime, MessageOrientedMiddleware, SessionRuntime } from "@xyxandwxx/execute";
import { AgentBuildMessageContext, WorkflowMessageContext, WorkflowPromptContextManager } from "@xyxandwxx/prompt";
import { ConsoleMessageChannel } from './channels/ConsoleMessageChannel.js';
import { EnvManager } from '@xyxandwxx/env';
import { CommandMessageHandle } from '@xyxandwxx/prompt';
import { MemorySystem } from '@xyxandwxx/memory';
import { CliLogger, PowerClawConfig } from '@xyxandwxx/impls';

standaloneService.register(loggerId, new SyncDescriptor(CliLogger, [LogLevel.Debug], true))
standaloneService.register(agentManagerId, new SyncDescriptor(AgentManager, [], true));
standaloneService.register(messageChannelId, new SyncDescriptor(ConsoleMessageChannel, [], true));
standaloneService.register(skillManagerId, new SyncDescriptor(SkillManager, [], true));
standaloneService.register(toolsManagerId, new SyncDescriptor(ToolsManager, [], true));
standaloneService.register(agentRuntimeId, new SyncDescriptor(AgentRuntime, [], true));
standaloneService.register(workflowPromptContextManagerId, new SyncDescriptor(WorkflowPromptContextManager, [], true));
standaloneService.register(powerClawConfigId, new SyncDescriptor(PowerClawConfig, [], true));
standaloneService.register(envManagerId, new SyncDescriptor(EnvManager, [], true));
standaloneService.register(commandMessageHandleId, new SyncDescriptor(CommandMessageHandle, [], true));
standaloneService.register(modelId, new SyncDescriptor(ModelAI, [], false));
standaloneService.register(agentBuildMessageContextId, new SyncDescriptor(AgentBuildMessageContext, [], false));
standaloneService.register(workflowPromptContextId, new SyncDescriptor(WorkflowMessageContext, [], false));
standaloneService.register(agentMemorySystemId, new SyncDescriptor(MemorySystem, [], true));
standaloneService.register(sessionAgentRuntimeId, new SyncDescriptor(SessionRuntime, [], false));
standaloneService.register(messageMiddlewareId, new SyncDescriptor(MessageOrientedMiddleware, [], true));

standaloneService.startService();

(async () =>{
    await (standaloneService.get(toolsManagerId) as ToolsManager).loadToolsToMemory();
    await (standaloneService.get(agentManagerId) as AgentManager).loadAgentsToMemory();
    await (standaloneService.get(skillManagerId) as SkillManager).loadSkillsToMemory();
    await (standaloneService.get(envManagerId) as EnvManager).init();

    // const rootDir = 'F:\\workspace\\nodejs\\power-claw-bot\\packages\\cli\\test_data';
    // console.log('环境管理器初始化完成!');
    // const context = standaloneService.get<IWorkflowPromptContext>(workflowPromptContextId);
    // const logger = standaloneService.get<ILogger>(loggerId);
    // logger?.debug('[WorkflowPromptContext] : ', (context as WorkflowMessageContext).agentManager);

    const channel = standaloneService.get(messageChannelId);
    channel.startChannel();
})()



