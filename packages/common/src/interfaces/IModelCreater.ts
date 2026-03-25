import { ModelInfo } from "@/config/ModelInfo";
import { IModel } from "./IModel";
import { UseModelContext } from "@/config/UseModelContext";


export interface IModelCreater {
    /**
     * 创建一个模型
     * @param modelInfo 模型信息
     * @param useModel 使用模型上下文
     */
    create(modelInfo: ModelInfo, useModel : UseModelContext) : Promise<IModel>;
}

