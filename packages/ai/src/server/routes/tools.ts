import express, { Request, Response } from 'express';
import { ToolsManager } from '../../impls/tools/ToolsManager';

const router = express.Router();

let toolsManager: ToolsManager | null = null;

async function getToolsManager(): Promise<ToolsManager> {
  if (!toolsManager) {
    toolsManager = new ToolsManager();
    await toolsManager.loadToolsToMemory();
  }
  return toolsManager;
}

router.get('/list', async (req: Request, res: Response) => {
  try {
    const manager = await getToolsManager();
    const tools = manager.tools.map(tool => ({
      name: tool.name,
      describe: tool.describe,
      args: tool.args
    }));
    res.json({ tools });
  } catch (error) {
    console.error('Error getting tools:', error);
    res.status(500).json({ error: 'Failed to get tools' });
  }
});

router.get('/:name', async (req: Request, res: Response) => {
  try {
    const { name } = req.params;
    const manager = await getToolsManager();
    const tool = await manager.getTool(name);
    res.json({
      name: tool.name,
      describe: tool.describe,
      args: tool.args
    });
  } catch (error) {
    console.error('Error getting tool:', error);
    res.status(404).json({ error: 'Tool not found' });
  }
});

router.post('/test', async (req: Request, res: Response) => {
  try {
    const { name, args } = req.body;
    
    if (!name) {
      return res.status(400).json({ error: 'Tool name is required' });
    }

    const manager = await getToolsManager();
    const tool = await manager.getTool(name);
    
    const argsMap = new Map(Object.entries(args || {}));
    const result = await tool.execute(argsMap);
    
    res.json({ success: true, result });
  } catch (error) {
    console.error('Error testing tool:', error);
    res.status(500).json({ error: 'Failed to test tool' });
  }
});

router.post('/reload', async (req: Request, res: Response) => {
  try {
    const manager = await getToolsManager();
    manager.tools = [];
    await manager.loadToolsToMemory();
    res.json({ success: true, message: 'Tools reloaded successfully' });
  } catch (error) {
    console.error('Error reloading tools:', error);
    res.status(500).json({ error: 'Failed to reload tools' });
  }
});

export { router as toolsRouter };
