import { autoWired, paramInject } from '@xyxandwxx/autofac';
import { envManagerId, ILogger, IProcessEnvManager, ITextEmbedding, loggerId, IPowerClawConfig, powerClawConfigId } from '@xyxandwxx/common';
import { spawn, ChildProcess, exec } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import { promisify } from 'util';
import { EventEmitter } from 'events';
import { fileURLToPath } from 'url';

const execAsync = promisify(exec);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SOURCE_PYTHON_PATH = path.join(__dirname, '..', '..', 'python');

/**
 * JSON-RPC 请求格式
 */
interface JsonRpcRequest {
    jsonrpc: '2.0';
    method: string;
    params: Record<string, any>;
    id: number;
}

/**
 * JSON-RPC 响应格式
 */
interface JsonRpcResponse {
    jsonrpc: '2.0';
    result?: any;
    error?: {
        code: number;
        message: string;
    };
    id: number;
}

/**
 * 文本向量转换实现类
 * 通过 JSON-RPC 协议调用 Python 后端进行文本向量化
 */
export class TextEmbedding implements ITextEmbedding {
    private pythonProcess: ChildProcess | null = null;
    private requestId = 0;
    private pendingRequests = new Map<number, {
        resolve: (value: any) => void;
        reject: (error: Error) => void;
    }>();
    private buffer = '';
    private isInitialized = false;
    private initPromise: Promise<void> | null = null;
    private eventEmitter = new EventEmitter();

    /**
     * 环境变量管理器
     */
    @autoWired(envManagerId)
    private envManager : IProcessEnvManager | undefined;
    
    /**
     * 知识库目录
     */
    private knowledgeWorkspace: string;
    /**
     * Python 项目路径
     */
    private pythonProjectPath: string;

    constructor(
        @paramInject(powerClawConfigId) private config: IPowerClawConfig,
        @paramInject(loggerId) private logger: ILogger | undefined) {
        this.eventEmitter.setMaxListeners(100);
        this.knowledgeWorkspace = path.join(config.rootDir, 'knowledge');
        this.pythonProjectPath = path.join(this.knowledgeWorkspace, 'python');

        // 如果目标目录不存在，从包内拷贝 Python 项目
        if (!fs.existsSync(this.pythonProjectPath)) {
            if (fs.existsSync(SOURCE_PYTHON_PATH)) {
                fs.mkdirSync(this.knowledgeWorkspace, { recursive: true });
                fs.cpSync(SOURCE_PYTHON_PATH, this.pythonProjectPath, { recursive: true });
                this.logger?.info(`[TextEmbedding] Copied python project from ${SOURCE_PYTHON_PATH} to ${this.pythonProjectPath}`);
            } else {
                this.logger?.warn(`[TextEmbedding] Source python path not found: ${SOURCE_PYTHON_PATH}`);
            }
        }
    }

    /**
     * 初始化 Python 进程
     */
    public async initialize(): Promise<void> {
        if (this.isInitialized) {
            return;
        }

        if (this.initPromise) {
            return this.initPromise;
        }

        this.initPromise = this._doInitialize();
        return this.initPromise;
    }

    /**
     * 确保 Python 项目已被 uv 初始化
     */
    private async ensureUvInitialized(executePath: string): Promise<void> {
        const projectDir = path.dirname(executePath);

        // 检查项目是否已经被 uv 初始化
        const uvLockPath = path.join(projectDir, 'uv.lock');
        const venvPath = path.join(projectDir, '.venv');
        const pyprojectPath = path.join(projectDir, 'pyproject.toml');

        // 如果 uv.lock 或 .venv 存在，认为已经初始化
        const isInitialized = fs.existsSync(uvLockPath) || fs.existsSync(venvPath);

        if (isInitialized) {
            this.logger?.info('[TextEmbedding] UV project already initialized');
            return;
        }

        // 如果没有初始化且 envManager 可用，进行初始化
        if (!this.envManager) {
            this.logger?.warn('[TextEmbedding] UV not initialized and envManager is undefined, skipping initialization');
            return;
        }

        this.logger?.info('[TextEmbedding] Initializing UV project...');

        // 使用 envManager 拼接 uv 到环境变量
        const uvEnv = await this.envManager.joinUvPATH();

        try {
            // 检查是否存在 pyproject.toml
            if (!fs.existsSync(pyprojectPath)) {
                this.logger?.info('[TextEmbedding] No pyproject.toml found, running uv init...');
                await execAsync('uv init', {
                    cwd: projectDir,
                    env: { ...process.env,
                        PATH: uvEnv
                     }
                });
            }

            // 运行 uv sync 来初始化虚拟环境和安装依赖
            this.logger?.info('[TextEmbedding] Running uv sync...');
            const { stdout, stderr } = await execAsync('uv sync', {
                cwd: projectDir,
                env: { ...process.env,
                    PATH: uvEnv
                }
            });

            if (stdout) {
                this.logger?.info('[TextEmbedding] uv sync stdout:', stdout);
            }
            if (stderr) {
                this.logger?.warn('[TextEmbedding] uv sync stderr:', stderr);
            }

            this.logger?.info('[TextEmbedding] UV project initialized successfully');
        } catch (error: any) {
            this.logger?.error('[TextEmbedding] Failed to initialize UV project:', error.message);
            throw new Error(`UV initialization failed: ${error.message}`);
        }
    }

    private async _doInitialize(): Promise<void> {
        const ragConfig = this.config.knowledgeRagConfig;
        const executePath = path.join(this.config.rootDir, 'knowledge', 'python', 'main.py');

        if(!fs.existsSync(executePath)) {
            throw new Error('没有配置外部可执行文件或者脚本入口文件路径！');
        }

        // 检查并初始化 uv 项目
        await this.ensureUvInitialized(executePath);

        // 构建命令参数
        const spawnArgs = [
            '--embedding-mode', ragConfig.embeddingMode,
            '--model-name', ragConfig.modelName,
            '--root-dir', path.join(this.config.rootDir, 'knowledge', '.cache'),
        ];

        // this.logger?.debug(`[TextEmbedding] Spawn command : ${spawnArgs.join(' ')}}`);

        // 如果是 OpenAI 模式，添加 API Key
        if (ragConfig.embeddingMode === 'openai' && ragConfig.openaiApiKey) {
            spawnArgs.push('--api-key', ragConfig.openaiApiKey);
        }
        // this.logger?.debug(`[TextEmbedding] PATH : ${await this.envManager?.joinUvPATH()}`);
        this.pythonProcess = spawn('uv', ['run', 'python', 'main.py', ...spawnArgs], {
            stdio: ['pipe', 'pipe', 'pipe'],
            env: {
                ...process.env,
                PYTHONIOENCODING: 'utf-8',
                PATH: await this.envManager?.joinUvPATH()
            },
            cwd: path.dirname(executePath),
        });

        // 监听 stdout 数据
        if (this.pythonProcess.stdout) {
            this.pythonProcess.stdout.on('data', (data: Buffer) => {
                this.handleStdoutData(data);
            });
        }

        // 监听 stderr 错误日志（不影响主流程）
        if (this.pythonProcess.stderr) {
            this.pythonProcess.stderr.on('data', (data: Buffer) => {
                this.logger?.error('[Python stderr]:', data.toString('utf8'));
            });
        }

        // 监听进程退出
        this.pythonProcess.on('exit', (code, signal) => {
            this.logger?.error(`Python process exited with code ${code}, signal ${signal}`);
            this.cleanup();
        });

        // 监听错误
        this.pythonProcess.on('error', (error) => {
            this.logger?.error('Python process error:', error);
            this.cleanup();
        });

        // 等待进程启动（简单的延迟）
        await new Promise(resolve => setTimeout(resolve, 1000));

        this.isInitialized = true;
    }

    /**
     * 处理 stdout 数据
     */
    private handleStdoutData(data: Buffer): void {
        // 显式使用 UTF-8 解码，与 Python 端的 PYTHONIOENCODING 保持一致
        this.buffer += data.toString('utf8');

        // 按行分割并处理
        const lines = this.buffer.split('\n');
        // 保留最后一个不完整的行
        this.buffer = lines.pop() || '';

        for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine) continue;

            try {
                const response: JsonRpcResponse = JSON.parse(trimmedLine);
                this.handleResponse(response);
            } catch (error) {
                this.logger?.error('Failed to parse JSON-RPC response:', trimmedLine, error);
            }
        }
    }

    /**
     * 处理 JSON-RPC 响应
     */
    private handleResponse(response: JsonRpcResponse): void {
        const pending = this.pendingRequests.get(response.id);
        if (!pending) {
            this.logger?.warn('Received response for unknown request ID:', response.id);
            return;
        }

        this.pendingRequests.delete(response.id);

        if (response.error) {
            pending.reject(new Error(`JSON-RPC Error ${response.error.code}: ${response.error.message}`));
        } else {
            pending.resolve(response.result);
        }
    }

    /**
     * 发送 JSON-RPC 请求
     */
    private async sendRequest(method: string, params: Record<string, any>): Promise<any> {
        await this.initialize();

        if (!this.pythonProcess || !this.pythonProcess.stdin) {
            throw new Error('Python process is not available');
        }

        const id = ++this.requestId;
        const request: JsonRpcRequest = {
            jsonrpc: '2.0',
            method,
            params,
            id
        };

        return new Promise((resolve, reject) => {
            // 设置超时
            const timeout = setTimeout(() => {
                this.pendingRequests.delete(id);
                reject(new Error('Request timeout'));
            }, 30000); // 30 秒超时

            this.pendingRequests.set(id, {
                resolve: (value) => {
                    clearTimeout(timeout);
                    resolve(value);
                },
                reject: (error) => {
                    clearTimeout(timeout);
                    reject(error);
                }
            });

            // 发送请求
            const requestStr = JSON.stringify(request) + '\n';
            this.pythonProcess!.stdin!.write(requestStr, 'utf8');
        });
    }

    /**
     * 文本向量转换
     */
    async embed(text: string): Promise<number[]> {
        // 处理空字符串：返回零向量（768 维）
        if (!text || text.trim().length === 0) {
            return new Array(768).fill(0);
        }

        const result = await this.sendRequest('embed', { text });
        return result.embedding;
    }

    /**
     * 批量文本向量转换
     */
    async embeds(texts: string[]): Promise<number[][]> {
        const promises = texts.map(text => this.embed(text));
        return Promise.all(promises);
    }

    /**
     * 清理资源
     */
    private cleanup(): void {
        this.isInitialized = false;
        this.initPromise = null;

        // 拒绝所有待处理的请求
        for (const [id, pending] of this.pendingRequests.entries()) {
            pending.reject(new Error('Python process terminated'));
        }
        this.pendingRequests.clear();

        if (this.pythonProcess) {
            this.pythonProcess.kill();
            this.pythonProcess = null;
        }
    }

    /**
     * 销毁实例
     */
    destroy(): void {
        this.cleanup();
    }
}

