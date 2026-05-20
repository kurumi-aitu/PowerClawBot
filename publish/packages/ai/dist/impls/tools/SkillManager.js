var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { loggerId } from "@xyxandwxx/common";
import fs from "node:fs/promises";
import path from "node:path";
import { powerClawConfigId } from "@xyxandwxx/common";
import { autoWired } from "@xyxandwxx/autofac";
import { Skill } from "./Skill.js";
export class SkillManager {
    /**
     * 技能列表
     */
    skills = [];
    /**
     * 禁用的技能名称列表（内存缓存）
     */
    disabledSkills = [];
    /**
     * 配置项
     */
    config;
    /**
     * 日志记录器
     */
    logger;
    /**
     * 操作锁，用于保证线程安全
     */
    operationLock = Promise.resolve();
    async loadSkillsToMemory() {
        try {
            const skillsDir = path.join(this.config.rootDir, 'skills');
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
                }
                catch (error) {
                    this.logger?.error(`Failed to load skill from ${skillPath}:`, error);
                }
            }
            // 读取 skills.json 配置文件，处理禁用的技能
            const skillsJsonPath = path.join(skillsDir, 'skills.json');
            try {
                // 检查文件是否存在，不存在则创建
                const fileExists = await fs.access(skillsJsonPath).then(() => true).catch(() => false);
                if (!fileExists) {
                    const emptyConfig = { disabledSkills: [] };
                    await fs.writeFile(skillsJsonPath, JSON.stringify(emptyConfig, null, 2), 'utf8');
                    this.logger?.info(`创建空配置文件: ${skillsJsonPath}`);
                }
                const skillsJsonContent = await fs.readFile(skillsJsonPath, 'utf8');
                const skillsConfig = JSON.parse(skillsJsonContent);
                // 缓存禁用列表到内存
                if (skillsConfig.disabledSkills && Array.isArray(skillsConfig.disabledSkills)) {
                    this.disabledSkills = [...skillsConfig.disabledSkills];
                    // 设置技能的 isEnabled 状态
                    for (const disabledSkillName of this.disabledSkills) {
                        const skill = this.skills.find(s => s.name === disabledSkillName);
                        if (skill) {
                            skill.isEnabled = false;
                            this.logger?.info(`Skill ${disabledSkillName} 已被禁用`);
                        }
                    }
                }
                else {
                    this.disabledSkills = [];
                }
            }
            catch (error) {
                // 如果文件不存在或解析失败，不影响加载流程
                this.logger?.info(`未找到或无法解析 skills.json: ${error}`);
                this.disabledSkills = [];
            }
        }
        catch (error) {
            this.logger?.error('Failed to load skills:', error);
        }
    }
    async getSkill(skillName) {
        const skill = this.skills.find(s => s.name === skillName);
        if (!skill) {
            throw new Error(`Skill not found: ${skillName}`);
        }
        return skill;
    }
    getEnabledSkills() {
        return this.skills.filter(skill => skill.isEnabled);
    }
    async createSkill(skill) {
        return this.withLock(async () => {
            // 检查是否已存在同名技能
            const existingSkill = this.skills.find(s => s.name === skill.name);
            if (existingSkill) {
                throw new Error(`Skill already exists: ${skill.name}`);
            }
            // 创建技能目录
            const skillDir = path.join(this.config.rootDir, 'skills', skill.name);
            await fs.mkdir(skillDir, { recursive: true });
            // 保存 skill.md（兼容 Linux 大小写敏感）
            const skillContent = this.generateSkillContent(skill);
            const skillMdPath = path.join(skillDir, 'SKILL.md');
            await fs.writeFile(skillMdPath, skillContent, 'utf-8');
            skill.rootDir = skillDir;
            // 创建技能
            skill = await Skill.create(skillDir);
            // 添加到内存
            this.skills.push(skill);
            this.logger?.info(`Skill created: ${skill.name}`);
            return skill;
        });
    }
    async deleteSkill(skillName) {
        return this.withLock(async () => {
            // 从内存中删除
            const index = this.skills.findIndex(s => s.name === skillName);
            if (index !== -1) {
                this.skills.splice(index, 1);
            }
            // 删除文件目录
            const skillDir = path.join(this.config.rootDir, 'skills', skillName);
            try {
                await fs.rm(skillDir, { recursive: true, force: true });
                this.logger?.info(`Skill deleted: ${skillName}`);
            }
            catch (error) {
                // 静默处理，即使文件不存在也不报错
                this.logger?.info(`Skill deletion completed: ${skillName}`);
            }
        });
    }
    async updateSkill(skill) {
        return this.withLock(async () => {
            // 检查技能是否存在
            const existingIndex = this.skills.findIndex(s => s.name === skill.name);
            if (existingIndex === -1) {
                throw new Error(`Skill not found: ${skill.name}`);
            }
            // 更新文件
            const skillDir = path.join(this.config.rootDir, 'skills', skill.name);
            const skillContent = this.generateSkillContent(skill);
            const skillMdPath = path.join(skillDir, 'skill.md');
            await fs.writeFile(skillMdPath, skillContent, 'utf-8');
            // 更新内存中的对象属性，而不是直接替换对象
            const existingSkill = this.skills[existingIndex];
            existingSkill.describe = skill.describe;
            existingSkill.prompt = skill.prompt;
            if (skill.isEnabled !== undefined) {
                existingSkill.isEnabled = skill.isEnabled;
            }
            this.logger?.info(`Skill updated: ${skill.name}`);
            return existingSkill;
        });
    }
    /**
     * 查找第一个存在的文件
     * @param skillDir 技能目录
     * @param fileNames 文件名数组
     * @returns 第一个找到的文件完整路径，如果都不存在则返回第一个文件名的路径
     */
    static async findFirstExistingFile(skillDir, fileNames) {
        for (const fileName of fileNames) {
            const filePath = path.join(skillDir, fileName);
            const exists = await fs.access(filePath).then(() => true).catch(() => false);
            if (exists) {
                return filePath;
            }
        }
        // 如果都不存在，返回第一个文件名的路径
        return path.join(skillDir, fileNames[0]);
    }
    /**
     * 生成技能文件内容
     */
    generateSkillContent(skill) {
        return `---
name: ${skill.name}
description: ${skill.describe}
---

${skill.prompt}`;
    }
    /**
     * 修改技能状态
     * @param skillName 技能名称
     * @param isEnabled 是否启用
     * @returns
     */
    modifyState(skillName, isEnabled) {
        return this.withLock(async () => {
            // 查找技能
            const skill = this.skills.find(s => s.name === skillName);
            if (!skill) {
                throw new Error(`Skill not found: ${skillName}`);
            }
            // 设置技能状态
            skill.isEnabled = isEnabled;
            // 更新内存缓存的禁用列表
            if (isEnabled) {
                // 启用：从禁用列表中移除
                const index = this.disabledSkills.indexOf(skillName);
                if (index > -1) {
                    this.disabledSkills.splice(index, 1);
                }
            }
            else {
                // 禁用：添加到禁用列表（去重）
                if (!this.disabledSkills.includes(skillName)) {
                    this.disabledSkills.push(skillName);
                }
            }
            // 更新配置文件
            const skillsDir = path.join(this.config.rootDir, 'skills');
            const skillsJsonPath = path.join(skillsDir, 'skills.json');
            // 使用内存中的禁用列表更新配置文件
            const skillsConfig = {
                disabledSkills: this.disabledSkills
            };
            // 写回文件
            await fs.writeFile(skillsJsonPath, JSON.stringify(skillsConfig, null, 2), 'utf8');
            this.logger?.info(`Skill ${skillName} 已被${isEnabled ? '启用' : '禁用'}并更新配置文件`);
        });
    }
    async disableSkill(skillName) {
        return this.modifyState(skillName, false);
    }
    async enableSkill(skillName) {
        return this.modifyState(skillName, true);
    }
    /**
     * 获取智能体的技能
     * @param agent 智能体
     * @returns 技能列表或空数组
     */
    async getSkills(agent) {
        // 如果允许调用所有技能，返回所有启用的技能
        if (agent.allowAllSkills) {
            return this.getEnabledSkills();
        }
        // 如果没有配置技能列表，返回空数组
        if (!agent.skills) {
            return [];
        }
        const skills = [];
        await Promise.all(agent.skills.map(async (skillName) => {
            const skill = await this.getSkill(skillName);
            if (skill) {
                skills.push(skill);
            }
        }));
        return skills;
    }
    /**
     * 使用锁执行操作，保证线程安全
     */
    async withLock(operation) {
        const previousLock = this.operationLock;
        let resolveLock;
        this.operationLock = new Promise(resolve => {
            resolveLock = resolve;
        });
        try {
            await previousLock;
            return await operation();
        }
        finally {
            resolveLock();
        }
    }
    /**
     * 从目录添加技能
     * @param dir 技能目录
     */
    async addByDir(dir) {
        return this.withLock(async () => {
            // 读取技能名称（目录名）
            const skillName = path.basename(dir);
            this.logger?.info(`[SkillManager] addByDir called with dir: ${dir}, skillName: ${skillName}`);
            // 检查是否存在同名技能
            const existingSkill = this.skills.find(s => s.name === skillName);
            if (existingSkill) {
                this.logger?.warn(`[SkillManager] Skill already exists: ${skillName}`);
                throw new Error(`技能 ${skillName} 已存在`);
            }
            // 目标目录
            const skillsDir = path.join(this.config.rootDir, 'skills');
            const targetDir = path.join(skillsDir, skillName);
            this.logger?.info(`[SkillManager] Copying from ${dir} to ${targetDir}`);
            // 复制目录
            await this.copyDirectory(dir, targetDir);
            this.logger?.info(`[SkillManager] Copy completed to ${targetDir}`);
            // 加载技能到内存
            const skill = await Skill.create(targetDir);
            this.logger?.info(`[SkillManager] Skill created from dir, name: ${skill.name}, describe: ${skill.describe}`);
            this.skills.push(skill);
            this.logger?.info(`[SkillManager] Skill added from directory: ${skillName} (actual name: ${skill.name})`);
        });
    }
    /**
     * 递归复制目录
     * @param src 源目录
     * @param dest 目标目录
     */
    async copyDirectory(src, dest) {
        // 创建目标目录
        await fs.mkdir(dest, { recursive: true });
        // 读取源目录内容
        const entries = await fs.readdir(src, { withFileTypes: true });
        // 复制每个文件/目录
        for (const entry of entries) {
            const srcPath = path.join(src, entry.name);
            const destPath = path.join(dest, entry.name);
            if (entry.isDirectory()) {
                // 递归复制子目录
                await this.copyDirectory(srcPath, destPath);
            }
            else {
                // 复制文件
                await fs.copyFile(srcPath, destPath);
            }
        }
    }
}
__decorate([
    autoWired(powerClawConfigId),
    __metadata("design:type", Object)
], SkillManager.prototype, "config", void 0);
__decorate([
    autoWired(loggerId),
    __metadata("design:type", Object)
], SkillManager.prototype, "logger", void 0);
