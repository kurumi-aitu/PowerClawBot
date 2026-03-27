import { autoWired } from "@xyxandwxx/autofac";
import { ILogger, IProcessEnvManager, loggerId, PowerClawConfig, powerClawConfigId } from "@xyxandwxx/common";
import path from "node:path";
import { PythonVersionManager } from "@xyxandwxx/python-manager";
import { NodeManager, NVMConfig } from "@xyxandwxx/node-manager";



export class EnvManager implements IProcessEnvManager {

    /**
     * 环境配置
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;
    /**
     * Python版本管理器
     */
    private pythonManager : PythonVersionManager | undefined;
    /**
     * Node版本管理器
     */
    private nodeManager : NodeManager | undefined;

    /**
     * 初始化环境管理器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;

    /**
     * 默认Python版本
     */
    private defaultPythonVersion : string | undefined;

    /**
     * 默认Node版本
     */
    private defaultNodeVersion : string | undefined;
    
    /**
     * 初始化环境管理器
     */
    private async init() : Promise<void> {
        if (!this.config) {
            throw new Error('PowerClawConfig is not initialized');
        }
        this.logger?.debug('EnvManager initialized with config:', this.config);

        const envDir = path.join(this.config!.rootDir, 'envs');

        if(!this.pythonManager) {
            this.pythonManager = new PythonVersionManager(path.join(envDir, 'python'));
            await this.pythonManager.init();
            this.defaultPythonVersion = await this.pythonManager.installLatestLTS();
        }
        if(!this.nodeManager) {
            const nvmConfig : NVMConfig = {
                rootDir: path.join(envDir, 'node'),
            };
            this.nodeManager = new NodeManager(nvmConfig);
            await this.nodeManager.initialize();
            this.defaultNodeVersion = await this.nodeManager.installDefault();
        }
    }


    async runPythonCommand(command: string, version?: string): Promise<string> {
        await this.init();
        if(!version) {
            version = this.defaultPythonVersion;
        }
        if(!version) {
            version = await this.pythonManager!.installLatestLTS();
        }
        await this.pythonManager!.installPythonVersion(version);
    }
    runNodeCommand(command: string, version?: string): Promise<string> {

    }
    runShellCommand(command: string, shell?: string): Promise<string> {

    }
   
}

