import { promises as fs } from 'fs';
import path from 'path';
import { supportedImportFileExtensions } from '@xyxandwxx/common';

/**
 * 支持的文件类型
 * 基于 supportedImportFileExtensions 定义
 */
export type SupportedFileType =
    | typeof supportedImportFileExtensions[number]
    | 'unknown';

/**
 * 根据文件路径或URL获取文件扩展名
 * @param filePath 文件路径或URL
 * @returns 小写的文件扩展名（不含点号）
 */
export function getFileExtension(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase().replace('.', '');
    return ext;
}

/**
 * 根据文件路径或URL判断文件类型
 * @param filePath 文件路径或URL
 * @returns 文件类型
 */
export function detectFileType(filePath: string): SupportedFileType {
    const ext = getFileExtension(filePath);

    // 特殊处理 markdown 的多种扩展名
    if (ext === 'markdown') {
        return 'md';
    }

    // 检查是否在支持的扩展名列表中
    if (supportedImportFileExtensions.includes(ext as any)) {
        return ext as SupportedFileType;
    }

    return 'unknown';
}

/**
 * 从Buffer中提取PDF文本内容
 * @param buffer PDF文件Buffer
 * @returns 提取的文本内容
 */
async function extractPdfContent(buffer: Buffer): Promise<string> {
    try {
        // 动态导入 pdf-parse 以避免在不需要时加载
        const pdfParse = await import('pdf-parse');
        const result = await pdfParse.default(buffer);
        return result.text || '';
    } catch (error) {
        throw new Error(`Failed to parse PDF: ${error}`);
    }
}

/**
 * 从Buffer中提取DOCX文本内容
 * @param buffer DOCX文件Buffer
 * @returns 提取的文本内容
 */
async function extractDocxContent(buffer: Buffer): Promise<string> {
    try {
        // 动态导入 mammoth 以避免在不需要时加载
        const mammoth = await import('mammoth');
        const result = await mammoth.extractRawText({ buffer });
        return result.value || '';
    } catch (error) {
        throw new Error(`Failed to parse DOCX: ${error}`);
    }
}

/**
 * 从Buffer中提取DOC文本内容
 * @param buffer DOC文件Buffer
 * @returns 提取的文本内容
 */
async function extractDocContent(buffer: Buffer): Promise<string> {
    // DOC格式是二进制格式，使用mammoth尝试转换
    // 如果失败，提示用户转换为DOCX
    try {
        const mammoth = await import('mammoth');
        const result = await mammoth.extractRawText({ buffer });
        return result.value || '';
    } catch (error) {
        throw new Error(
            `Failed to parse DOC file. ` +
            `Old .doc format is not fully supported. ` +
            `Please convert to .docx format: ${error}`
        );
    }
}

/**
 * 从Buffer中提取Excel文本内容
 * @param buffer Excel文件Buffer
 * @returns 提取的文本内容
 */
async function extractExcelContent(buffer: Buffer): Promise<string> {
    try {
        // 动态导入 xlsx 以避免在不需要时加载
        const XLSX = await import('xlsx');
        const workbook = XLSX.read(buffer, { type: 'buffer' });

        // 提取所有工作表的内容
        const sheets: string[] = [];

        for (const sheetName of workbook.SheetNames) {
            const worksheet = workbook.Sheets[sheetName];
            // 将工作表转换为CSV格式的文本
            const csvData = XLSX.utils.sheet_to_csv(worksheet);
            if (csvData.trim()) {
                sheets.push(`=== Sheet: ${sheetName} ===\n${csvData}`);
            }
        }

        return sheets.join('\n\n');
    } catch (error) {
        throw new Error(`Failed to parse Excel file: ${error}`);
    }
}

/**
 * 从Buffer中提取纯文本内容
 * @param buffer 文本文件Buffer
 * @returns UTF-8编码的文本内容
 */
async function extractTextContent(buffer: Buffer): Promise<string> {
    return buffer.toString('utf-8');
}

/**
 * 根据文件类型提取内容
 * @param filePath 文件路径
 * @param fileType 文件类型
 * @returns 提取的文本内容
 */
async function extractContentByType(
    filePath: string,
    fileType: SupportedFileType
): Promise<string> {
    // 对于文本文件，直接读取
    if (fileType === 'txt' || fileType === 'md') {
        return fs.readFile(filePath, 'utf-8');
    }

    // 对于二进制文件，读取为Buffer再处理
    const buffer = await fs.readFile(filePath);

    switch (fileType) {
        case 'pdf':
            return extractPdfContent(buffer);
        case 'docx':
            return extractDocxContent(buffer);
        case 'doc':
            return extractDocContent(buffer);
        case 'xls':
        case 'xlsx':
            return extractExcelContent(buffer);
        default:
            // 未知类型尝试作为文本读取
            return buffer.toString('utf-8');
    }
}

/**
 * 从URL获取文件内容并提取文本
 * @param url 文件URL
 * @param fileType 文件类型（可选，如果不提供则自动检测）
 * @returns 提取的文本内容
 */
export async function extractContentFromUrl(
    url: string,
    fileType?: SupportedFileType
): Promise<string> {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    // 尝试从Content-Type或URL检测文件类型
    let detectedType = fileType;
    if (!detectedType) {
        const contentType = response.headers.get('content-type') || '';
        detectedType = detectFileTypeFromMimeType(contentType) || detectFileType(url);
    }

    // 对于文本文件，直接获取文本
    if (detectedType === 'txt' || detectedType === 'md' || detectedType === 'unknown') {
        const text = await response.text();
        return text;
    }

    // 对于二进制文件，获取ArrayBuffer并转换为Buffer
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    switch (detectedType) {
        case 'pdf':
            return extractPdfContent(buffer);
        case 'docx':
            return extractDocxContent(buffer);
        case 'doc':
            return extractDocContent(buffer);
        case 'xls':
        case 'xlsx':
            return extractExcelContent(buffer);
        default:
            return buffer.toString('utf-8');
    }
}

/**
 * 根据MIME类型检测文件类型
 * @param mimeType MIME类型
 * @returns 文件类型或null
 */
function detectFileTypeFromMimeType(mimeType: string): SupportedFileType | null {
    const mimeMap: Record<string, SupportedFileType> = {
        'application/pdf': 'pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
        'application/msword': 'doc',
        'application/vnd.ms-excel': 'xls',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
        'text/plain': 'txt',
        'text/markdown': 'md',
        'text/x-markdown': 'md',
    };

    // 处理可能包含charset的MIME类型，如 "text/plain; charset=utf-8"
    const baseMimeType = mimeType.split(';')[0].trim().toLowerCase();
    return mimeMap[baseMimeType] || null;
}

/**
 * 从本地文件提取内容
 * @param filePath 文件路径
 * @returns 提取的文本内容
 */
export async function extractContentFromFile(filePath: string): Promise<string> {
    const fileType = detectFileType(filePath);
    return extractContentByType(filePath, fileType);
}

/**
 * 检查文件扩展名是否受支持
 * @param filePath 文件路径或URL
 * @returns 是否受支持
 */
export function isSupportedFileType(filePath: string): boolean {
    const ext = getFileExtension(filePath);
    // 特殊处理 markdown 的多种扩展名
    if (ext === 'markdown') {
        return true;
    }
    return supportedImportFileExtensions.includes(ext as any);
}
