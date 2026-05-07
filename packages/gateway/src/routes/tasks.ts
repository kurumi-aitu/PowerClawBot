import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { ITaskManager, tasksManagerId, ILogger, loggerId } from '@xyxandwxx/common';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = Router();

/**
 * 获取任务列表
 * GET /api/tasks
 */
router.get('/', authenticateToken, async (req: Request, res: Response) => {
    try {
        const username = req.user?.username;
        if (!username) {
            res.status(401).json({ success: false, error: 'User not authenticated' });
            return;
        }

        const taskManager = standaloneService.get<ITaskManager>(tasksManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        const tasks = taskManager.getTasks(username);

        logger?.debug(`[TasksRoute] Retrieved ${tasks.length} tasks for user: ${username}`);
        res.json({ success: true, data: tasks });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[TasksRoute] Failed to get tasks:', error);
        res.status(500).json({ success: false, error: 'Failed to get tasks' });
    }
});

/**
 * 获取单个任务详情
 * GET /api/tasks/:taskId
 */
router.get('/:taskId', authenticateToken, async (req: Request, res: Response) => {
    try {
        const username = req.user?.username;
        if (!username) {
            res.status(401).json({ success: false, error: 'User not authenticated' });
            return;
        }

        const taskIdParam = req.params.taskId;
        const taskId = Array.isArray(taskIdParam) ? taskIdParam[0] : taskIdParam;
        const taskManager = standaloneService.get<ITaskManager>(tasksManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        const task = taskManager.getTask(username, taskId);
        if (!task) {
            res.status(404).json({ success: false, error: 'Task not found' });
            return;
        }

        logger?.debug(`[TasksRoute] Retrieved task: ${taskId} for user: ${username}`);
        res.json({ success: true, data: task });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[TasksRoute] Failed to get task:', error);
        res.status(500).json({ success: false, error: 'Failed to get task' });
    }
});

export default router;
