import { ILogger, ISkillManager, loggerId } from "@xyxandwxx/common";
import fs from "node:fs/promises";
import path from "node:path";
import { ISkill, PowerClawConfig, powerClawConfigId } from "@xyxandwxx/common";
import { autoWired } from "@xyxandwxx/autofac";
import { Skill } from "./Skill";

export class SkillManager implements ISkillManager {

    /**
     * 技能列表
     */
    public skills: ISkill[] = [];

    /**
     * 配置项
     */
    @autoWired(powerClawConfigId)
    private config: PowerClawConfig | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger: ILogger | undefined;
    /**
     * 操作锁，用于保证线程安全
     */
    private operationLock: Promise<void> = Promise.resolve();    


    public async loadSkillsToMemory(): Promise<void> {
        try {
            const skillsDir = path.join(this.config!.rootDir, 'skills');
            
            const dirExists = await fs.access(skillsDir).then(() => true).catch(() => false);
            if (!dirExists) {
                await fs.mkdir(skillsDir, { recursive: true });
                this.logger?.info(`创建技能目录成功: ${skillsDir}`);
            }

            const entries = await fs.readdir(skillsDir, { withFileTypes: true });
            const skillDirs = entries.filter(entry => entry.isDirectory());

            for (const skillDir of skillDirs) {
                const skillPath = path.join(skillsDir, skillDir.name);
                try {
                    const skill = await Skill.create(skillPath);
                    this.skills.push(skill);
                } catch (error) {
                    this.logger?.error(`Failed to load skill from ${skillPath}:`, error);
                }
            }
        } catch (error) {
            this.logger?.error('Failed to load skills:', error);
        }
    }

    async getSkill(skillName: string): Promise<ISkill> {
        const skill = this.skills.find(s => s.name === skillName);
        if (!skill) {
            throw new Error(`Skill not found: ${skillName}`);
        }
        return skill;
    }

    async createSkill(skill: ISkill): Promise<ISkill> {
        return this.withLock(async () => {
            // 检查是否已存在同名技能
            const existingSkill = this.skills.find(s => s.name === skill.name);
            if (existingSkill) {
                throw new Error(`Skill already exists: ${skill.name}`);
            }

            // 创建技能目录
            const skillDir = path.join(this.config!.rootDir, 'skills', skill.name);
            await fs.mkdir(skillDir, { recursive: true });

            // 保存 skill.md
            const skillContent = this.generateSkillContent(skill);
            const skillMdPath = path.join(skillDir, 'skill.md');
            await fs.writeFile(skillMdPath, skillContent, 'utf-8');

            // 添加到内存
            this.skills.push(skill);
            this.logger?.info(`Skill created: ${skill.name}`);

            return skill;
        });
    }

    async deleteSkill(skillName: string): Promise<void> {
        return this.withLock(async () => {
            // 从内存中删除
            const index = this.skills.findIndex(s => s.name === skillName);
            if (index !== -1) {
                this.skills.splice(index, 1);
            }

            // 删除文件目录
            const skillDir = path.join(this.config!.rootDir, 'skills', skillName);
            try {
                await fs.rm(skillDir, { recursive: true, force: true });
                this.logger?.info(`Skill deleted: ${skillName}`);
            } catch (error) {
                // 静默处理，即使文件不存在也不报错
                this.logger?.info(`Skill deletion completed: ${skillName}`);
            }
        });
    }

    async updateSkill(skill: ISkill): Promise<ISkill> {
        return this.withLock(async () => {
            // 检查技能是否存在
            const existingIndex = this.skills.findIndex(s => s.name === skill.name);
            if (existingIndex === -1) {
                throw new Error(`Skill not found: ${skill.name}`);
            }

            // 更新文件
            const skillDir = path.join(this.config!.rootDir, 'skills', skill.name);
            const skillContent = this.generateSkillContent(skill);
            const skillMdPath = path.join(skillDir, 'skill.md');
            await fs.writeFile(skillMdPath, skillContent, 'utf-8');

            // 更新内存
            this.skills[existingIndex] = skill;
            this.logger?.info(`Skill updated: ${skill.name}`);

            return skill;
        });
    }

    /**
     * 生成技能文件内容
     */
    private generateSkillContent(skill: ISkill): string {
        return `---
name: ${skill.name}
description: ${skill.describe}
---

${skill.prompt}`;
    }

    /**
     * 使用锁执行操作，保证线程安全
     */
    private async withLock<T>(operation: () => Promise<T>): Promise<T> {
        const previousLock = this.operationLock;
        let resolveLock: () => void;
        this.operationLock = new Promise(resolve => {
            resolveLock = resolve;
        });

        try {
            await previousLock;
            return await operation();
        } finally {
            resolveLock!();
        }
    }
}
