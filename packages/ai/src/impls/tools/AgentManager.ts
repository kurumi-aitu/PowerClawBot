import { IAgentManager } from "@/common/src/interfaces/IAgentManager";
import { IAgent } from "@/common/src/interfaces/IAgent";
import fs from "node:fs/promises";
import path from "node:path";

export class AgentManager implements IAgentManager {
    public agents: IAgent[] = [];
    private agentsDir: string;

    constructor(agentsDir: string = './agents') {
        this.agentsDir = agentsDir;
    }

    async loadAgentsToMemory(): Promise<void> {
        try {
            const dirExists = await fs.access(this.agentsDir).then(() => true).catch(() => false);
            if (!dirExists) {
                console.warn(`Agents directory does not exist: ${this.agentsDir}`);
                return;
            }

            const entries = await fs.readdir(this.agentsDir, { withFileTypes: true });
            const agentDirs = entries.filter(entry => entry.isDirectory());

            for (const agentDir of agentDirs) {
                const agentPath = path.join(this.agentsDir, agentDir.name);
                try {
                    const agentModule = await import(agentPath);
                    const AgentClass = agentModule.default || agentModule[Object.keys(agentModule).find(key => key !== 'default') as string];
                    
                    if (AgentClass && typeof AgentClass === 'function') {
                        const agent = new AgentClass();
                        if (agent.name && agent.chat) {
                            this.agents.push(agent);
                        }
                    }
                } catch (error) {
                    console.error(`Failed to load agent from ${agentPath}:`, error);
                }
            }
        } catch (error) {
            console.error('Failed to load agents:', error);
        }
    }

    async getAgent(agentName: string): Promise<IAgent> {
        const agent = this.agents.find(a => a.name === agentName);
        if (!agent) {
            throw new Error(`Agent not found: ${agentName}`);
        }
        return agent;
    }
}
