import { agentManagerId, Logger } from '@xyxandwxx/common';
import { standaloneService, SyncDescriptor } from "@xyxandwxx/autofac";
import { loggerId, LogLevel } from "@xyxandwxx/common";
import { AgentManager } from '@xyxandwxx/ai';



standaloneService.register(loggerId, new SyncDescriptor(Logger, [LogLevel.Debug], true))
standaloneService.register(agentManagerId, new SyncDescriptor(AgentManager, [], true));






