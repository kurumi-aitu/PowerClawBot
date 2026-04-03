import { Router } from 'express';
import agentsRouter from './agents';
import toolsRouter from './tools';
import skillsRouter from './skills';
import configRouter from './config';
import modelsRouter from './models';
import logsRouter from './logs';
import sessionRouter from './session';
import knowledgeRouter from './knowledge';
import usersRouter from './users';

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

// 健康检查端点
router.get('/health', (req, res) => {
    res.json({
        success: true,
        message: 'Gateway server is running',
        timestamp: new Date().toISOString()
    });
});

export default router;
