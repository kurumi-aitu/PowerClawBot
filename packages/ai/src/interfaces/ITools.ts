import { IParamInfo } from "@/datastructs/param";


/**
 * 工具接口
 */
export interface ITools {
    /**
     * 工具名称
     */
    name : string;

    /**
     * 工具描述
     */
    describe : string;
    
    /**
     * 工具参数
     */
    args: IParamInfo[];

    /**
     * 工具执行方法
     * @param args 工具参数
     */
    execute(args : Map<string, any>): Promise<string>;
}




