import { PowerClawConfig } from "@/config/PowerClawConfig";
import { IAgentManager } from "@/interfaces/IAgentManager";
import { IAI } from "@/interfaces/IAI";
import { ILogger } from "@/interfaces/ILogger";
import { IMessageChannel } from "@/interfaces/IMessageChannel";
import { IMessageEngineContext } from "@/interfaces/IMessageEngineContext";
import { IModel } from "@/interfaces/IModel";
import { ISkillManager } from "@/interfaces/ISkillManager";
import { IToolsManager } from "@/interfaces/IToolsManager";
import { IWorkflowPromptContext } from "@/interfaces/IWorkflowPromptContext";
import { IWorkflowPromptContextManager } from "@/interfaces/IWorkflowPromptContextManager";
import { createDecorator } from "@xyxandwxx/autofac";
import { NodeManager } from "@xyxandwxx/node-manager";
import { PythonVersionManager } from "@xyxandwxx/python-manager";

export const loggerId = createDecorator<ILogger>('logger');
export const aiId = createDecorator<IAI>('ai');
export const skillManagerId = createDecorator<ISkillManager>('skillManager');
export const agentManagerId = createDecorator<IAgentManager>('agentManager');
export const toolsManagerId = createDecorator<IToolsManager>('toolsManager');
export const nodeManagerId = createDecorator<NodeManager>('nodeManager');
export const powerClawConfigId = createDecorator<PowerClawConfig>('powerClawConfig');
export const pythonManagerId = createDecorator<PythonVersionManager>('pythonVersionManager');
export const workflowPromptContextId = createDecorator<IWorkflowPromptContext>('workflowPromptContext');
export const workflowPromptContextManagerId = createDecorator<IWorkflowPromptContextManager>('workflowPromptContextManager');
export const messageEngineContextId = createDecorator<IMessageEngineContext>('messageEngineContext');
export const messageChannelId = createDecorator<IMessageChannel>('messageChannel');
export const modelId = createDecorator<IModel>('model');

