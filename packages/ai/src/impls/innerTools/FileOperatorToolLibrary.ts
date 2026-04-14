import { ITools, IToolsLibrary, IParamInfo, IWorkflowPromptContext } from "@xyxandwxx/common";
import fs from 'node:fs/promises';
import path from 'node:path';
import { IAgentBuildMessageContext } from '@xyxandwxx/common';

/**
 * 文件操作工具
 */
class FileOperatorTool implements ITools {
    /**
     * 工具名称
     */
    public name: string;
    /**
     * 工具描述
     */
    public describe: string;
    /**
     * 工具参数
     */
    public params: IParamInfo[];
    /**
     * 工具库
     */
    public toolLibrary: IToolsLibrary;
    /**
     * 工具执行函数
     */
    private handler: (context: IAgentBuildMessageContext, args: Map<string, any>) => Promise<any>;

    constructor(
        name: string,
        describe: string,
        params: IParamInfo[],
        toolLibrary: IToolsLibrary,
        handler: (context: IAgentBuildMessageContext, args: Map<string, any>) => Promise<any>
    ) {
        this.name = name;
        this.describe = describe;
        this.params = params;
        this.toolLibrary = toolLibrary;
        this.handler = handler;
    }

    async execute(context: IAgentBuildMessageContext, args: Map<string, any>): Promise<any> {
        return this.handler(context, args);
    }
}

export class FileOperatorToolLibrary implements IToolsLibrary {
    /**
     * 工具库名称
     */
    public name: string = "fileOperatorToolLibrary";

    /**
     * 工具库描述
     */
    public describe: string = "提供文件和目录操作的工具集合";

    /**
     * 工具库中的工具列表
     */
    public tools: ITools[];

    constructor() {
        this.tools = this.initializeTools();
    }

    /**
     * 初始化工具列表
     */
    private initializeTools(): ITools[] {
        return [
            // 1. 创建文件工具
            new FileOperatorTool(
                "createFile",
                "创建文件，如果存在则覆盖，可以指定初始内容和编码",
                [
                    { name: "filePath", type: "string", description: "文件路径", required: true },
                    { name: "content", type: "string", description: "文件初始内容", required: false, default: "" },
                    { name: "encoding", type: "string", description: "文件编码", required: false, default: "utf-8", enum: ["utf-8", "ascii", "base64", "latin1"] }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const filePath = args.get("filePath");
                    const content = args.get("content") || "";
                    const encoding = args.get("encoding") || "utf-8";

                    try {
                        const dir = path.dirname(filePath);
                        await fs.mkdir(dir, { recursive: true });
                        await fs.writeFile(filePath, content, { encoding: encoding as BufferEncoding });
                        return { success: true, message: `文件创建成功: ${filePath}` };
                    } catch (error: any) {
                        return { success: false, message: `文件创建失败: ${error.message}` };
                    }
                }
            ),

            // 2. 创建目录工具
            new FileOperatorTool(
                "createDirectory",
                "创建目录，支持递归创建父目录",
                [
                    { name: "dirPath", type: "string", description: "目录路径", required: true }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const dirPath = args.get("dirPath");

                    try {
                        await fs.mkdir(dirPath, { recursive: true });
                        return { success: true, message: `目录创建成功: ${dirPath}` };
                    } catch (error: any) {
                        return { success: false, message: `目录创建失败: ${error.message}` };
                    }
                }
            ),

            // 3. 删除文件工具
            new FileOperatorTool(
                "deleteFile",
                "删除指定的文件",
                [
                    { name: "filePath", type: "string", description: "文件路径", required: true }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const filePath = args.get("filePath");

                    try {
                        await fs.unlink(filePath);
                        return { success: true, message: `文件删除成功: ${filePath}` };
                    } catch (error: any) {
                        return { success: false, message: `文件删除失败: ${error.message}` };
                    }
                }
            ),

            // 4. 删除目录工具
            new FileOperatorTool(
                "deleteDirectory",
                "删除指定的目录及其所有内容",
                [
                    { name: "dirPath", type: "string", description: "目录路径", required: true }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const dirPath = args.get("dirPath");

                    try {
                        await fs.rm(dirPath, { recursive: true, force: true });
                        return { success: true, message: `目录删除成功: ${dirPath}` };
                    } catch (error: any) {
                        return { success: false, message: `目录删除失败: ${error.message}` };
                    }
                }
            ),

            // 5. 判断路径是否存在工具
            new FileOperatorTool(
                "pathExists",
                "判断指定的文件或目录路径是否存在",
                [
                    { name: "targetPath", type: "string", description: "目标路径", required: true }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const targetPath = args.get("targetPath");

                    try {
                        await fs.access(targetPath);
                        return { exists: true, path: targetPath };
                    } catch (error) {
                        return { exists: false, path: targetPath };
                    }
                }
            ),

            // 6. 写入内容到文件工具
            new FileOperatorTool(
                "writeFile",
                "写入内容到文件，可以指定编码",
                [
                    { name: "filePath", type: "string", description: "文件路径", required: true },
                    { name: "content", type: "string", description: "要写入的内容", required: true },
                    { name: "encoding", type: "string", description: "文件编码", required: false, default: "utf-8", enum: ["utf-8", "ascii", "base64", "latin1"] }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const filePath = args.get("filePath");
                    const content = args.get("content");
                    const encoding = args.get("encoding") || "utf-8";

                    try {
                        await fs.writeFile(filePath, content, { encoding: encoding as BufferEncoding });
                        return { success: true, message: `文件写入成功: ${filePath}` };
                    } catch (error: any) {
                        return { success: false, message: `文件写入失败: ${error.message}` };
                    }
                }
            ),

            // 7. 移动文件工具
            new FileOperatorTool(
                "moveFile",
                "将文件从路径A移动到路径B",
                [
                    { name: "sourcePath", type: "string", description: "源文件路径", required: true },
                    { name: "targetPath", type: "string", description: "目标文件路径", required: true }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const sourcePath = args.get("sourcePath");
                    const targetPath = args.get("targetPath");

                    try {
                        const targetDir = path.dirname(targetPath);
                        await fs.mkdir(targetDir, { recursive: true });
                        await fs.rename(sourcePath, targetPath);
                        return { success: true, message: `文件移动成功: ${sourcePath} -> ${targetPath}` };
                    } catch (error: any) {
                        return { success: false, message: `文件移动失败: ${error.message}` };
                    }
                }
            ),

            // 8. 复制文件工具
            new FileOperatorTool(
                "copyFile",
                "将文件从路径A复制到路径B",
                [
                    { name: "sourcePath", type: "string", description: "源文件路径", required: true },
                    { name: "targetPath", type: "string", description: "目标文件路径", required: true }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const sourcePath = args.get("sourcePath");
                    const targetPath = args.get("targetPath");

                    try {
                        const targetDir = path.dirname(targetPath);
                        await fs.mkdir(targetDir, { recursive: true });
                        await fs.copyFile(sourcePath, targetPath);
                        return { success: true, message: `文件复制成功: ${sourcePath} -> ${targetPath}` };
                    } catch (error: any) {
                        return { success: false, message: `文件复制失败: ${error.message}` };
                    }
                }
            ),

            new FileOperatorTool(
                "readFile",
                "读取文件内容，可以指定编码",
                [
                    { name: "filePath", type: "string", description: "文件路径", required: true },
                    { name: "encoding", type: "string", description: "文件编码", required: false, default: "utf-8", enum: ["utf-8", "ascii", "base64", "latin1"] }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const filePath = args.get("filePath");
                    const encoding = args.get("encoding") || "utf-8";

                    const content = await fs.readFile(filePath, { encoding: encoding as BufferEncoding });
                    return { success: true, message: `文件读取成功: ${filePath}`, content };
                }
            ),
            new FileOperatorTool(
                "lsDir",
                "列出目录下的所有文件和子目录",
                [
                    { name: "dirPath", type: "string", description: "目录路径", required: true }
                ],
                this,
                async (context: IAgentBuildMessageContext, args: Map<string, any>) => {
                    const dirPath = args.get("dirPath");
                    const files = await fs.readdir(dirPath);
                    return { success: true, message: `目录 ${dirPath} 下的文件和子目录: ${files.join(', ')}`, files };
                }
            ),
        ];
    }

    /**
     * 调用工具
     * @param toolName 工具名称
     * @param args 工具参数
     */
    async call(context: IAgentBuildMessageContext, toolName: string, args: Map<string, any>): Promise<any> {
        const tool = this.tools.find(t => t.name === toolName);
        if (!tool) {
            throw new Error(`工具未找到: ${toolName}`);
        }
        return tool.execute(context, args);
    }
}

