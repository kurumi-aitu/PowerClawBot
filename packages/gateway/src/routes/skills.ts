import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { ISkillManager, skillManagerId, ILogger, loggerId, IPowerClawConfig, powerClawConfigId } from '@xyxandwxx/common';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import AdmZip from 'adm-zip';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const skillManager = standaloneService.get<ISkillManager>(skillManagerId);

// 配置 multer 用于文件上传
const storage = multer.diskStorage({
    destination: (req: Request, file, cb) => {
        // 动态获取 config，确保已初始化
        const config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);
        // 使用 config.rootDir / .tmp / uploads 目录
        const uploadDir = path.join(config!.rootDir, '.tmp', 'uploads');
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
        fileSize: 10 * 1024 * 1024 // 10MB 限制
    }
});

/**
 * 在目录中查找 skill.md（不区分大小写）
 * @param dir 目录路径
 * @returns 找到的文件名，如果没有则返回 null
 */
function findSkillMd(dir: string): string | null {
    const files = fs.readdirSync(dir);
    const skillMdFile = files.find(f => f.toLowerCase() === 'skill.md');
    return skillMdFile || null;
}

/**
 * 递归删除目录
 * @param dirPath 目录路径
 */
function removeDir(dirPath: string): void {
    if (!fs.existsSync(dirPath)) return;
    fs.rmSync(dirPath, { recursive: true, force: true });
}

/**
 * 查找包含 skill.md 的技能根目录
 * 处理多种情况：
 * 1. zip 根目录直接包含 skill.md
 * 2. zip 根目录只有一个子文件夹，子文件夹包含 skill.md
 * 3. zip 根目录有多个子文件夹，遍历查找包含 skill.md 的目录
 * @param extractDir 解压目录
 * @returns 技能根目录路径，如果找不到则返回 null
 */
function findSkillRootDir(extractDir: string): string | null {
    // 情况1: 根目录直接包含 skill.md
    if (findSkillMd(extractDir)) {
        return extractDir;
    }

    // 遍历所有子目录，查找包含 skill.md 的目录
    const entries = fs.readdirSync(extractDir, { withFileTypes: true });
    const subDirs = entries.filter(e => e.isDirectory());

    // 优先查找非系统目录
    const systemDirs = ['__MACOSX', '.DS_Store'];
    for (const subDir of subDirs) {
        if (systemDirs.includes(subDir.name)) continue;
        const subDirPath = path.join(extractDir, subDir.name);
        if (findSkillMd(subDirPath)) {
            return subDirPath;
        }
    }

    return null;
}

/**
 * 上传并导入技能压缩包
 * 压缩包格式要求：
 * - 必须包含 skill.md（不区分大小写）
 * - 可选包含 scripts/、resources/ 目录
 *
 * 注意：此路由必须在 POST / 之前，避免路由匹配问题
 */
router.post('/upload', upload.single('file'), async (req: Request, res: Response) => {
    const zipPath = req.file?.path;
    let extractDir: string | null = null;

    try {
        if (!req.file) {
            res.status(400).json({
                success: false,
                error: 'No file uploaded'
            });
            return;
        }

        logger?.info(`[SkillsRoute] Uploading skill package: ${req.file.originalname}, size: ${req.file.size} bytes`);
        logger?.info(`[SkillsRoute] File saved to: ${zipPath}`);

        // 检查文件扩展名
        const ext = path.extname(req.file.originalname).toLowerCase();
        if (ext !== '.zip') {
            // 删除上传的非 zip 文件
            fs.unlinkSync(zipPath!);
            res.status(400).json({
                success: false,
                error: 'Only .zip files are supported'
            });
            return;
        }

        // 在 zip 所在目录解压（带目录的方式）
        // 解压到与 zip 文件同名的目录（去掉 .zip 扩展名）
        const zipFileName = path.basename(zipPath!, '.zip');
        extractDir = path.join(path.dirname(zipPath!), zipFileName);

        // 如果解压目录已存在，先删除
        if (fs.existsSync(extractDir)) {
            removeDir(extractDir);
        }

        fs.mkdirSync(extractDir, { recursive: true });
        logger?.info(`[SkillsRoute] Extracting to: ${extractDir}`);

        const zip = new AdmZip(zipPath!);
        zip.extractAllTo(extractDir, true);
        logger?.info(`[SkillsRoute] Extraction completed`);

        // 查找技能根目录
        const skillRootDir = findSkillRootDir(extractDir);
        if (!skillRootDir) {
            logger?.warn(`[SkillsRoute] skill.md not found in extracted package`);
            // 列出解压后的内容以便调试
            try {
                const listDir = (dir: string, prefix = '') => {
                    const entries = fs.readdirSync(dir, { withFileTypes: true });
                    for (const entry of entries) {
                        const fullPath = path.join(dir, entry.name);
                        if (entry.isDirectory()) {
                            logger?.warn(`[SkillsRoute]   ${prefix}${entry.name}/`);
                            listDir(fullPath, prefix + '  ');
                        } else {
                            logger?.warn(`[SkillsRoute]   ${prefix}${entry.name}`);
                        }
                    }
                };
                listDir(extractDir);
            } catch {}
            // 清理临时文件
            removeDir(extractDir);
            fs.unlinkSync(zipPath!);
            res.status(400).json({
                success: false,
                error: 'Invalid skill package: skill.md not found'
            });
            return;
        }

        logger?.info(`[SkillsRoute] Found skill root directory: ${skillRootDir}`);

        // 检查是否和现有技能重名（通过目录名检查）
        const dirName = path.basename(skillRootDir);
        const existingByDir = skillManager?.skills.find(s => s.name === dirName);
        if (existingByDir) {
            logger?.warn(`[SkillsRoute] Skill name conflict (by directory name): ${dirName}`);
            removeDir(extractDir);
            fs.unlinkSync(zipPath!);
            res.status(409).json({
                success: false,
                error: `Skill "${dirName}" already exists`
            });
            return;
        }

        // 调用 addByDir 导入技能
        logger?.info(`[SkillsRoute] Calling skillManager.addByDir with: ${skillRootDir}`);
        await skillManager?.addByDir(skillRootDir);
        logger?.info(`[SkillsRoute] skillManager.addByDir completed successfully`);

        // 获取实际导入的技能名称（从内存中查找最新添加的）
        const importedSkill = skillManager?.skills[skillManager.skills.length - 1];
        const actualSkillName = importedSkill?.name || dirName;
        logger?.info(`[SkillsRoute] Imported skill name: ${actualSkillName}`);

        // 清理临时文件（删除解压目录和 zip 文件）
        removeDir(extractDir);
        fs.unlinkSync(zipPath!);
        logger?.info(`[SkillsRoute] Cleanup completed`);

        res.json({
            success: true,
            message: `Skill "${actualSkillName}" imported successfully`,
            data: { name: actualSkillName }
        });
    } catch (error: any) {
        logger?.error('[SkillsRoute] Error importing skill:', error);

        // 清理临时文件
        try {
            if (extractDir && fs.existsSync(extractDir)) {
                removeDir(extractDir);
            }
            if (zipPath && fs.existsSync(zipPath)) {
                fs.unlinkSync(zipPath);
            }
        } catch (cleanupError) {
            logger?.error('[SkillsRoute] Error cleaning up temp files:', cleanupError);
        }

        res.status(500).json({
            success: false,
            error: 'Failed to import skill: ' + (error?.message || String(error))
        });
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
                global: skill.global,
                isEnabled: skill.isEnabled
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

export default router;
