import { IAgent } from "@/interfaces/IAgent.js";
import { IAgentRuntime } from "@/interfaces/IAgentRuntime.js";
import { IAgentBuildMessageContext } from "@/interfaces/IWorkflowPromptContext.js";
import { agentRuntimeId } from "@/serverId/index.js";
import { standaloneService } from "@xyxandwxx/autofac";


export * from './typeHelpers.js';
export * from './textUtils.js';

/**
 * 创建一个临时的模拟 agent 来对大模型进行询问
 * @param prompt  模拟 agent 的系统提示词
 * @param question  要询问的问题
 * @param context  当前真实 agent 的上下文
 * @param name  模拟 agent 的名称
 * @param describe  模拟 agent 的描述
 */
export async function fakeAgentToAsk(prompt : string, question : string, context : IAgentBuildMessageContext, name? : string, describe? : string) : Promise<string> {
    // 创建知识整理上下文的agent
    const fakeAgent: IAgent = {
        name: name || 'tmp',
        describe: describe || '',
        systemPrompt: prompt,
        isFake: true,
    };

    // 创建临时上下文并运行知识整理agent
    const filterContext = context.forkEmptyContext();
    filterContext.agent = fakeAgent;

    // 使用agentRuntime运行整理任务
    const agentRuntime = standaloneService.get<IAgentRuntime>(agentRuntimeId);
    
    return await agentRuntime.runTempAgent(filterContext, question, context.agent!);
}



export function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
