import { IEmbeddings } from "@/interfaces/IEmbeddings";
import { KnowledgeRagConfig } from "@xyxandwxx/common/src/config/KnowledgeRagConfig";
import { spawn, ChildProcess } from "child_process";

interface JsonRpcRequest {
    jsonrpc: "2.0";
    method: string;
    params: any;
    id: number;
}

interface JsonRpcResponse {
    jsonrpc: "2.0";
    result?: any;
    error?: {
        code: number;
        message: string;
    };
    id: number;
}

export class LocalPythonStdioEmbeddingsQuery implements IEmbeddings {
    /**
     * 子进程实例
     */
    private childProcess: ChildProcess;
    /**
     * 当前请求ID
     */
    private requestId: number = 0;
    /**
     * 待处理请求队列
     */
    private pendingRequests: Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }> = new Map();
    /**
     * 是否已初始化
     */
    private isReady: boolean = false;
    /**
     * 响应缓冲区
     */
    private responseBuffer: string = "";

    constructor(
        private readonly config: KnowledgeRagConfig,
    ) {
        if (!this.config.stdioConfig) {
            throw new Error("stdioConfig is required for LocalPythonStdioEmbeddingsQuery");
        }

        const { runAs, args, executePath } = this.config.stdioConfig;
        const commandArgs = [
            ...args,
            "--embedding-mode", this.config.embeddingMode,
            "--model-name", this.config.modelName
        ];

        this.childProcess = spawn(executePath || '', commandArgs, {
            stdio: ['pipe', 'pipe', 'pipe'],
            env: {
                ...process.env,
                PATH: this.config.stdioConfig.PATH || ""
            },
            shell: true
        });

        if (!this.childProcess.stdout || !this.childProcess.stdin) {
            throw new Error("Failed to create child process with proper stdio");
        }

        this.childProcess.stdout.setEncoding('utf8');
        this.childProcess.stdout.on('data', (data: string) => {
            this.handleResponse(data);
        });

        this.childProcess.stderr!.on('data', (data: string) => {
            console.error(`Python stderr: ${data}`);
        });

        this.childProcess.on('error', (error) => {
            console.error(`Python process error: ${error.message}`);
            this.rejectAllPendingRequests(error);
        });

        this.childProcess.on('exit', (code) => {
            console.log(`Python process exited with code ${code}`);
            this.isReady = false;
            this.rejectAllPendingRequests(new Error(`Python process exited with code ${code}`));
        });

        this.isReady = true;
    }


    private handleResponse(data: string): void {
        this.responseBuffer += data;
        const lines = this.responseBuffer.split('\n');
        this.responseBuffer = lines.pop() || "";

        for (const line of lines) {
            if (!line.trim()) continue;
            try {
                const response: JsonRpcResponse = JSON.parse(line);
                const pending = this.pendingRequests.get(response.id);
                if (pending) {
                    this.pendingRequests.delete(response.id);
                    if (response.error) {
                        pending.reject(new Error(response.error.message));
                    } else {
                        pending.resolve(response.result);
                    }
                }
            } catch (error) {
                console.error(`Failed to parse response: ${line}`, error);
            }
        }
    }

    private async sendRequest(method: string, params: any): Promise<any> {
        if (!this.childProcess || !this.childProcess.stdin || !this.isReady) {
            throw new Error("Python process is not ready");
        }

        const requestId = ++this.requestId;
        const request: JsonRpcRequest = {
            jsonrpc: "2.0",
            method,
            params,
            id: requestId
        };

        return new Promise((resolve, reject) => {
            this.pendingRequests.set(requestId, { resolve, reject });
            
            try {
                this.childProcess.stdin!.write(JSON.stringify(request) + '\n');
            } catch (error) {
                this.pendingRequests.delete(requestId);
                reject(error);
            }
        });
    }

    private rejectAllPendingRequests(error: Error): void {
        for (const [_, pending] of this.pendingRequests) {
            pending.reject(error);
        }
        this.pendingRequests.clear();
    }

    async embedQuery(query: string): Promise<number[]> {
        const result = await this.sendRequest("embed", { text: query });
        return result.embedding;
    }

    async embedDocuments(documents: string[]): Promise<number[][]> {
        const embeddings: number[][] = [];
        for (const doc of documents) {
            const embedding = await this.embedQuery(doc);
            embeddings.push(embedding);
        }
        return embeddings;
    }

    async dispose(): Promise<void> {
        if (this.childProcess) {
            this.childProcess.kill();
            this.isReady = false;
        }
    }
}

