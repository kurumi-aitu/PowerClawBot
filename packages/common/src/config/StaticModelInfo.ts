import { ModelInfo } from "@/config/ModelInfo";

export const staticModelInfos : ModelInfo[] = [
    // deepseek 模型
    {
        id: 'deepseek-chat',
        companyName: 'DeepSeek',
        vendor: 'deepseek',
        modelName: 'deepseek-chat',
        description: 'DeepSeek-V3 通用对话模型，擅长通用对话、文本生成、翻译、推理等任务',
        baseUrl: 'https://api.deepseek.com',
        supports: ['text'],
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
        supports: ['text'],
        reasoning: true,
        maxContextTokenLength: 128000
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
]


/**
 * 获取模型信息
 * @param id 模型ID
 * @returns 模型信息
 */
export function getStaticModelInfo(id : string) : ModelInfo | undefined {
    return staticModelInfos.find(model => model.id === id);
}

