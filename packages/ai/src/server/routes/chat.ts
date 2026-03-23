import express, { Request, Response } from 'express';
import { standaloneService } from '@dfjs/auto-ioc';
import { aiId } from '../../serviceId';
import { IAI } from '../../../../common/src/interfaces/IAI';

const router = express.Router();

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
}

let chatHistory: ChatMessage[] = [];

router.post('/send', async (req: Request, res: Response) => {
  try {
    const { message } = req.body;
    
    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const aiService = standaloneService.get<IAI>(aiId);
    
    chatHistory.push({
      role: 'user',
      content: message,
      timestamp: Date.now()
    });

    await aiService.chat(message);

    res.json({ success: true, message: 'Message sent successfully' });
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

router.get('/history', (req: Request, res: Response) => {
  res.json({ history: chatHistory });
});

router.post('/new', (req: Request, res: Response) => {
  try {
    const aiService = standaloneService.get<IAI>(aiId);
    aiService.newChat();
    chatHistory = [];
    res.json({ success: true, message: 'New chat session created' });
  } catch (error) {
    console.error('Error creating new chat:', error);
    res.status(500).json({ error: 'Failed to create new chat' });
  }
});

router.delete('/history', (req: Request, res: Response) => {
  chatHistory = [];
  res.json({ success: true, message: 'Chat history cleared' });
});

export { router as chatRouter };
