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
    destination: (req: Request, file, cb) => {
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
        const skill = await skillManager?.getSkill(name as string);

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
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const skillData = req.body;

        // 验证必填字段
        if (!skillData.name || !skillData.describe || !skillData.prompt) {
            res.status(400).json({
                success: false,
                error: 'Name, describe and prompt are required'
            });
            return;
        }

        // 创建技能对象
        const skill = {
            name: skillData.name,
            describe: skillData.describe,
            prompt: skillData.prompt,
            global: skillData.global !== undefined ? skillData.global : true
        };

        // 调用 SkillManager 创建技能（同时保存到内存和文件系统）
        const createdSkill = await skillManager?.createSkill(skill as any);

        res.status(201).json({
            success: true,
            message: 'Skill created successfully',
            data: createdSkill
        });
    } catch (error: any) {
        logger?.error('[SkillsRoute] Error creating skill:', error);

        // 处理已存在的情况
        if (error?.message?.includes('already exists')) {
            res.status(409).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to create skill'
        });
    }
});

/**
 * 更新技能
 */
router.put('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const skillData = req.body;

        // 先读取现有的技能
        const existingSkill = await skillManager?.getSkill(name as string);

        if (!existingSkill) {
            res.status(404).json({
                success: false,
                error: 'Skill not found'
            });
            return;
        }

        // 合并更新的字段，保持原有值如果没有提供新值
        const updatedSkill = {
            name: name as string, // 名称不可修改，使用路径参数
            describe: skillData.describe !== undefined ? skillData.describe : existingSkill.describe,
            prompt: skillData.prompt !== undefined ? skillData.prompt : existingSkill.prompt,
            global: skillData.global !== undefined ? skillData.global : existingSkill.global
        };

        // 调用 SkillManager 更新技能（同时更新内存和文件系统）
        const result = await skillManager?.updateSkill(updatedSkill as any);

        res.json({
            success: true,
            message: 'Skill updated successfully',
            data: result
        });
    } catch (error: any) {
        logger?.error('[SkillsRoute] Error updating skill:', error);

        // 处理不存在的情况
        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to update skill'
        });
    }
});

/**
 * 删除技能
 */
router.delete('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;

        // 调用 SkillManager 删除技能（同时删除内存和文件系统）
        await skillManager?.deleteSkill(name as string);

        res.json({
            success: true,
            message: 'Skill deleted successfully',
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
 * 禁用/启用技能
 */
router.post('/:name/disable', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const { disabled } = req.body;

        if (typeof disabled !== 'boolean') {
            res.status(400).json({
                success: false,
                error: 'disabled field must be a boolean'
            });
            return;
        }

        if (disabled) {
            await skillManager?.disableSkill(name as string);
        } else {
            await skillManager?.enableSkill(name as string);
        }

        res.json({
            success: true,
            message: `Skill ${disabled ? 'disabled' : 'enabled'} successfully`,
            data: { name, disabled }
        });
    } catch (error: any) {
        logger?.error('[SkillsRoute] Error toggling skill:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to toggle skill'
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
