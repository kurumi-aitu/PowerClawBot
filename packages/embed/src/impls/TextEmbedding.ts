import { paramInject } from '@xyxandwxx/autofac';
import { ITextEmbedding, PowerClawConfig, powerClawConfigId } from '@xyxandwxx/common';


export class TextEmbedding implements ITextEmbedding {

    constructor(@paramInject(powerClawConfigId) private config: PowerClawConfig) {

    }


    embed(text: string): Promise<number[]> {

    }

    embeds(texts: string[]): Promise<number[][]> {

    }
 
}

