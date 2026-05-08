import { standaloneService } from '@xyxandwxx/autofac';
import {
    IAgentManager,
    agentManagerId,
    ISkillManager,
    skillManagerId,
    ILogger,
    loggerId,
    IPowerClawConfig,
    powerClawConfigId,
    type AgentGroup
} from '@xyxandwxx/common';
import fs from 'fs/promises';
import path from 'path';
import { createZipArchive } from '../utils/archive.js';

const logger = standaloneService.get<ILogger>(loggerId);
const agentManager = standaloneService.get<IAgentManager>(agentManagerId);
const skillManager = standaloneService.get<ISkillManager>(skillManagerId);
const config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);

/**
 * 导出智能体组
 * @param groupName 组名称
 * @returns 压缩包路径
 */
export async function exportGroup(groupName: string): Promise<string> {
    try {
        // 获取组信息
        const groups = agentManager?.getGroups() || [];
        const group = groups.find(g => g.name === groupName);
        if (!group) {
            throw new Error(`组 ${groupName} 不存在`);
        }

        // 创建临时导出目录
        const exportId = `${groupName}_${Date.now()}`;
        const tempDir = path.join(config.rootDir, '.tmp', 'exports', exportId);
        await fs.mkdir(tempDir, { recursive: true });
        logger?.info(`创建临时目录: ${tempDir}`);

        // 创建 group.json
        const groupInfo = {
            name: group.name,
            describe: group.describe,
            entryAgent: group.entryAgent,
            members: group.members,
            exportedAt: new Date().toISOString()
        };
        await fs.writeFile(
            path.join(tempDir, 'group.json'),
            JSON.stringify(groupInfo, null, 2),
            'utf-8'
        );
        logger?.info(`创建 group.json，组成员数: ${group.members.length}`);

        // 收集所有需要导出的技能名称
        const skillsToExport = new Set<string>();

        // 遍历并复制智能体
        const agentsDir = path.join(tempDir, 'agents');
        await fs.mkdir(agentsDir, { recursive: true });

        for (const agentName of group.members) {
            const agent = await agentManager?.getAgent(agentName);
            if (!agent) {
                logger?.warn(`智能体 ${agentName} 不存在，跳过`);
                continue;
            }

            // 复制智能体目录
            const sourceAgentDir = path.join(config.rootDir, 'agents', agentName);
            const targetAgentDir = path.join(agentsDir, agentName);

            await copyDirectory(sourceAgentDir, targetAgentDir);

            // 收集智能体使用的技能
            if (agent.skills && Array.isArray(agent.skills)) {
                agent.skills.forEach(skillName => skillsToExport.add(skillName));
            }
        }

        // 遍历并复制技能
        const skillsDir = path.join(tempDir, 'skills');
        await fs.mkdir(skillsDir, { recursive: true });

        for (const skillName of skillsToExport) {
            try {
                const skill = await skillManager?.getSkill(skillName);
                if (!skill) {
                    logger?.warn(`技能 ${skillName} 不存在，跳过`);
                    continue;
                }

                // 复制技能目录
                const sourceSkillDir = path.join(config.rootDir, 'skills', skillName);
                const targetSkillDir = path.join(skillsDir, skillName);

                await copyDirectory(sourceSkillDir, targetSkillDir);
            } catch (error) {
                logger?.warn(`复制技能 ${skillName} 失败: ${error}`);
            }
        }

        // 创建压缩包
        const zipPath = path.join(config.rootDir, '.tmp', 'exports', `${exportId}.zip`);
        logger?.info(`开始创建压缩包: ${zipPath}`);
        logger?.info(`临时目录内容将被压缩: ${tempDir}`);

        await createZipArchive(tempDir, zipPath);
        logger?.info(`压缩包创建完成`);

        // 验证zip文件是否创建成功
        const zipStats = await fs.stat(zipPath);
        logger?.info(`压缩包大小: ${zipStats.size} bytes`);

        // 清理临时目录
        await fs.rm(tempDir, { recursive: true, force: true });
        logger?.info(`临时目录已清理`);

        logger?.info(`组 ${groupName} 导出成功: ${zipPath}`);
        return zipPath;
    } catch (error) {
        logger?.error(`导出组 ${groupName} 失败:`, error);
        throw error;
    }
}

/**
 * 递归复制目录
 * @param src 源目录
 * @param dest 目标目录
 */
async function copyDirectory(src: string, dest: string): Promise<void> {
    await fs.mkdir(dest, { recursive: true });
    const entries = await fs.readdir(src, { withFileTypes: true });

    for (const entry of entries) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);

        if (entry.isDirectory()) {
            await copyDirectory(srcPath, destPath);
        } else {
            await fs.copyFile(srcPath, destPath);
        }
    }
}
