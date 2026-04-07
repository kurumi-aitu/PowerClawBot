import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IKnowledgeManager, knowledgeManagerId, ILogger, loggerId, IKnowledgeMate, PowerClawConfig, powerClawConfigId } from '@xyxandwxx/common';
import { body, param, query, validationResult } from 'express-validator';
import multer from 'multer';
import * as path from 'path';
import * as fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { FileParser } from '../utils/fileParser.js';
import { UrlFetcher } from '../utils/urlFetcher.js';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const knowledgeManager = standaloneService.get<IKnowledgeManager>(knowledgeManagerId);
const config = standaloneService.get<PowerClawConfig>(powerClawConfigId);

// 配置文件上传
const uploadDir = path.join(config?.rootDir || process.cwd(), '.tmp', 'uploads');
fs.mkdir(uploadDir, { recursive: true }).catch(err =>
    logger?.error('[KnowledgeRoute] Error creating upload directory:', err)
);

const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        const filename = `${uuidv4()}${ext}`;
        cb(null, filename);
    }
});

const upload = multer({
    storage,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB
    },
    fileFilter: (req, file, cb) => {
        if (FileParser.isSupportedFile(file.originalname)) {
            cb(null, true);
        } else {
            cb(new Error('Unsupported file type'));
        }
    }
});

/**
 * 获取所有知识库列表
 * GET /api/knowledge?search=keyword
 */
router.get('/', [
    query('search').optional().isString()
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const searchQuery = req.query.search as string | undefined;
        let knowledges = await knowledgeManager?.listKnowledge() || [];

        // 简单的关键词搜索
        if (searchQuery) {
            const lowerQuery = searchQuery.toLowerCase();
            knowledges = knowledges.filter(k =>
                k.name.toLowerCase().includes(lowerQuery) ||
                k.description.toLowerCase().includes(lowerQuery) ||
                k.tags.some(t => t.toLowerCase().includes(lowerQuery))
            );
        }

        res.json({
            success: true,
            data: knowledges
        });
    } catch (error) {
        logger?.error('[KnowledgeRoute] Error listing knowledge:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to list knowledge'
        });
    }
});

/**
 * 获取单个知识库详情
 * GET /api/knowledge/:id
 */
router.get('/:id', [
    param('id').isString()
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const { id } = req.params;
        const knowledge = await knowledgeManager?.getKnowledge(id as string);

        if (!knowledge) {
            res.status(404).json({
                success: false,
                error: 'Knowledge not found'
            });
            return;
        }

        res.json({
            success: true,
            data: knowledge
        });
    } catch (error) {
        logger?.error('[KnowledgeRoute] Error getting knowledge:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get knowledge'
        });
    }
});

/**
 * 创建新知识库
 * POST /api/knowledge
 */
router.post('/', [
    body('name').isString().notEmpty().withMessage('Name is required'),
    body('description').optional().isString(),
    body('tags')
        .optional()
        .custom((value) => {
            if (typeof value === 'string') {
                try {
                    const parsed = JSON.parse(value);
                    return Array.isArray(parsed);
                } catch {
                    throw new Error('tags must be a valid JSON array');
                }
            }
            return Array.isArray(value);
        }),
    body('documentUrl').optional().isString(),
    body('documentType').isIn(['url', 'file', 'text']).withMessage('documentType must be url, file, or text'),
    body('content').optional().isString()
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const { name, description, documentUrl, documentType, content } = req.body;
        let { tags } = req.body;
        logger?.debug(`tags: ${tags}`);
        logger?.debug(`documentType: ${documentType}`);
        logger?.debug(`content: ${content}`);
        logger?.debug(`documentUrl: ${documentUrl}`);
        logger?.debug(`name: ${name}`);
        logger?.debug(`description: ${description}`);

        // 解析 tags（FormData 中可能是 JSON 字符串）
        if (typeof tags === 'string') {
            try {
                tags = JSON.parse(tags);
            } catch {
                tags = [];
            }
        }

        // 如果是 text 类型，需要提供 content
        if (documentType === 'text') {
            if (!content) {
                res.status(400).json({
                    success: false,
                    error: 'Content is required when documentType is text'
                });
                return;
            }
        }

        // 如果是 url 类型，验证 URL
        if (documentType === 'url' && documentUrl) {
            if (!UrlFetcher.isValidUrl(documentUrl)) {
                res.status(400).json({
                    success: false,
                    error: 'Invalid URL format'
                });
                return;
            }
        }

        const knowledgeData = {
            name,
            description: description || '',
            tags: Array.isArray(tags) ? tags : [],
            documentUrl: documentType === 'text' ? content : (documentUrl || ''),
            documentType,
        } as any;

        const createdKnowledge = await knowledgeManager?.addKnowledge(knowledgeData);

        res.status(201).json({
            success: true,
            message: 'Knowledge created successfully',
            data: createdKnowledge
        });
    } catch (error: any) {
        logger?.error('[KnowledgeRoute] Error creating knowledge:', error);

        if (error?.message?.includes('already exists')) {
            res.status(409).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to create knowledge'
        });
    }
});

/**
 * 更新知识库
 * PUT /api/knowledge/:id
 */
router.put('/:id', [
    param('id').isString(),
    body('name').optional().isString(),
    body('description').optional().isString(),
    body('tags')
        .optional()
        .custom((value) => {
            if (typeof value === 'string') {
                try {
                    const parsed = JSON.parse(value);
                    return Array.isArray(parsed);
                } catch {
                    throw new Error('tags must be a valid JSON array');
                }
            }
            return Array.isArray(value);
        }),
    body('documentUrl').optional().isString(),
    body('documentType').optional().isIn(['url', 'file', 'text']),
    body('content').optional().isString()
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const { id } = req.params;
        const { name, description, documentUrl, documentType, content } = req.body;
        let { tags } = req.body;

        // 解析 tags（FormData 中可能是 JSON 字符串）
        if (typeof tags === 'string') {
            try {
                tags = JSON.parse(tags);
            } catch {
                tags = undefined;
            }
        }

        // 获取现有知识
        const existingKnowledge = await knowledgeManager?.getKnowledge(id as string);
        if (!existingKnowledge) {
            res.status(404).json({
                success: false,
                error: 'Knowledge not found'
            });
            return;
        }

        // 如果更新为 text 类型，需要提供 content
        if (documentType === 'text' && content) {
            req.body.documentUrl = content;
        }

        // 如果是 url 类型，验证 URL
        if (documentType === 'url' && documentUrl) {
            if (!UrlFetcher.isValidUrl(documentUrl as string)) {
                res.status(400).json({
                    success: false,
                    error: 'Invalid URL format'
                });
                return;
            }
        }

        const updateData = {
            id: id as string,
            ...(name !== undefined && { name: name as string }),
            ...(description !== undefined && { description: description as string }),
            ...(tags !== undefined && { tags: Array.isArray(tags) ? tags : [] }),
            ...(documentUrl !== undefined && { documentUrl: documentType === 'text' ? content : documentUrl }),
            ...(documentType !== undefined && { documentType }),
        } as any;

        const updatedKnowledge = await knowledgeManager?.updateKnowledge(updateData);

        res.json({
            success: true,
            message: 'Knowledge updated successfully',
            data: updatedKnowledge
        });
    } catch (error: any) {
        logger?.error('[KnowledgeRoute] Error updating knowledge:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to update knowledge'
        });
    }
});

/**
 * 删除知识库
 * DELETE /api/knowledge/:id
 */
router.delete('/:id', [
    param('id').isString()
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const { id } = req.params;

        // 检查知识是否存在
        const existingKnowledge = await knowledgeManager?.getKnowledge(id as string);
        if (!existingKnowledge) {
            res.status(404).json({
                success: false,
                error: 'Knowledge not found'
            });
            return;
        }

        // 如果是文件类型，尝试删除文件
        if ((existingKnowledge as any).documentType === 'file' && existingKnowledge.documentUrl) {
            const filePath = path.join(uploadDir, path.basename(existingKnowledge.documentUrl));
            try {
                await fs.unlink(filePath);
            } catch (error) {
                logger?.warn('[KnowledgeRoute] Failed to delete file:', error);
            }
        }

        await knowledgeManager?.deleteKnowledge(id as string);

        res.json({
            success: true,
            message: 'Knowledge deleted successfully'
        });
    } catch (error) {
        logger?.error('[KnowledgeRoute] Error deleting knowledge:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete knowledge'
        });
    }
});

/**
 * 语义搜索知识库
 * GET /api/knowledge/search?q=query
 * 注意：这个路由必须放在 /:id 之前，否则 'search' 会被当作 id 处理
 */
router.get('/search', [
    query('q').isString().notEmpty().withMessage('Query is required'),
    query('knowledgeIds').optional().custom((value) => {
        if (typeof value === 'string') {
            return value.split(',').every(id => id.trim().length > 0);
        }
        if (Array.isArray(value)) {
            return value.every(id => typeof id === 'string' && id.trim().length > 0);
        }
        return false;
    }).withMessage('knowledgeIds must be a comma-separated string or array of non-empty strings')
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const searchQuery = req.query.q as string;
        const knowledgeIdsParam = req.query.knowledgeIds as string | string[] | undefined;
        const knowledgeIds = knowledgeIdsParam
            ? (typeof knowledgeIdsParam === 'string'
                ? knowledgeIdsParam.split(',').map(id => id.trim())
                : knowledgeIdsParam.map(id => id.trim()))
            : undefined;
        const results = await knowledgeManager?.queryKnowledges(searchQuery, knowledgeIds) || [];

        res.json({
            success: true,
            data: results
        });
    } catch (error) {
        logger?.error('[KnowledgeRoute] Error searching knowledge:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to search knowledge'
        });
    }
});

/**
 * 导出知识库为 JSON
 * GET /api/knowledge/export?ids=id1,id2
 * 注意：这个路由必须放在 /:id 之前，否则 'export' 会被当作 id 处理
 */
router.get('/export', [
    query('ids').optional().isString()
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const idsParam = req.query.ids as string | undefined;
        let knowledges: IKnowledgeMate[] = [];

        if (idsParam) {
            const ids = (idsParam as string).split(',').map(id => id.trim());
            for (const id of ids) {
                const knowledge = await knowledgeManager?.getKnowledge(id);
                if (knowledge) {
                    knowledges.push(knowledge);
                }
            }
        } else {
            knowledges = await knowledgeManager?.listKnowledge() || [];
        }

        // 设置响应头为文件下载
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="knowledge-export-${Date.now()}.json"`);
        res.json(knowledges);

    } catch (error) {
        logger?.error('[KnowledgeRoute] Error exporting knowledge:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to export knowledge'
        });
    }
});

/**
 * 从 URL 或文件导入知识
 * POST /api/knowledge/import
 */
router.post('/import', (req: Request, res: Response, next: Function) => {
    logger?.debug('[KnowledgeRoute] Starting import request');
    upload.single('file')(req, res, (err: any) => {
        if (err) {
            logger?.error('[KnowledgeRoute] Multer error:', err);
            if (err instanceof multer.MulterError) {
                if (err.code === 'LIMIT_FILE_SIZE') {
                    res.status(400).json({
                        success: false,
                        error: 'File size exceeds 10MB limit'
                    });
                    return;
                }
                res.status(400).json({
                    success: false,
                    error: `Upload error: ${err.message}`
                });
                return;
            }
            res.status(400).json({
                success: false,
                error: err.message || 'File upload failed'
            });
            return;
        }
        next();
    });
}, [
    body('type').isIn(['url', 'file']).withMessage('Type must be url or file'),
    body('url').if(body('type').equals('url')).isURL().withMessage('Invalid URL'),
    body('name').optional().isString(),
    body('description').optional().isString(),
    body('tags')
        .optional()
        .custom((value) => {
            if (typeof value === 'string') {
                try {
                    const parsed = JSON.parse(value);
                    return Array.isArray(parsed);
                } catch {
                    throw new Error('tags must be a valid JSON array');
                }
            }
            return Array.isArray(value);
        })
], async (req: Request, res: Response) => {
    try {
        logger?.debug('[KnowledgeRoute] Import handler started');
        logger?.debug('[KnowledgeRoute] Request body:', req.body);
        logger?.debug('[KnowledgeRoute] Request file:', req.file);

        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            logger?.error('[KnowledgeRoute] Validation errors:', errors.array());
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const { type, url, name, description } = req.body;
        let { tags } = req.body;

        logger?.debug(`[KnowledgeRoute] type: ${type}`);
        logger?.debug(`[KnowledgeRoute] url: ${url}`);
        logger?.debug(`[KnowledgeRoute] name: ${name}`);
        logger?.debug(`[KnowledgeRoute] description: ${description}`);
        logger?.debug(`[KnowledgeRoute] tags: ${tags}`);

        // 解析 tags（FormData 中可能是 JSON 字符串）
        if (typeof tags === 'string') {
            try {
                tags = JSON.parse(tags);
            } catch {
                tags = [];
            }
        }

        if (type === 'url') {
            // 从 URL 导入
            const content = await UrlFetcher.fetchContent(url);

            const knowledgeData = {
                name: name || new URL(url).hostname,
                description: description || `Imported from ${url}`,
                tags: Array.isArray(tags) ? tags : [],
                documentUrl: url,
                documentType: 'url'
            } as any;

            const createdKnowledge = await knowledgeManager?.addKnowledge(knowledgeData);

            res.json({
                success: true,
                message: 'Knowledge imported from URL successfully',
                data: createdKnowledge
            });

        } else if (type === 'file') {
            // 从文件导入
            if (!req.file) {
                res.status(400).json({
                    success: false,
                    error: 'File is required'
                });
                return;
            }

            const filePath = req.file.path;
            const fileExt = path.extname(req.file.originalname).toLowerCase();

            // 验证文件大小
            const isValidSize = await FileParser.validateFileSize(filePath);
            if (!isValidSize) {
                await fs.unlink(filePath);
                res.status(400).json({
                    success: false,
                    error: 'File size exceeds 10MB limit'
                });
                return;
            }

            // 如果是 JSON 批量导入，需要解析文件内容
            if (fileExt === '.json') {
                try {
                    const parsedContent = await FileParser.parseFile(filePath);

                    if (Array.isArray(parsedContent)) {
                        const results = [];
                        for (const item of parsedContent) {
                            try {
                                const knowledgeData = {
                                    name: item.name,
                                    description: item.description || '',
                                    tags: Array.isArray(item.tags) ? item.tags : [],
                                    documentUrl: item.documentUrl || item.content || '',
                                    documentType: item.documentType || 'text'
                                } as any;
                                const created = await knowledgeManager?.addKnowledge(knowledgeData);
                                results.push(created);
                            } catch (error) {
                                logger?.warn('[KnowledgeRoute] Failed to import item:', error);
                            }
                        }

                        // 删除上传的 JSON 文件
                        await fs.unlink(filePath);

                        res.json({
                            success: true,
                            message: `Batch imported ${results.length} knowledge entries`,
                            data: results
                        });
                        return;
                    }
                } catch (error: any) {
                    await fs.unlink(filePath);
                    res.status(400).json({
                        success: false,
                        error: `Failed to parse JSON file: ${error.message}`
                    });
                    return;
                }
            }

            // 单个文件导入（pdf, docx, txt, md 等）
            // 不需要在这里解析文件内容，只保存文件路径
            // KnowledgeManager 会在添加知识时使用 fileContentExtractor 解析
            const relativePath = path.relative(process.cwd(), filePath);
            const knowledgeData = {
                name: name || path.basename(req.file.originalname, fileExt),
                description: description || `Imported from ${req.file.originalname}`,
                tags: Array.isArray(tags) ? tags : [],
                documentUrl: relativePath,
                documentType: 'file'
            } as any;

            const createdKnowledge = await knowledgeManager?.addKnowledge(knowledgeData);

            res.json({
                success: true,
                message: 'Knowledge imported from file successfully',
                data: createdKnowledge
            });
        }

    } catch (error: any) {
        logger?.error('[KnowledgeRoute] Error importing knowledge:', error);

        // 清理上传的文件
        if (req.file) {
            await fs.unlink(req.file.path).catch(() => {});
        }

        if (error.message?.includes('timeout')) {
            res.status(502).json({
                success: false,
                error: 'Failed to fetch URL: Request timeout'
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: error.message || 'Failed to import knowledge'
        });
    }
});

export default router;
