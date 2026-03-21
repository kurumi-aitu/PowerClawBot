import { Skill } from "@/impls/tools/Skill";


export interface ISkillManager {

    /**
     * 已加载的技能
     */
    skills: Skill[];

    /**
     * 加载技能到内存
     */
    loadSkillsToMemory(): Promise<void>;

    /**
     * 加载技能
     */
    getSkill(skillName : string): Promise<Skill>;

}

