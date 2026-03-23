import { ISkillManager } from "@/common/src/interfaces/ISkillManager";
import { Skill } from "./Skill";
import fs from "node:fs/promises";
import path from "node:path";
import { autoWired, paramInject } from "@dfjs/auto-ioc";
import { Config } from "@/config";
import { configId } from '../../../../workflow-services/src/configs/index';

export class SkillManager implements ISkillManager {
    /**
     * 技能列表
     */
    public skills: Skill[] = [];

    /**
     * 配置项
     */
    @autoWired(configId)
    private config: Config | undefined;


    public async loadSkillsToMemory(): Promise<void> {
        try {
            const dirExists = await fs.access(this.config!.skillDir).then(() => true).catch(() => false);
            if (!dirExists) {
                console.warn(`Skills directory does not exist: ${this.config!.skillDir}`);
                return;
            }

            const entries = await fs.readdir(this.config!.skillDir, { withFileTypes: true });
            const skillDirs = entries.filter(entry => entry.isDirectory());

            for (const skillDir of skillDirs) {
                const skillPath = path.join(this.config!.skillDir, skillDir.name);
                try {
                    const skill = await Skill.create(skillPath);
                    this.skills.push(skill);
                } catch (error) {
                    console.error(`Failed to load skill from ${skillPath}:`, error);
                }
            }
        } catch (error) {
            console.error('Failed to load skills:', error);
        }
    }

    async getSkill(skillName: string): Promise<Skill> {
        const skill = this.skills.find(s => s.name === skillName);
        if (!skill) {
            throw new Error(`Skill not found: ${skillName}`);
        }
        return skill;
    }
}
