import { ModelInfo } from "@/config/ModelInfo.js";

// 保存原始内置模型列表（用于判断是否可删除）
const builtinModelInfos: ModelInfo[] = [
    // deepseek 模型
    {
        id: 'deepseek-chat',
        companyName: 'DeepSeek',
        vendor: 'deepseek',
        modelName: 'deepseek-chat',
        description: 'DeepSeek-V3 通用对话模型，擅长通用对话、文本生成、翻译、推理等任务',
        baseUrl: 'https://api.deepseek.com',
        supports: ['text', 'image'],
        reasoning: false,
        maxContextTokenLength: 128000
    },
    {
        id: 'deepseek-reasoner',
        companyName: 'DeepSeek',
        vendor: 'deepseek',
        modelName: 'deepseek-reasoner',
        description: 'DeepSeek-R1 推理模型，在数学、代码、逻辑推理等任务上表现优异',
        baseUrl: 'https://api.deepseek.com',
        supports: ['text', 'image'],
        reasoning: true,
        maxContextTokenLength: 128000
    },
    {
        id: 'deepseek-v4-pro',
        companyName: 'DeepSeek',
        vendor: 'deepseek',
        modelName: 'deepseek-v4-pro',
        description: 'DeepSeek-V4 Pro 模型，更加强大和专业的模型，在数学、代码、逻辑推理等任务上表现优异',
        baseUrl: 'https://api.deepseek.com',
        supports: ['text', 'image'],
        reasoning: true,
        maxContextTokenLength: 1280000
    },
    // 千问模型
    {
        id: 'qwen-turbo',
        companyName: '阿里云',
        vendor: 'qwen',
        modelName: 'qwen-turbo',
        description: '通义千问 Turbo 版本，平衡性能与成本，适合大多数场景',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        supports: ['text'],
        reasoning: false,
        maxContextTokenLength: 128000
    },
    {
        id: 'qwen-plus',
        companyName: '阿里云',
        vendor: 'qwen',
        modelName: 'qwen-plus',
        description: '通义千问 Plus 版本，更强的理解和生成能力',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        supports: ['text', 'image'],
        reasoning: false,
        maxContextTokenLength: 128000
    },
    {
        id: 'qwen-max',
        companyName: '阿里云',
        vendor: 'qwen',
        modelName: 'qwen-max',
        description: '通义千问 Max 版本，最强性能，适合复杂任务',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        supports: ['text', 'image', 'document'],
        reasoning: false,
        maxContextTokenLength: 32000
    },
    {
        id: 'qwen-coder-plus',
        companyName: '阿里云',
        vendor: 'qwen',
        modelName: 'qwen-coder-plus',
        description: '通义千问代码专用模型，擅长编程、代码补全、代码解释等',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        supports: ['text'],
        reasoning: false,
        maxContextTokenLength: 128000
    },
    // kimi 模型
    {
        id: 'kimi-k2.5',
        companyName: '月之暗面',
        vendor: 'kimi',
        modelName: 'kimi-k2.5',
        description: 'Kimi K2.5 多模态模型，支持超长上下文（最高 256K），擅长长文档处理和多模态理解',
        baseUrl: 'https://api.moonshot.cn/v1',
        supports: ['text', 'image', 'document'],
        reasoning: false,
        maxContextTokenLength: 256000
    },
    {
        id: 'kimi-latest',
        companyName: '月之暗面',
        vendor: 'kimi',
        modelName: 'kimi-latest',
        description: 'Kimi 最新版本模型，始终指向最新发布的稳定版本',
        baseUrl: 'https://api.moonshot.cn/v1',
        supports: ['text', 'image', 'document'],
        reasoning: false,
        maxContextTokenLength: 256000
    }
];

// 将静态模型列表初始化为内置模型的副本
export let staticModelInfos: ModelInfo[] = [...builtinModelInfos];

/**
 * 检查是否为内置模型
 */
export function isBuiltinModel(modelId: string): boolean {
    return builtinModelInfos.some(m => m.id === modelId);
}

/**
 * 获取内置模型列表（用于初始化）
 */
export function getBuiltinModelInfos(): ModelInfo[] {
    return [...builtinModelInfos];
}

/**
 * 添加自定义模型
 */
export function addCustomModel(model: ModelInfo): void {
    // 检查是否已存在
    if (!staticModelInfos.find(m => m.id === model.id)) {
        staticModelInfos.push(model);
    }
}

/**
 * 删除自定义模型（不允许删除内置模型）
 */
export function removeCustomModel(modelId: string): boolean {
    // 不允许删除内置模型
    if (isBuiltinModel(modelId)) {
        return false;
    }

    const index = staticModelInfos.findIndex(m => m.id === modelId);
    if (index !== -1) {
        staticModelInfos.splice(index, 1);
        return true;
    }
    return false;
}

/**
 * 更新模型信息（内置模型和自定义模型都允许更新部分字段）
 */
export function updateModelInfo(modelId: string, updates: Partial<ModelInfo>): boolean {
    const index = staticModelInfos.findIndex(m => m.id === modelId);
    if (index !== -1) {
        staticModelInfos[index] = { ...staticModelInfos[index], ...updates };
        return true;
    }
    return false;
}

/**
 * 重置模型列表（完全替换）
 */
export function resetModelInfos(models: ModelInfo[]): void {
    staticModelInfos.length = 0;
    staticModelInfos.push(...models);
}

/**
 * 获取模型信息
 * @param id 模型ID
 * @returns 模型信息
 */
export function getStaticModelInfo(id : string) : ModelInfo | undefined {
    return staticModelInfos.find(model => model.id === id);
}

