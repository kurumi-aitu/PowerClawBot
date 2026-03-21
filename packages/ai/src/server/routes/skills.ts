import express, { Request, Response } from 'express';
import { SkillManager } from '../../impls/tools/SkillManager';
import { Skill } from '../../impls/tools/Skill';

const router = express.Router();

let skillManager: SkillManager | null = null;

async function getSkillManager(): Promise<SkillManager> {
  if (!skillManager) {
    skillManager = new SkillManager();
    await skillManager.loadSkillsToMemory();
  }
  return skillManager;
}

router.get('/list', async (req: Request, res: Response) => {
  try {
    const manager = await getSkillManager();
    const skills = manager.skills.map(skill => ({
      name: skill.name,
      describe: skill.describe
    }));
    res.json({ skills });
  } catch (error) {
    console.error('Error getting skills:', error);
    res.status(500).json({ error: 'Failed to get skills' });
  }
});

router.get('/:name', async (req: Request, res: Response) => {
  try {
    const { name } = req.params;
    const manager = await getSkillManager();
    const skill = await manager.getSkill(name);
    res.json({
      name: skill.name,
      describe: skill.describe,
      prompt: skill.prompt
    });
  } catch (error) {
    console.error('Error getting skill:', error);
    res.status(404).json({ error: 'Skill not found' });
  }
});

router.post('/reload', async (req: Request, res: Response) => {
  try {
    const manager = await getSkillManager();
    manager.skills = [];
    await manager.loadSkillsToMemory();
    res.json({ success: true, message: 'Skills reloaded successfully' });
  } catch (error) {
    console.error('Error reloading skills:', error);
    res.status(500).json({ error: 'Failed to reload skills' });
  }
});

export { router as skillsRouter };
