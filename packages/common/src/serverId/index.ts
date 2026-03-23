import { IAgentManager } from "@xyxandwxx/common";
import { IAI } from "@xyxandwxx/common";
import { IMessageChannel } from "@xyxandwxx/common";
import { ISkillManager } from "@xyxandwxx/common";
import { IToolsManager } from "@xyxandwxx/common";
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