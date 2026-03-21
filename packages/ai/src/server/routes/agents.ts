import express, { Request, Response } from 'express';
import { AgentManager } from '../../impls/tools/AgentManager';

const router = express.Router();

let agentManager: AgentManager | null = null;

async function getAgentManager(): Promise<AgentManager> {
  if (!agentManager) {
    agentManager = new AgentManager();
    await agentManager.loadAgentsToMemory();
  }
  return agentManager;
}

router.get('/list', async (req: Request, res: Response) => {
  try {
    const manager = await getAgentManager();
    const agents = manager.agents.map(agent => ({
      name: agent.name,
      description: agent.description || ''
    }));
    res.json({ agents });
  } catch (error) {
    console.error('Error getting agents:', error);
    res.status(500).json({ error: 'Failed to get agents' });
  }
});

router.get('/:name', async (req: Request, res: Response) => {
  try {
    const { name } = req.params;
    const manager = await getAgentManager();
    const agent = await manager.getAgent(name);
    res.json({
      name: agent.name,
      description: agent.description,
      skills: agent.skills || [],
      knowledge: agent.knowledge || [],
      tools: agent.tools || []
    });
  } catch (error) {
    console.error('Error getting agent:', error);
    res.status(404).json({ error: 'Agent not found' });
  }
});

router.post('/reload', async (req: Request, res: Response) => {
  try {
    const manager = await getAgentManager();
    manager.agents = [];
    await manager.loadAgentsToMemory();
    res.json({ success: true, message: 'Agents reloaded successfully' });
  } catch (error) {
    console.error('Error reloading agents:', error);
    res.status(500).json({ error: 'Failed to reload agents' });
  }
});

export { router as agentsRouter };
