import express, { Request, Response } from 'express';

const router = express.Router();

interface Task {
  id: string;
  name: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  createdAt: number;
  updatedAt: number;
  result?: any;
}

interface ScheduledTask {
  id: string;
  name: string;
  description: string;
  schedule: string;
  enabled: boolean;
  lastRun?: number;
  nextRun?: number;
}

let tasks: Task[] = [];
let scheduledTasks: ScheduledTask[] = [];

router.get('/list', (req: Request, res: Response) => {
  const { status } = req.query;
  
  let filteredTasks = tasks;
  
  if (status) {
    filteredTasks = tasks.filter(task => task.status === status);
  }
  
  res.json({ tasks: filteredTasks });
});

router.get('/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const task = tasks.find(t => t.id === id);
  
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }
  
  res.json({ task });
});

router.post('/create', (req: Request, res: Response) => {
  try {
    const { name, description } = req.body;
    
    if (!name) {
      return res.status(400).json({ error: 'Task name is required' });
    }
    
    const task: Task = {
      id: Date.now().toString(),
      name,
      description: description || '',
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    
    tasks.push(task);
    
    res.json({ success: true, task });
  } catch (error) {
    console.error('Error creating task:', error);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

router.put('/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, description, status, result } = req.body;
    
    const taskIndex = tasks.findIndex(t => t.id === id);
    
    if (taskIndex === -1) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    tasks[taskIndex] = {
      ...tasks[taskIndex],
      name: name || tasks[taskIndex].name,
      description: description !== undefined ? description : tasks[taskIndex].description,
      status: status || tasks[taskIndex].status,
      result: result !== undefined ? result : tasks[taskIndex].result,
      updatedAt: Date.now()
    };
    
    res.json({ success: true, task: tasks[taskIndex] });
  } catch (error) {
    console.error('Error updating task:', error);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

router.delete('/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const taskIndex = tasks.findIndex(t => t.id === id);
    
    if (taskIndex === -1) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    tasks.splice(taskIndex, 1);
    
    res.json({ success: true, message: 'Task deleted successfully' });
  } catch (error) {
    console.error('Error deleting task:', error);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

router.get('/scheduled/list', (req: Request, res: Response) => {
  res.json({ scheduledTasks });
});

router.post('/scheduled/create', (req: Request, res: Response) => {
  try {
    const { name, description, schedule } = req.body;
    
    if (!name || !schedule) {
      return res.status(400).json({ error: 'Name and schedule are required' });
    }
    
    const scheduledTask: ScheduledTask = {
      id: Date.now().toString(),
      name,
      description: description || '',
      schedule,
      enabled: true
    };
    
    scheduledTasks.push(scheduledTask);
    
    res.json({ success: true, scheduledTask });
  } catch (error) {
    console.error('Error creating scheduled task:', error);
    res.status(500).json({ error: 'Failed to create scheduled task' });
  }
});

router.put('/scheduled/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, description, schedule, enabled } = req.body;
    
    const taskIndex = scheduledTasks.findIndex(t => t.id === id);
    
    if (taskIndex === -1) {
      return res.status(404).json({ error: 'Scheduled task not found' });
    }
    
    scheduledTasks[taskIndex] = {
      ...scheduledTasks[taskIndex],
      name: name || scheduledTasks[taskIndex].name,
      description: description !== undefined ? description : scheduledTasks[taskIndex].description,
      schedule: schedule || scheduledTasks[taskIndex].schedule,
      enabled: enabled !== undefined ? enabled : scheduledTasks[taskIndex].enabled
    };
    
    res.json({ success: true, scheduledTask: scheduledTasks[taskIndex] });
  } catch (error) {
    console.error('Error updating scheduled task:', error);
    res.status(500).json({ error: 'Failed to update scheduled task' });
  }
});

router.delete('/scheduled/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const taskIndex = scheduledTasks.findIndex(t => t.id === id);
    
    if (taskIndex === -1) {
      return res.status(404).json({ error: 'Scheduled task not found' });
    }
    
    scheduledTasks.splice(taskIndex, 1);
    
    res.json({ success: true, message: 'Scheduled task deleted successfully' });
  } catch (error) {
    console.error('Error deleting scheduled task:', error);
    res.status(500).json({ error: 'Failed to delete scheduled task' });
  }
});

export { router as tasksRouter };
