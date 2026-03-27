import { WorkflowMessageContext } from '../../prompt/src/workflow/WorkflowMessageContext';
import { agentManagerId, Logger, messageChannelId, messageEngineContextId, modelId, 
    skillManagerId, toolsManagerId, workflowPromptContextId, workflowPromptContextManagerId } from '@xyxandwxx/common';
import { standaloneService, SyncDescriptor } from "@xyxandwxx/autofac";
import { loggerId, LogLevel } from "@xyxandwxx/common";
import { AgentManager, ModelAI, SkillManager, ToolsManager } from '@xyxandwxx/ai';
import { MessageEngineContext } from "@xyxandwxx/execute";
import { WorkflowPromptContextManager } from "@xyxandwxx/prompt";



standaloneService.register(loggerId, new SyncDescriptor(Logger, [LogLevel.Debug], true))
standaloneService.register(agentManagerId, new SyncDescriptor(AgentManager, [], true));
standaloneService.register(messageChannelId, new SyncDescriptor(MessageChannel, [], true));
standaloneService.register(skillManagerId, new SyncDescriptor(SkillManager, [], true));
standaloneService.register(toolsManagerId, new SyncDescriptor(ToolsManager, [], true));
standaloneService.register(workflowPromptContextId, new SyncDescriptor(WorkflowMessageContext, [], true));
standaloneService.register(messageEngineContextId, new SyncDescriptor(MessageEngineContext, [], true));
standaloneService.register(workflowPromptContextManagerId, new SyncDescriptor(WorkflowPromptContextManager, [], true));
standaloneService.register(modelId, new SyncDescriptor(ModelAI, [], true));




