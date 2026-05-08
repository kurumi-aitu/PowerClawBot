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
import { extractZipArchive } from '../utils/archive.js';

const logger = standaloneService.get<ILogger>(loggerId);
const agentManager = standaloneService.get<IAgentManager>(agentManagerId);
const skillManager = standaloneService.get<ISkillManager>(skillManagerId);
const config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);

/**
 * 冲突信息
 */
export interface ConflictInfo {
    hasConflict: boolean;
    groupName?: string;
    groupExists?: boolean;
    conflictingAgents: string[];
    conflictingSkills: string[];
}

/**
 * 检查导入冲突
 * @param zipPath ZIP 文件路径
 * @returns 冲突信息
 */
export async function checkConflicts(zipPath: string): Promise<ConflictInfo> {
    const tempDir = path.join(config.rootDir, '.tmp', 'imports', `check_${Date.now()}`);

    try {
        // 解压到临时目录
        await extractZipArchive(zipPath, tempDir);

        // 读取 group.json
        const groupJsonPath = path.join(tempDir, 'group.json');
        const groupContent = await fs.readFile(groupJsonPath, 'utf-8');
        const groupData = JSON.parse(groupContent);

        // 检查组是否存在
        const groups = agentManager?.getGroups() || [];
        const groupExists = groups.some(g => g.name === groupData.name);

        // 检查智能体冲突
        const conflictingAgents: string[] = [];
        const agentsDir = path.join(tempDir, 'agents');
        try {
            const agentDirs = await fs.readdir(agentsDir, { withFileTypes: true });
            for (const dir of agentDirs.filter(d => d.isDirectory())) {
                const agent = await agentManager?.getAgent(dir.name);
                if (agent) {
                    conflictingAgents.push(dir.name);
                }
            }
        } catch (error) {
            // agents 目录可能不存在
        }

        // 检查技能冲突
        const conflictingSkills: string[] = [];
        const skillsDir = path.join(tempDir, 'skills');
        try {
            const skillDirs = await fs.readdir(skillsDir, { withFileTypes: true });
            for (const dir of skillDirs.filter(d => d.isDirectory())) {
                try {
                    const skill = await skillManager?.getSkill(dir.name);
                    if (skill) {
                        conflictingSkills.push(dir.name);
                    }
                } catch (error) {
                    // 技能不存在，没有冲突
                }
            }
        } catch (error) {
            // skills 目录可能不存在
        }

        const hasConflict = groupExists || conflictingAgents.length > 0 || conflictingSkills.length > 0;

        return {
            hasConflict,
            groupName: groupData.name,
            groupExists,
            conflictingAgents,
            conflictingSkills
        };
    } finally {
        // 清理临时目录
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
}

/**
 * 导入智能体组
 * @param zipPath ZIP 文件路径
 * @param overwrite 是否覆盖已存在的项
 */
export async function importGroup(zipPath: string, overwrite: boolean): Promise<void> {
    const tempDir = path.join(config.rootDir, '.tmp', 'imports', `import_${Date.now()}`);

    try {
        // 解压到临时目录
        await extractZipArchive(zipPath, tempDir);

        // 读取 group.json
        const groupJsonPath = path.join(tempDir, 'group.json');
        const groupContent = await fs.readFile(groupJsonPath, 'utf-8');
        const groupData = JSON.parse(groupContent) as AgentGroup & { exportedAt?: string };

        // 如果不覆盖，检查冲突
        if (!overwrite) {
            const conflicts = await checkConflicts(zipPath);
            if (conflicts.hasConflict) {
                throw new Error('导入冲突，请选择是否覆盖');
            }
        }

        // 导入智能体
        const agentsDir = path.join(tempDir, 'agents');
        try {
            const agentDirs = await fs.readdir(agentsDir, { withFileTypes: true });
            for (const dir of agentDirs.filter(d => d.isDirectory())) {
                const agentPath = path.join(agentsDir, dir.name);

                // 如果覆盖，先删除已存在的智能体
                if (overwrite) {
                    try {
                        await agentManager?.deleteAgent(dir.name);
                        logger?.info(`删除已存在的智能体: ${dir.name}`);
                    } catch (error) {
                        // 智能体不存在，忽略
                    }
                }

                // 添加智能体
                await agentManager?.addByDir(agentPath);
                logger?.info(`导入智能体: ${dir.name}`);
            }
        } catch (error: any) {
            if (error.code !== 'ENOENT') {
                throw error;
            }
        }

        // 导入技能
        const skillsDir = path.join(tempDir, 'skills');
        try {
            const skillDirs = await fs.readdir(skillsDir, { withFileTypes: true });
            for (const dir of skillDirs.filter(d => d.isDirectory())) {
                const skillPath = path.join(skillsDir, dir.name);

                // 如果覆盖，先删除已存在的技能
                if (overwrite) {
                    try {
                        await skillManager?.deleteSkill(dir.name);
                        logger?.info(`删除已存在的技能: ${dir.name}`);
                    } catch (error) {
                        // 技能不存在，忽略
                    }
                }

                // 添加技能
                await skillManager?.addByDir(skillPath);
                logger?.info(`导入技能: ${dir.name}`);
            }
        } catch (error: any) {
            if (error.code !== 'ENOENT') {
                throw error;
            }
        }

        // 创建或更新组
        const groups = agentManager?.getGroups() || [];
        const existingGroup = groups.find(g => g.name === groupData.name);

        if (existingGroup && overwrite) {
            // 更新组信息
            await agentManager?.updateGroup(groupData.name, {
                describe: groupData.describe,
                entryAgent: groupData.entryAgent
            });

            // 同步成员
            const currentMembers = existingGroup.members;
            const newMembers = groupData.members;

            // 移除不在新列表中的成员
            for (const member of currentMembers) {
                if (!newMembers.includes(member)) {
                    try {
                        await agentManager?.removeMemberFromGroup(groupData.name, member);
                    } catch (error) {
                        logger?.warn(`移除成员 ${member} 失败: ${error}`);
                    }
                }
            }

            // 添加新成员
            for (const member of newMembers) {
                if (!currentMembers.includes(member)) {
                    try {
                        await agentManager?.addMemberToGroup(groupData.name, member);
                    } catch (error) {
                        logger?.warn(`添加成员 ${member} 失败: ${error}`);
                    }
                }
            }

            logger?.info(`更新组: ${groupData.name}`);
        } else if (!existingGroup) {
            // 创建新组
            await agentManager?.createGroup(
                groupData.name,
                groupData.describe,
                groupData.entryAgent
            );

            // 添加成员
            for (const agentName of groupData.members) {
                try {
                    await agentManager?.addMemberToGroup(groupData.name, agentName);
                } catch (error) {
                    logger?.warn(`添加成员 ${agentName} 到组 ${groupData.name} 失败: ${error}`);
                }
            }

            logger?.info(`创建组: ${groupData.name}`);
        }

        logger?.info(`组 ${groupData.name} 导入成功`);
    } catch (error) {
        logger?.error(`导入组失败:`, error);
        throw error;
    } finally {
        // 清理临时目录
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
}
