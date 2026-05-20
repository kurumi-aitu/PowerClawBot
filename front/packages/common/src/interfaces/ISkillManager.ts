import { IAgent } from "./IAgent.js";
import { ISkill } from "./ISkill.js";


export interface ISkillManager {

    /**
     * 已加载的技能
     */
    skills: ISkill[];

    /**
     * 加载技能到内存
     */
    loadSkillsToMemory(): Promise<void>;

    /**
     * 加载技能
     */
    getSkill(skillName : string): Promise<ISkill>;

    /**
     * 创建技能
     * @param skill 技能实例
     */
    createSkill(skill : ISkill): Promise<ISkill>;

    /**
     * 删除技能
     * @param skillName 技能名称
     */
    deleteSkill(skillName : string): Promise<void>;

    /**
     * 更新技能
     * @param skill 技能实例
     */
    updateSkill(skill : ISkill): Promise<ISkill>;
    
    /**
     * 获取所有启用的技能
     */
    getEnabledSkills(): ISkill[];

    /**
     * 禁用技能
     * @param skillName 技能名称
     */
    disableSkill(skillName: string): Promise<void>;

    /**
     * 启用技能
     * @param skillName 技能名称
     */
    enableSkill(skillName: string): Promise<void>;

    /**
     * 获取智能体技能
     * @param agent 智能体实例
     */
    getSkills(agent : IAgent) : Promise<ISkill[]>;

    /**
     * 从目录添加技能
     * @param dir 技能目录
     */
    addByDir(dir: string): Promise<void>;
}

