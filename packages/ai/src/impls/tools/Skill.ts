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
    public async loadResource(path: string): Promise<string> {
        // todo 
    }
     /**
      * 加载脚本
      * @param path 脚本路径
      * @returns 脚本内容
      */
     public async loadScript(path: string): Promise<string> {
        // todo 
    }
    /**
     * 加载数据
     * @param path 数据路径
     * @returns 数据内容
     */
    public async loadData(path: string): Promise<string> {
        // todo 
    }
    
}

