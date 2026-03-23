import { IAgentManager } from "@/interfaces/IAgentManager";
import { IAI } from "@/interfaces/IAI";
import { IMessageChannel } from "@/interfaces/IMessageChannel";
import { ISkillManager } from "@/interfaces/ISkillManager";
import { IToolsManager } from "@/interfaces/IToolsManager";
import { createDecorator } from "@xyxandwxx/autofac";
import { NodeManager } from "@xyxandwxx/node-manager";
import { PythonVersionManager } from "@xyxandwxx/python-manager";

export const aiId = createDecorator<IAI>('ai');
export const channelId = createDecorator<IMessageChannel>('channel');
export const skillManagerId = createDecorator<ISkillManager>('skillManager');
export const agentManagerId = createDecorator<IAgentManager>('agentManager');
export const toolsManagerId = createDecorator<IToolsManager>('toolsManager');
export const nodeManagerId = createDecorator<NodeManager>('nodeManager');
export const pythonManagerId = createDecorator<PythonVersionManager>('pythonVersionManager');