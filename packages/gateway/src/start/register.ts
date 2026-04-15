import { SessionRuntime } from './../../../execute/src/SessionRuntime';


// 然后导入其他依赖
import { standaloneService, SyncDescriptor } from "@xyxandwxx/autofac";
import {
    agentManagerId,
    agentRuntimeId,
    modelId,
    PowerClawConfig,
    powerClawConfigId,
    skillManagerId,
    toolsManagerId,
    workflowPromptContextManagerId,
    loggerId,
    LogLevel,
    envManagerId,
    CliLogger,
    workflowPromptContextId,
    agentBuildMessageContextId,
    knowledgeManagerId,
    textEmbeddingId,
    userManagerId,
    contextAutoCompactId,
    commandMessageHandleId,
    agentMemorySystemId,
    sessionAgentRuntimeId,
    messageMiddlewareId
} from '@xyxandwxx/common';
import { AgentManager, ModelAI, SkillManager, ToolsManager } from '@xyxandwxx/ai';
import { AgentRuntime, MessageOrientedMiddleware } from "@xyxandwxx/execute";
import { AgentBuildMessageContext, CommandMessageHandle, WorkflowMessageContext, WorkflowPromptContextManager } from "@xyxandwxx/prompt";
import { EnvManager } from '@xyxandwxx/env';
import { KnowledgeManager } from "@xyxandwxx/rag";
import { TextEmbedding } from "@xyxandwxx/embed";
import { UserManager } from '../managers/UserManager.js';
import { ContextAutoCompact } from "@xyxandwxx/auto-compact";
import { MemorySystem } from "@xyxandwxx/memory";

// 注册基础 Logger
standaloneService.register(loggerId, new SyncDescriptor(CliLogger, [LogLevel.Debug], true));
// 注册其他服务
standaloneService.register(agentManagerId, new SyncDescriptor(AgentManager, [], true));
standaloneService.register(skillManagerId, new SyncDescriptor(SkillManager, [], true));
standaloneService.register(toolsManagerId, new SyncDescriptor(ToolsManager, [], true));
standaloneService.register(agentRuntimeId, new SyncDescriptor(AgentRuntime, [], true));
standaloneService.register(workflowPromptContextManagerId, new SyncDescriptor(WorkflowPromptContextManager, [], true));
standaloneService.register(powerClawConfigId, new SyncDescriptor(PowerClawConfig, [], true));
standaloneService.register(envManagerId, new SyncDescriptor(EnvManager, [], true));
standaloneService.register(modelId, new SyncDescriptor(ModelAI, [], false));
standaloneService.register(agentBuildMessageContextId, new SyncDescriptor(AgentBuildMessageContext, [], false));
standaloneService.register(workflowPromptContextId, new SyncDescriptor(WorkflowMessageContext, [], false));
standaloneService.register(knowledgeManagerId, new SyncDescriptor(KnowledgeManager, [], true));
standaloneService.register(textEmbeddingId, new SyncDescriptor(TextEmbedding, [], true));
standaloneService.register(userManagerId, new SyncDescriptor(UserManager, [], true));
standaloneService.register(contextAutoCompactId, new SyncDescriptor(ContextAutoCompact, [], true));
standaloneService.register(commandMessageHandleId, new SyncDescriptor(CommandMessageHandle, [], true));
standaloneService.register(agentMemorySystemId, new SyncDescriptor(MemorySystem, [], true));
standaloneService.register(sessionAgentRuntimeId, new SyncDescriptor(SessionRuntime, [], false));
standaloneService.register(messageMiddlewareId, new SyncDescriptor(MessageOrientedMiddleware, [], true));

standaloneService.startService();