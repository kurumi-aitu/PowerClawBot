import { WorkflowMessageContext } from '../../prompt/src/workflow/WorkflowMessageContext';
import { messageChannelId } from './../../common/src/serverId/index';
import { agentManagerId, Logger, messageEngineContextId, skillManagerId, toolsManagerId, workflowPromptContextId, workflowPromptContextManagerId } from '@xyxandwxx/common';
import { standaloneService, SyncDescriptor } from "@xyxandwxx/autofac";
import { loggerId, LogLevel } from "@xyxandwxx/common";
import { AgentManager, SkillManager, ToolsManager } from '@xyxandwxx/ai';
import { MessageEngineContext } from "@xyxandwxx/execute";



standaloneService.register(loggerId, new SyncDescriptor(Logger, [LogLevel.Debug], true))
standaloneService.register(agentManagerId, new SyncDescriptor(AgentManager, [], true));
standaloneService.register(messageChannelId, new SyncDescriptor(MessageChannel, [], true));
standaloneService.register(skillManagerId, new SyncDescriptor(SkillManager, [], true));
standaloneService.register(toolsManagerId, new SyncDescriptor(ToolsManager, [], true));
standaloneService.register(workflowPromptContextId, new SyncDescriptor(WorkflowMessageContext, [], true));
standaloneService.register(messageEngineContextId, new SyncDescriptor(MessageEngineContext, [], true));






