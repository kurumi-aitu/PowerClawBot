// 模型能力 text,image,document
export type ModelAbility = 'text' | 'image' | 'document';

/**
 * 模型信息
 */
export interface ModelInfo {
    /**
     * 模型ID
     */
    id : string;

    /**
     * 公司名称
     */
    companyName : string;

    /**
     * 供应商
     */
    vendor : string;

    /**
     * 模型名称
     */
    modelName : string;

    /**
     * 模型描述
     */
    description : string;
    
    /**
     * 模型基础URL
     */
    baseUrl : string;

    /**
     * 模型支持的能力
     */
    supports : ModelAbility[];

    /**
     * 模型是否支持推理
     */
    reasoning : boolean;

    /**
     * 模型最大令牌数
     */
    maxContextTokenLength : number;
}