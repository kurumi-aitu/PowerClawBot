import path from "path";
import { UseModelContext } from "./UseModelContext";
import fs from "fs";
import os from "os";
import { KnowledgeRagConfig } from "./KnowledgeRagConfig";

export class PowerClawConfig {
    
    /**
     * 根目录
     */
    public rootDir : string;

    /**
     * 技能目录
     */
    public skillDir : string = './skills';

    /**
     * 工具目录
     */
    public toolsDir : string = './tools';

    /**
     * 代理目录
     */
    public agentDir : string = './agents';

    /**
     * 模型上下文
     */
    public useModelContext : UseModelContext = {
        useModels: [],
        temperature: 1.1,
    };

    /**
     * 知识检索配置
     */
    public knowledgeRagConfig : KnowledgeRagConfig = {
        chromaUrl: 'http://localhost:8000',
        embeddingMode: 'openai',
        modelName: 'text-embedding-ada-002',
        openaiApiKey: '',
    };

    /**
     * 构造函数
     */
    constructor(configPath : string | undefined) {
        this.loadConfig(configPath);
        // @ts-ignore
        if(this.rootDir === undefined) {
            this.rootDir = this.getHomeDir();
        }
        this.skillDir = path.join(this.rootDir, "skills");
        this.toolsDir = path.join(this.rootDir, "tools");
        this.agentDir = path.join(this.rootDir, "agents");
    }

    /**
     * 加载配置文件
     * @param configPath 配置文件路径
     */
    private loadConfig(configPath : string | undefined) {
        if(configPath && fs.existsSync(configPath)) {
            const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            this.rootDir = config.rootDir;
            this.useModelContext = config.useModelContext;
        } else {
            this.rootDir = this.getHomeDir();
        }
    }

    /**
     * 获取用户主目录
     * @returns 用户主目录
     */
    private getHomeDir() : string {
        const platform = process.platform;
        if (platform === 'win32') {
            return path.join(os.homedir(), 'AppData', 'Roaming', '.xyxandwxx');
        } else if (platform === 'darwin') {
            return path.join(os.homedir(), 'Library', 'Application Support', '.xyxandwxx');
        } else {
            return path.join(os.homedir(), '.xyxandwxx');
        }        
    }
}

