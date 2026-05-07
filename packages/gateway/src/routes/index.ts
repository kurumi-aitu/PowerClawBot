import { Router } from 'express';
import agentsRouter from './agents.js';
import toolsRouter from './tools.js';
import skillsRouter from './skills.js';
import configRouter from './config.js';
import modelsRouter from './models.js';
import logsRouter from './logs.js';
import sessionRouter from './session.js';
import knowledgeRouter from './knowledge.js';
import usersRouter from './users.js';
import messagesRouter from './messages.js';
import uploadRouter from './upload.js';
import workspaceRouter from './workspace.js';
import mcpsRouter from './mcps.js';
import issuesRouter from './issues.js';
import tasksRouter from './tasks.js';

const router = Router();

// 注册所有路由
router.use('/agents', agentsRouter);
router.use('/tools', toolsRouter);
router.use('/skills', skillsRouter);
router.use('/config', configRouter);
router.use('/models', modelsRouter);
router.use('/logs', logsRouter);
router.use('/session', sessionRouter);
router.use('/knowledge', knowledgeRouter);
router.use('/users', usersRouter);
router.use('/messages', messagesRouter);
router.use('/upload', uploadRouter);
router.use('/workspace', workspaceRouter);
router.use('/mcps', mcpsRouter);
router.use('/issues', issuesRouter);
router.use('/tasks', tasksRouter);

// 健康检查端点
router.get('/health', (req, res) => {
    res.json({
        success: true,
        message: 'Gateway server is running',
        timestamp: new Date().toISOString()
    });
});

export default router;
