import { IAgentBuildMessageContext, IAgentMemorySystem } from '@xyxandwxx/common';

export class MemorySystem implements IAgentMemorySystem {
    /**
     * 代理内存提示
     */
    public agentMemoryPrompt?: string;




    public autoAgentMemory(userMessage: string, assistantMessage: string, agentContext: IAgentBuildMessageContext): Promise<void> {
        throw new Error('Method not implemented.');
    }

}

