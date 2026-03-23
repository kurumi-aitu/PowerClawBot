import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { standaloneService, SyncDescriptor } from '@dfjs/auto-ioc';
import { aiId, channelId } from '../serviceId';
import { IAI } from '../../../common/src/interfaces/IAI';
import { IMessageChannel } from '../../../common/src/interfaces/IMessageChannel';
import { HTTPMessageChannel } from './channels/HTTPMessageChannel';
import { KimiAI } from '../impls/ais/kimi';
import { Logger } from '@/common/impls/Logger';
import { ILogger } from '@/common/interfaces/ILogger';
import { loggerId } from '@/common/interfaces/serviceId';
import { chatRouter } from './routes/chat';
import { skillsRouter } from './routes/skills';
import { agentsRouter } from './routes/agents';
import { toolsRouter } from './routes/tools';
import { logsRouter } from './routes/logs';
import { tasksRouter } from './routes/tasks';
import { settingsRouter } from './routes/settings';
import { overviewRouter } from './routes/overview';
import { knowledgeRouter } from './routes/knowledge';

standaloneService.register<ILogger>(loggerId, new SyncDescriptor(Logger, [], true));
standaloneService.register<IAI>(aiId, new SyncDescriptor(KimiAI, [], true));
standaloneService.register<IMessageChannel>(channelId, new SyncDescriptor(HTTPMessageChannel, [], true));

const app = express();
const PORT = process.env.PORT || 3001;
const upload = multer({ dest: 'uploads/' });

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api/chat', chatRouter);
app.use('/api/skills', skillsRouter);
app.use('/api/agents', agentsRouter);
app.use('/api/tools', toolsRouter);
app.use('/api/logs', logsRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/overview', overviewRouter);
app.use('/api/knowledge', knowledgeRouter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'AI API Server is running' });
});

async function startServer() {
  try {
    standaloneService.startService();
    const aiService = standaloneService.get<IAI>(aiId);
    
    app.listen(PORT, () => {
      console.log(`AI API Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
