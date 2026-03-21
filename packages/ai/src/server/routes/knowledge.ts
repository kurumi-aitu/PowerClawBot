import express, { Request, Response } from 'express';
import multer from 'multer';

const router = express.Router();
const upload = multer({ dest: 'uploads/' });

interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  type: 'file' | 'directory' | 'url';
  path: string;
  size?: number;
  createdAt: number;
  updatedAt: number;
}

let knowledgeBases: KnowledgeBase[] = [];

router.get('/list', (req: Request, res: Response) => {
  res.json({ knowledgeBases });
});

router.get('/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const kb = knowledgeBases.find(k => k.id === id);
  
  if (!kb) {
    return res.status(404).json({ error: 'Knowledge base not found' });
  }
  
  res.json({ knowledgeBase: kb });
});

router.post('/create', (req: Request, res: Response) => {
  try {
    const { name, description, type, path } = req.body;
    
    if (!name || !type || !path) {
      return res.status(400).json({ error: 'Name, type, and path are required' });
    }
    
    const kb: KnowledgeBase = {
      id: Date.now().toString(),
      name,
      description: description || '',
      type,
      path,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    
    knowledgeBases.push(kb);
    
    res.json({ success: true, knowledgeBase: kb });
  } catch (error) {
    console.error('Error creating knowledge base:', error);
    res.status(500).json({ error: 'Failed to create knowledge base' });
  }
});

router.put('/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, description, type, path } = req.body;
    
    const kbIndex = knowledgeBases.findIndex(k => k.id === id);
    
    if (kbIndex === -1) {
      return res.status(404).json({ error: 'Knowledge base not found' });
    }
    
    knowledgeBases[kbIndex] = {
      ...knowledgeBases[kbIndex],
      name: name || knowledgeBases[kbIndex].name,
      description: description !== undefined ? description : knowledgeBases[kbIndex].description,
      type: type || knowledgeBases[kbIndex].type,
      path: path || knowledgeBases[kbIndex].path,
      updatedAt: Date.now()
    };
    
    res.json({ success: true, knowledgeBase: knowledgeBases[kbIndex] });
  } catch (error) {
    console.error('Error updating knowledge base:', error);
    res.status(500).json({ error: 'Failed to update knowledge base' });
  }
});

router.delete('/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const kbIndex = knowledgeBases.findIndex(k => k.id === id);
    
    if (kbIndex === -1) {
      return res.status(404).json({ error: 'Knowledge base not found' });
    }
    
    knowledgeBases.splice(kbIndex, 1);
    
    res.json({ success: true, message: 'Knowledge base deleted successfully' });
  } catch (error) {
    console.error('Error deleting knowledge base:', error);
    res.status(500).json({ error: 'Failed to delete knowledge base' });
  }
});

router.post('/upload', upload.single('file'), (req: Request, res: Response) => {
  try {
    const file = req.file;
    
    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    
    const kb: KnowledgeBase = {
      id: Date.now().toString(),
      name: file.originalname,
      description: 'Uploaded file',
      type: 'file',
      path: file.path,
      size: file.size,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    
    knowledgeBases.push(kb);
    
    res.json({ success: true, knowledgeBase: kb });
  } catch (error) {
    console.error('Error uploading file:', error);
    res.status(500).json({ error: 'Failed to upload file' });
  }
});

export { router as knowledgeRouter };
