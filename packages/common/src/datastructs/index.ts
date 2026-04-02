export * from './tables';
/**
 * 工具参数信息
 */
export interface IParamInfo {
    /**
     * 参数名称
     */
    name: string;
    /**
     * 参数类型
     */
    type: 'string' | 'number' | 'boolean' | 'array' | 'object';
    /**
     * 参数描述
     */
    description: string;
    /**
     * 是否必填
     */
    required: boolean;
    /**
     * 默认值
     */
    default?: any;
    /**
     * 可选值
     */
    enum?: string[];
}


/**
 * 智能体使用模型信息
 */
export interface AgentUseModel {
    /**
     * 模型ID
     */
    id: string;
    /**
     * 温度
     */
    temperature?: number;
}
