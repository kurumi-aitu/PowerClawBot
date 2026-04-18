

export interface ISkill {

    /**
     * 代理是否启用 (如果 undefined 则默认启用)
     */
    isEnabled? : boolean;
    
    /**
     * 是否全局技能
     */
    global : boolean;

    /**
     * 技能名称
     */
    name : string;

    /**
     * 技能描述
     */
    describe : string;
    
    /**
     * 技能提示词
     */
    prompt : string;

    /**
     * 技能根目录
     * 用于加载技能资源文件
     * 例如：/skills/mySkill/
     */
    rootDir : string;

    /**
     * 加载技能资源文件路径
     * @param path 资源路径
     */
    loadResource(path : string): Promise<string>;

    /**
     * 加载技能脚本文件路径
     * @param path 脚本路径
     */
    loadScript(path : string): Promise<string>;

    /**
     * 加载技能数据文件路径
     * @param path 数据路径
     */
    loadData(path : string): Promise<string>;
}


