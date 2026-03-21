import express, { Request, Response } from 'express';

const router = express.Router();

interface UsageStats {
  totalUsageCount: number;
  totalUsageTime: number;
  recentUsage: Array<{
    timestamp: number;
    action: string;
  }>;
  tokenUsage: number;
  modelUsage: Record<string, number>;
}

let usageStats: UsageStats = {
  totalUsageCount: 0,
  totalUsageTime: 0,
  recentUsage: [],
  tokenUsage: 0,
  modelUsage: {}
};

router.get('/stats', (req: Request, res: Response) => {
  res.json({ stats: usageStats });
});

router.get('/trend', (req: Request, res: Response) => {
  const { days = 7 } = req.query;
  
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const trendData = [];
  
  for (let i = Number(days) - 1; i >= 0; i--) {
    const dayStart = now - (i + 1) * dayMs;
    const dayEnd = now - i * dayMs;
    
    const dayUsage = usageStats.recentUsage.filter(
      usage => usage.timestamp >= dayStart && usage.timestamp < dayEnd
    );
    
    trendData.push({
      date: new Date(dayStart).toISOString().split('T')[0],
      count: dayUsage.length
    });
  }
  
  res.json({ trend: trendData });
});

router.get('/recent', (req: Request, res: Response) => {
  const { limit = 10 } = req.query;
  
  const recentUsage = usageStats.recentUsage
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, Number(limit));
  
  res.json({ recentUsage });
});

router.post('/record', (req: Request, res: Response) => {
  try {
    const { action, tokens, model, duration } = req.body;
    
    if (!action) {
      return res.status(400).json({ error: 'Action is required' });
    }
    
    usageStats.totalUsageCount++;
    usageStats.totalUsageTime += duration || 0;
    usageStats.tokenUsage += tokens || 0;
    
    if (model) {
      usageStats.modelUsage[model] = (usageStats.modelUsage[model] || 0) + 1;
    }
    
    usageStats.recentUsage.push({
      timestamp: Date.now(),
      action
    });
    
    if (usageStats.recentUsage.length > 100) {
      usageStats.recentUsage = usageStats.recentUsage.slice(-100);
    }
    
    res.json({ success: true });
  } catch (error) {
    console.error('Error recording usage:', error);
    res.status(500).json({ error: 'Failed to record usage' });
  }
});

export { router as overviewRouter };
