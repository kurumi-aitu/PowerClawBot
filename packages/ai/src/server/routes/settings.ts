import express, { Request, Response } from 'express';

const router = express.Router();

interface AISettings {
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
}

interface PersonalSettings {
  username: string;
  email: string;
  theme: 'light' | 'dark';
  language: string;
}

interface SystemSettings {
  port: number;
  logLevel: string;
  enableDebug: boolean;
}

let aiSettings: AISettings = {
  apiKey: '',
  model: 'gpt-4',
  temperature: 0.7,
  maxTokens: 2048
};

let personalSettings: PersonalSettings = {
  username: '',
  email: '',
  theme: 'light',
  language: 'zh-CN'
};

let systemSettings: SystemSettings = {
  port: 3001,
  logLevel: 'info',
  enableDebug: false
};

router.get('/ai', (req: Request, res: Response) => {
  res.json({ settings: { ...aiSettings, apiKey: aiSettings.apiKey ? '***' : '' } });
});

router.put('/ai', (req: Request, res: Response) => {
  try {
    const { apiKey, model, temperature, maxTokens } = req.body;
    
    aiSettings = {
      apiKey: apiKey || aiSettings.apiKey,
      model: model || aiSettings.model,
      temperature: temperature !== undefined ? temperature : aiSettings.temperature,
      maxTokens: maxTokens !== undefined ? maxTokens : aiSettings.maxTokens
    };
    
    res.json({ success: true, settings: { ...aiSettings, apiKey: aiSettings.apiKey ? '***' : '' } });
  } catch (error) {
    console.error('Error updating AI settings:', error);
    res.status(500).json({ error: 'Failed to update AI settings' });
  }
});

router.get('/personal', (req: Request, res: Response) => {
  res.json({ settings: personalSettings });
});

router.put('/personal', (req: Request, res: Response) => {
  try {
    const { username, email, theme, language } = req.body;
    
    personalSettings = {
      username: username || personalSettings.username,
      email: email || personalSettings.email,
      theme: theme || personalSettings.theme,
      language: language || personalSettings.language
    };
    
    res.json({ success: true, settings: personalSettings });
  } catch (error) {
    console.error('Error updating personal settings:', error);
    res.status(500).json({ error: 'Failed to update personal settings' });
  }
});

router.get('/system', (req: Request, res: Response) => {
  res.json({ settings: systemSettings });
});

router.put('/system', (req: Request, res: Response) => {
  try {
    const { port, logLevel, enableDebug } = req.body;
    
    systemSettings = {
      port: port || systemSettings.port,
      logLevel: logLevel || systemSettings.logLevel,
      enableDebug: enableDebug !== undefined ? enableDebug : systemSettings.enableDebug
    };
    
    res.json({ success: true, settings: systemSettings });
  } catch (error) {
    console.error('Error updating system settings:', error);
    res.status(500).json({ error: 'Failed to update system settings' });
  }
});

router.get('/all', (req: Request, res: Response) => {
  res.json({
    ai: { ...aiSettings, apiKey: aiSettings.apiKey ? '***' : '' },
    personal: personalSettings,
    system: systemSettings
  });
});

export { router as settingsRouter };
