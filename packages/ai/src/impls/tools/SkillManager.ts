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

    createSkill(skill: ISkill): Promise<ISkill> {
    }
    deleteSkill(skillName: string): Promise<void> {
    }
    updateSkill(skill: ISkill): Promise<ISkill> {
        
    }
}
