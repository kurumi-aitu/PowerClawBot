import { ISkill } from "@xyxandwxx/common";
import fs from "node:fs/promises";
import path from "node:path";
import { SkillManager } from "./SkillManager.js";


export class Skill implements ISkill {
    /**
     * 是否全局技能
     */
    public global : boolean = true;

    /**
     * 技能名称
     */
    public name : string;
    /**
     * 技能描述
     */
    public describe : string;
    /**
     * 技能提示词
     */
    public prompt : string;
    /**
     * 是否启用
     */
    public isEnabled: boolean = true;
    /**
     * 技能基础目录
     */
    private baseDir: string;

    /**
     * 构造函数
     * @param baseDir 技能基础目录
     */
    private constructor(baseDir : string) {
        this.baseDir = baseDir;
        this.name = '';
        this.describe = '';
        this.prompt = '';
    }

    /**
     * 创建技能
     * @param baseDir 技能基础目录
     */
    public static async create(baseDir: string): Promise<ISkill> {
        const skill = new Skill(baseDir);
        await skill.loadSkillInfo();
        return skill;
    }

    /**
     * 加载技能信息
     */
    private async loadSkillInfo(): Promise<void> {
        const skillMdPath = await SkillManager.findFirstExistingFile(this.baseDir, ['skill.md', 'SKILL.md', 'SKILL.MD', 'skill.MD']);
        const content = await fs.readFile(skillMdPath, 'utf-8');
        this.parseSkillContent(content);
        if(!this.name && !this.describe) {
            throw new Error('技能名称和描述不能为空');
        }
        if(!this.name) {
            this.name = path.basename(this.baseDir);
        }
    }

    private parseSkillContent(content: string): void {
        const frontMatterRegex = /^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/;
        const match = content.match(frontMatterRegex);
        
        if (match) {
            const yamlContent = match[1];
            const promptContent = match[2];
            
            const nameMatch = yamlContent.match(/^name:\s*(.+)$/m);
            const descriptionMatch = yamlContent.match(/^description:\s*(.+)$/m);
            
            this.name = nameMatch ? nameMatch[1].trim() : '';
            this.describe = descriptionMatch ? descriptionMatch[1].trim() : '';
            this.prompt = promptContent.trim();
        }
    }

    /**
     * 加载资源
     * @param path 资源路径
     * @returns 资源内容
     */
    public async loadResource(resourcePath: string): Promise<string> {
        return await this.loadFileWithFallback(resourcePath, 'resources');
    }
     /**
      * 加载脚本
      * @param path 脚本路径
      * @returns 脚本内容
      */
     public async loadScript(scriptPath: string): Promise<string> {
        return await this.loadFileWithFallback(scriptPath, 'scripts');
    }
    /**
     * 加载数据
     * @param path 数据路径
     * @returns 数据内容
     */
    public async loadData(dataPath: string): Promise<string> {
        return await this.loadFileWithFallback(dataPath, 'datas');
    }

    /**
     * 按照优先级加载文件
     * @param filePath 文件路径
     * @param subDir 子目录名称
     * @returns 文件内容
     */
    private async loadFileWithFallback(filePath: string, subDir: string): Promise<string> {
        const candidatePaths = [
            // 1. 尝试使用绝对路径
            filePath,
            // 2. 尝试使用 this.baseDir / path 相对路径
            path.join(this.baseDir, filePath),
            // 3. 尝试 this.baseDir / subDir / path
            path.join(this.baseDir, subDir, filePath)
        ];

        for (const candidatePath of candidatePaths) {
            try {
                const content = await fs.readFile(candidatePath, 'utf-8');
                return content;
            } catch (error) {
                // 文件不存在或无法读取，继续尝试下一个路径
                continue;
            }
        }

        throw new Error(`无法找到文件: ${filePath}，已尝试路径: ${candidatePaths.join(', ')}`);
    }
    
}

