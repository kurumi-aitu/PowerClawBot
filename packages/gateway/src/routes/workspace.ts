import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { ILogger, loggerId, workflowPromptContextManagerId, IWorkflowPromptContextManager } from '@xyxandwxx/common';
import path from 'path';
import fs from 'node:fs';
import { promises as fsp } from 'node:fs';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const workflowPromptContextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);

/**
 * 辅助函数：根据 sessionId 获取 workspaceDir
 */
async function getWorkspaceDirBySession(sessionId?: string): Promise<string | null> {
    if (!workflowPromptContextManager) {
        return null;
    }

    // 如果传入了 sessionId，直接使用
    if (sessionId) {
        const context = await workflowPromptContextManager.getContext(sessionId);
        return context?.workspaceDir || null;
    }

    return null;
}

/**
 * 获取当前活动 session 的 workspaceDir
 */
router.get('/dir', async (req: Request, res: Response) => {
    try {
        const sessionId = req.query.sessionId as string | undefined;
        const workspaceDir = await getWorkspaceDirBySession(sessionId);

        if (!workspaceDir) {
            res.json({
                success: true,
                data: null,
                message: 'No active session or workspace directory'
            });
            return;
        }

        res.json({
            success: true,
            data: workspaceDir
        });
    } catch (error) {
        logger?.error('[WorkspaceRoute] Error getting workspace dir:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get workspace directory'
        });
    }
});

/**
 * 安全校验：确保 resolvedPath 在 workspaceDir 范围内
 */
function isPathSafe(workspaceDir: string, targetPath: string): boolean {
    const resolved = path.resolve(workspaceDir, targetPath);
    const workspaceResolved = path.resolve(workspaceDir);
    return resolved.startsWith(workspaceResolved);
}

/**
 * 列出工作目录下的文件/目录
 */
router.get('/files', async (req: Request, res: Response) => {
    try {
        const sessionId = req.query.sessionId as string | undefined;
        const workspaceDir = await getWorkspaceDirBySession(sessionId);

        if (!workspaceDir) {
            res.json({
                success: true,
                data: [],
                message: 'No active session or workspace directory'
            });
            return;
        }

        const relativePath = (req.query.relativePath as string) || '';
        const targetPath = path.join(workspaceDir, relativePath);

        if (!isPathSafe(workspaceDir, relativePath)) {
            res.status(403).json({
                success: false,
                error: 'Access denied: path traversal detected'
            });
            return;
        }

        const stats = await fsp.stat(targetPath);
        if (!stats.isDirectory()) {
            res.status(400).json({
                success: false,
                error: 'Not a directory'
            });
            return;
        }

        const entries = await fsp.readdir(targetPath, { withFileTypes: true });
        const files = entries.map(entry => {
            const entryPath = path.join(targetPath, entry.name);
            const entryStat = fs.statSync(entryPath);
            return {
                name: entry.name,
                isDirectory: entry.isDirectory(),
                size: entryStat.size,
                mtime: entryStat.mtime.getTime()
            };
        });

        // 目录在前，文件在后，各自按名称排序
        files.sort((a, b) => {
            if (a.isDirectory === b.isDirectory) {
                return a.name.localeCompare(b.name);
            }
            return a.isDirectory ? -1 : 1;
        });

        res.json({
            success: true,
            data: files
        });
    } catch (error: any) {
        logger?.error('[WorkspaceRoute] Error listing files:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to list files'
        });
    }
});

/**
 * 读取文本文件内容
 */
router.get('/file-content', async (req: Request, res: Response) => {
    try {
        const sessionId = req.query.sessionId as string | undefined;
        const workspaceDir = await getWorkspaceDirBySession(sessionId);

        if (!workspaceDir) {
            res.json({
                success: true,
                data: null,
                message: 'No active session or workspace directory'
            });
            return;
        }

        const relativePath = req.query.relativePath as string;
        if (!relativePath) {
            res.status(400).json({
                success: false,
                error: 'relativePath is required'
            });
            return;
        }

        const targetPath = path.join(workspaceDir, relativePath);

        if (!isPathSafe(workspaceDir, relativePath)) {
            res.status(403).json({
                success: false,
                error: 'Access denied: path traversal detected'
            });
            return;
        }

        const stats = await fsp.stat(targetPath);
        if (stats.isDirectory()) {
            res.status(400).json({
                success: false,
                error: 'Cannot read directory as file'
            });
            return;
        }

        // 限制读取大小为 5MB
        const MAX_SIZE = 5 * 1024 * 1024;
        if (stats.size > MAX_SIZE) {
            res.status(400).json({
                success: false,
                error: 'File too large (max 5MB)'
            });
            return;
        }

        const content = await fsp.readFile(targetPath, 'utf-8');

        res.json({
            success: true,
            data: content
        });
    } catch (error: any) {
        logger?.error('[WorkspaceRoute] Error reading file:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to read file'
        });
    }
});

/**
 * 下载文件
 */
router.get('/download', async (req: Request, res: Response) => {
    try {
        const sessionId = req.query.sessionId as string | undefined;
        const workspaceDir = await getWorkspaceDirBySession(sessionId);

        if (!workspaceDir) {
            res.status(404).json({
                success: false,
                error: 'No active session or workspace directory'
            });
            return;
        }

        const relativePath = req.query.relativePath as string;
        if (!relativePath) {
            res.status(400).json({
                success: false,
                error: 'relativePath is required'
            });
            return;
        }

        const targetPath = path.join(workspaceDir, relativePath);

        if (!isPathSafe(workspaceDir, relativePath)) {
            res.status(403).json({
                success: false,
                error: 'Access denied: path traversal detected'
            });
            return;
        }

        // 检查文件是否存在
        try {
            await fsp.access(targetPath);
        } catch {
            res.status(404).json({
                success: false,
                error: 'File not found'
            });
            return;
        }

        const stats = await fsp.stat(targetPath);
        if (stats.isDirectory()) {
            res.status(400).json({
                success: false,
                error: 'Cannot download a directory'
            });
            return;
        }

        const fileName = path.basename(targetPath);

        res.download(targetPath, fileName, (err) => {
            if (err) {
                logger?.error('[WorkspaceRoute] Error downloading file:', err);
                if (!res.headersSent) {
                    res.status(500).json({
                        success: false,
                        error: 'Failed to download file'
                    });
                }
            }
        });
    } catch (error: any) {
        logger?.error('[WorkspaceRoute] Error downloading file:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to download file'
        });
    }
});

export default router;
