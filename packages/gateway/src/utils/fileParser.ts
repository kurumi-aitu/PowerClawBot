import * as fs from 'fs/promises';
import * as path from 'path';

/**
 * 文件解析工具
 */
export class FileParser {
    /**
     * 解析文本文件（.txt, .md）
     * @param filePath - 文件路径
     * @returns 文件内容
     */
    static async parseTextFile(filePath: string): Promise<string> {
        try {
            const content = await fs.readFile(filePath, 'utf-8');
            return content;
        } catch (error: any) {
            throw new Error(`Failed to read text file: ${error.message}`);
        }
    }

    /**
     * 解析 PDF 文件
     * @param filePath - 文件路径
     * @returns 提取的文本内容
     */
    static async parsePdfFile(filePath: string): Promise<string> {
        try {
            // Dynamic import to handle pdf-parse's module structure
            const pdfParseModule = await import('pdf-parse');
            const pdfParse = (pdfParseModule as any).default || pdfParseModule;
            const dataBuffer = await fs.readFile(filePath);
            const data = await pdfParse(dataBuffer);
            return data.text;
        } catch (error: any) {
            throw new Error(`Failed to parse PDF file: ${error.message}`);
        }
    }

    /**
     * 解析 JSON 文件（批量导入格式）
     * @param filePath - 文件路径
     * @returns 解析后的 JSON 数组
     */
    static async parseJsonFile(filePath: string): Promise<any[]> {
        try {
            const content = await fs.readFile(filePath, 'utf-8');
            const data = JSON.parse(content);

            // 验证是否为数组
            if (!Array.isArray(data)) {
                throw new Error('JSON file must contain an array');
            }

            return data;
        } catch (error: any) {
            throw new Error(`Failed to parse JSON file: ${error.message}`);
        }
    }

    /**
     * 根据文件扩展名解析文件
     * @param filePath - 文件路径
     * @returns 解析后的内容
     */
    static async parseFile(filePath: string): Promise<string | any[]> {
        const ext = path.extname(filePath).toLowerCase();

        switch (ext) {
            case '.txt':
            case '.md':
                return await this.parseTextFile(filePath);

            case '.pdf':
                return await this.parsePdfFile(filePath);

            case '.json':
                return await this.parseJsonFile(filePath);

            default:
                throw new Error(`Unsupported file type: ${ext}`);
        }
    }

    /**
     * 验证文件大小（默认最大 10MB）
     * @param filePath - 文件路径
     * @param maxSizeMB - 最大文件大小（MB）
     * @returns 是否符合大小限制
     */
    static async validateFileSize(filePath: string, maxSizeMB: number = 10): Promise<boolean> {
        try {
            const stats = await fs.stat(filePath);
            const fileSizeMB = stats.size / (1024 * 1024);
            return fileSizeMB <= maxSizeMB;
        } catch (error: any) {
            throw new Error(`Failed to check file size: ${error.message}`);
        }
    }

    /**
     * 支持的文件扩展名列表
     */
    static readonly SUPPORTED_EXTENSIONS = ['.txt', '.md', '.pdf', '.json'];

    /**
     * 检查文件扩展名是否支持
     * @param filename - 文件名
     * @returns 是否支持
     */
    static isSupportedFile(filename: string): boolean {
        const ext = path.extname(filename).toLowerCase();
        return this.SUPPORTED_EXTENSIONS.includes(ext);
    }
}
