

// 然后导入其他依赖
import { standaloneService, SyncDescriptor } from "@xyxandwxx/autofac";
import {
    agentManagerId,
    messageEngineContextId,
    modelId,
    PowerClawConfig,
    powerClawConfigId,
    skillManagerId,
    toolsManagerId,
    workflowPromptContextManagerId,
    loggerId,
    LogLevel,
    envManagerId,
    messageHandleId,
    CliLogger,
    ILogger,
    workflowPromptContextId,
    agentBuildMessageContextId,
    knowledgeManagerId,
    textEmbeddingId,
    userManagerId,
    contextAutoCompactId
} from '@xyxandwxx/common';
import { AgentManager, ModelAI, SkillManager, ToolsManager } from '@xyxandwxx/ai';
import { MessageEngineContext } from "@xyxandwxx/execute";
import { AgentBuildMessageContext, WorkflowMessageContext, WorkflowPromptContextManager, MessageHooker } from "@xyxandwxx/prompt";
import { EnvManager } from '@xyxandwxx/env';
import { WebSocketMessageChannel } from '../channels/WebSocketMessageChannel';
import { WebSocket } from 'ws';
import { IncomingMessage } from 'http';
import { KnowledgeManager } from "@xyxandwxx/rag";
import { TextEmbedding } from "@xyxandwxx/embed";
import { UserManager } from '../managers/UserManager';
import { ContextAutoCompact } from "@xyxandwxx/autoCompact";

// 注册基础 Logger
standaloneService.register(loggerId, new SyncDescriptor(CliLogger, [LogLevel.Debug], true));
// 注册其他服务
standaloneService.register(agentManagerId, new SyncDescriptor(AgentManager, [], true));
standaloneService.register(skillManagerId, new SyncDescriptor(SkillManager, [], true));
standaloneService.register(toolsManagerId, new SyncDescriptor(ToolsManager, [], true));
standaloneService.register(messageEngineContextId, new SyncDescriptor(MessageEngineContext, [], true));
standaloneService.register(workflowPromptContextManagerId, new SyncDescriptor(WorkflowPromptContextManager, [], true));
standaloneService.register(powerClawConfigId, new SyncDescriptor(PowerClawConfig, [], true));
standaloneService.register(envManagerId, new SyncDescriptor(EnvManager, [], true));
standaloneService.register(messageHandleId, new SyncDescriptor(MessageHooker, [], true));
standaloneService.register(modelId, new SyncDescriptor(ModelAI, [], false));
standaloneService.register(agentBuildMessageContextId, new SyncDescriptor(AgentBuildMessageContext, [], false));
standaloneService.register(workflowPromptContextId, new SyncDescriptor(WorkflowMessageContext, [], false));
standaloneService.register(knowledgeManagerId, new SyncDescriptor(KnowledgeManager, [], true));
standaloneService.register(textEmbeddingId, new SyncDescriptor(TextEmbedding, [], true));
standaloneService.register(userManagerId, new SyncDescriptor(UserManager, [], true));
standaloneService.register(contextAutoCompactId, new SyncDescriptor(ContextAutoCompact, [], true));

standaloneService.startService();