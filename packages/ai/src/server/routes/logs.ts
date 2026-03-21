import express, { Request, Response } from 'express';

const router = express.Router();

interface LogEntry {
  id: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  timestamp: number;
  context?: any;
}

let logs: LogEntry[] = [];

router.get('/list', (req: Request, res: Response) => {
  const { level, limit = 100 } = req.query;
  
  let filteredLogs = logs;
  
  if (level) {
    filteredLogs = logs.filter(log => log.level === level);
  }
  
  const paginatedLogs = filteredLogs.slice(0, Number(limit));
  
  res.json({ logs: paginatedLogs });
});

router.get('/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const log = logs.find(l => l.id === id);
  
  if (!log) {
    return res.status(404).json({ error: 'Log not found' });
  }
  
  res.json({ log });
});

router.delete('/clear', (req: Request, res: Response) => {
  logs = [];
  res.json({ success: true, message: 'Logs cleared successfully' });
});

export { router as logsRouter };
