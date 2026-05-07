// 然后导入其他依赖
import { standaloneService, SyncDescriptor } from "@xyxandwxx/autofac";
import {
    agentManagerId,
    modelId,
    IPowerClawConfig,
    powerClawConfigId,
    skillManagerId,
    toolsManagerId,
    workflowPromptContextManagerId,
    loggerId,
    LogLevel,
    envManagerId,
    agentBuildMessageContextId,
    knowledgeManagerId,
    textEmbeddingId,
    userManagerId,
    commandMessageHandleId,
    agentMemorySystemId,
    sessionAgentRuntimeId,
    messageMiddlewareId,
    pageRouterManagerId,
    tasksManagerId,
    userWorkflowSessionContextId,
    messageBusId,
    messageRunnerId
} from '@xyxandwxx/common';
import { AgentManager, ModelAI, SkillManager, ToolsManager } from '@xyxandwxx/ai';
import { IssueMessageBus, MessageOrientedMiddleware, MessageRunner, SessionRuntime } from "@xyxandwxx/execute";
import { AgentBuildMessageContext, CommandMessageHandle, UserSessionMessageContext, WorkflowPromptContextManager } from "@xyxandwxx/prompt";
import { EnvManager } from '@xyxandwxx/env';
import { KnowledgeManager } from "@xyxandwxx/rag";
import { TextEmbedding } from "@xyxandwxx/embed";
import { UserManager } from '../managers/UserManager.js';
import { PageRouterManager } from '../managers/PageRouterManager.js';
import { MemorySystem } from "@xyxandwxx/memory";
import { CliLogger, PowerClawConfig } from "@xyxandwxx/impls";
import { CronTaskManager } from "@xyxandwxx/tasks";

// 注册基础 Logger
standaloneService.register(loggerId, new SyncDescriptor(CliLogger, [LogLevel.Debug], true));
// 注册其他服务
standaloneService.register(agentManagerId, new SyncDescriptor(AgentManager, [], true));
standaloneService.register(skillManagerId, new SyncDescriptor(SkillManager, [], true));
standaloneService.register(toolsManagerId, new SyncDescriptor(ToolsManager, [], true));
standaloneService.register(workflowPromptContextManagerId, new SyncDescriptor(WorkflowPromptContextManager, [], true));
standaloneService.register(powerClawConfigId, new SyncDescriptor(PowerClawConfig, [], true));
standaloneService.register(envManagerId, new SyncDescriptor(EnvManager, [], true));
standaloneService.register(modelId, new SyncDescriptor(ModelAI, [], false));
standaloneService.register(agentBuildMessageContextId, new SyncDescriptor(AgentBuildMessageContext, [], false));
standaloneService.register(userWorkflowSessionContextId, new SyncDescriptor(UserSessionMessageContext, [], false));
standaloneService.register(knowledgeManagerId, new SyncDescriptor(KnowledgeManager, [], true));
standaloneService.register(textEmbeddingId, new SyncDescriptor(TextEmbedding, [], true));
standaloneService.register(userManagerId, new SyncDescriptor(UserManager, [], true));
standaloneService.register(commandMessageHandleId, new SyncDescriptor(CommandMessageHandle, [], true));
standaloneService.register(agentMemorySystemId, new SyncDescriptor(MemorySystem, [], true));
standaloneService.register(sessionAgentRuntimeId, new SyncDescriptor(SessionRuntime, [], false));
standaloneService.register(messageMiddlewareId, new SyncDescriptor(MessageOrientedMiddleware, [], true));
standaloneService.register(pageRouterManagerId, new SyncDescriptor(PageRouterManager, [], true));
standaloneService.register(tasksManagerId, new SyncDescriptor(CronTaskManager, [], true));
standaloneService.register(messageBusId, new SyncDescriptor(IssueMessageBus, [], false));
standaloneService.register(messageRunnerId, new SyncDescriptor(MessageRunner, [], true));

standaloneService.startService();