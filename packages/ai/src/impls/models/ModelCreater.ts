import { ModelInfo, UseModelContext } from "@/common/src";
import { IModel } from "@/common/src/interfaces/IModel";
import { IModelCreater } from "@/common/src/interfaces/IModelCreater";


export class ModelCreater implements IModelCreater {
    
    async create(modelInfo: ModelInfo, useModel : UseModelContext) : Promise<IModel> {
        
        
    }
}

