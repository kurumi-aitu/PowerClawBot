import { IProcessEnvManager } from "@xyxandwxx/common";

export class EnvManagerToolLibrary implements IToolLibrary {
    

    constructor(private envManager : IProcessEnvManager) {

    }
}

