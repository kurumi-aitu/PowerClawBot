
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

