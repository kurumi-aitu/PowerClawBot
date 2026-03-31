import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { ISkillManager, skillManagerId, ILogger, loggerId } from '@xyxandwxx/common';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const skillManager = standaloneService.get<ISkillManager>(skillManagerId);

// 配置 multer 用于文件上传
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        // TODO: 从配置中获取上传目录
        const uploadDir = path.join(process.cwd(), 'uploads', 'skills');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage,
    limits: {
        fileSize: 1024 * 1024 // 1MB 限制
    }
});

/**
 * 获取所有技能列表
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const skills = skillManager?.skills || [];
        res.json({
            success: true,
            data: skills.map(skill => ({
                name: skill.name,
                describe: skill.describe,
                prompt: skill.prompt,
                global: skill.global
            }))
        });
    } catch (error) {
        logger?.error('[SkillsRoute] Error getting skills:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get skills'
        });
    }
});

/**
 * 获取单个技能详情
 */
router.get('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const skill = await skillManager?.getSkill(name);

        if (!skill) {
            res.status(404).json({
                success: false,
                error: 'Skill not found'
            });
            return;
        }

        res.json({
            success: true,
            data: {
                name: skill.name,
                describe: skill.describe,
                prompt: skill.prompt,
                global: skill.global
            }
        });
    } catch (error) {
        logger?.error('[SkillsRoute] Error getting skill:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get skill'
        });
    }
});

/**
 * 创建技能
 * TODO: 需要实现技能的持久化保存
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const skillData = req.body;

        // 验证必填字段
        if (!skillData.name || !skillData.describe) {
            res.status(400).json({
                success: false,
                error: 'Name and describe are required'
            });
            return;
        }

        // TODO: 实现技能创建逻辑
        logger?.warn('[SkillsRoute] Create skill not fully implemented yet');

        res.json({
            success: true,
            message: 'Skill creation endpoint (to be implemented)',
            data: skillData
        });
    } catch (error) {
        logger?.error('[SkillsRoute] Error creating skill:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to create skill'
        });
    }
});

/**
 * 更新技能
 * TODO: 需要实现技能的持久化更新
 */
router.put('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const skillData = req.body;

        // TODO: 实现技能更新逻辑
        logger?.warn('[SkillsRoute] Update skill not fully implemented yet');

        res.json({
            success: true,
            message: 'Skill update endpoint (to be implemented)',
            data: { name, ...skillData }
        });
    } catch (error) {
        logger?.error('[SkillsRoute] Error updating skill:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update skill'
        });
    }
});

/**
 * 删除技能
 * TODO: 需要实现技能的持久化删除
 */
router.delete('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;

        // TODO: 实现技能删除逻辑
        logger?.warn('[SkillsRoute] Delete skill not fully implemented yet');

        res.json({
            success: true,
            message: 'Skill delete endpoint (to be implemented)',
            data: { name }
        });
    } catch (error) {
        logger?.error('[SkillsRoute] Error deleting skill:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete skill'
        });
    }
});

/**
 * 上传技能资源文件
 */
router.post('/upload', upload.single('file'), async (req: Request, res: Response) => {
    try {
        if (!req.file) {
            res.status(400).json({
                success: false,
                error: 'No file uploaded'
            });
            return;
        }

        res.json({
            success: true,
            data: {
                filename: req.file.filename,
                originalname: req.file.originalname,
                size: req.file.size,
                path: req.file.path
            }
        });
    } catch (error) {
        logger?.error('[SkillsRoute] Error uploading file:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to upload file'
        });
    }
});

export default router;
