import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { standaloneService } from '@xyxandwxx/autofac';
import { powerClawConfigId, type IPowerClawConfig, type DocumentInfo } from '@xyxandwxx/common';

const router = Router();

// 获取配置
const config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);

// 最大文件大小：10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/**
 * 获取当前日期字符串 yyyy_MM_dd
 */
function getDateFolder(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}_${month}_${day}`;
}

/**
 * 确保上传目录存在
 */
function ensureUploadDir(): string {
    const dateFolder = getDateFolder();
    const uploadDir = path.join(config.rootDir, '.tmp', 'uploads', dateFolder);

    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
    }

    return uploadDir;
}

// 配置 multer 存储
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const uploadDir = ensureUploadDir();
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        // 保持原始文件名（使用 Buffer.from 处理可能的中文文件名）
        const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
        cb(null, originalName);
    }
});

// 文件过滤器：检查文件大小
const fileFilter = (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    cb(null, true);
};

// 创建 multer 实例
const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: MAX_FILE_SIZE
    }
});

/**
 * 上传单个文件
 * POST /api/upload
 */
router.post('/', upload.single('file'), (req: Request, res: Response) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: '未上传文件'
            });
        }

        const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
        const dateFolder = getDateFolder();

        // 构建文件访问 URL
        const fileUrl = `/api/files/${dateFolder}/${encodeURIComponent(originalName)}`;

        const documentInfo: DocumentInfo = {
            fileName: originalName,
            localPath: req.file.path,
            url: fileUrl
        };

        return res.json({
            success: true,
            data: documentInfo,
            message: '文件上传成功'
        });
    } catch (error) {
        console.error('[Upload] 文件上传失败:', error);
        return res.status(500).json({
            success: false,
            message: '文件上传失败: ' + (error instanceof Error ? error.message : String(error))
        });
    }
});

/**
 * 上传多个文件
 * POST /api/upload/multiple
 */
router.post('/multiple', upload.array('files', 10), (req: Request, res: Response) => {
    try {
        if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message: '未上传文件'
            });
        }

        const dateFolder = getDateFolder();
        const uploadedFiles: DocumentInfo[] = req.files.map(file => {
            const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
            // 构建文件访问 URL
            const fileUrl = `/api/files/${dateFolder}/${encodeURIComponent(originalName)}`;

            return {
                fileName: originalName,
                localPath: file.path,
                url: fileUrl
            };
        });

        return res.json({
            success: true,
            data: uploadedFiles,
            message: `成功上传 ${uploadedFiles.length} 个文件`
        });
    } catch (error) {
        console.error('[Upload] 多文件上传失败:', error);
        return res.status(500).json({
            success: false,
            message: '文件上传失败: ' + (error instanceof Error ? error.message : String(error))
        });
    }
});

// 错误处理中间件
router.use((error: any, req: Request, res: Response, next: any) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                message: '文件大小超过限制（最大10MB）'
            });
        }
        return res.status(400).json({
            success: false,
            message: '文件上传错误: ' + error.message
        });
    }

    if (error) {
        return res.status(500).json({
            success: false,
            message: '服务器错误: ' + (error.message || String(error))
        });
    }

    next();
});

export default router;
