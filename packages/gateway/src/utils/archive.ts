import archiver from 'archiver';
import AdmZip from 'adm-zip';
import fs from 'fs';
import path from 'path';

/**
 * 创建 ZIP 压缩包
 * @param sourceDir 源目录
 * @param outputPath 输出文件路径
 */
export async function createZipArchive(sourceDir: string, outputPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
        // 确保输出目录存在
        const outputDir = path.dirname(outputPath);
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }

        // 创建文件输出流
        const output = fs.createWriteStream(outputPath);
        const archive = archiver('zip', {
            zlib: { level: 9 } // 设置压缩级别
        });

        // 监听输出流关闭事件
        output.on('close', () => {
            console.log(`Archive created: ${archive.pointer()} total bytes`);
            resolve();
        });

        // 监听输出流错误事件
        output.on('error', (err) => {
            reject(err);
        });

        // 监听archiver警告事件
        archive.on('warning', (err) => {
            if (err.code === 'ENOENT') {
                console.warn('Archive warning:', err);
            } else {
                reject(err);
            }
        });

        // 监听archiver错误事件
        archive.on('error', (err) => {
            reject(err);
        });

        // 连接输出流
        archive.pipe(output);

        // 添加目录到压缩包
        archive.directory(sourceDir, false);

        // 完成压缩
        archive.finalize();
    });
}

/**
 * 解压 ZIP 文件
 * @param zipPath ZIP 文件路径
 * @param targetDir 目标目录
 */
export async function extractZipArchive(zipPath: string, targetDir: string): Promise<void> {
    return new Promise((resolve, reject) => {
        try {
            // 确保目标目录存在
            if (!fs.existsSync(targetDir)) {
                fs.mkdirSync(targetDir, { recursive: true });
            }

            // 创建 ZIP 对象
            const zip = new AdmZip(zipPath);

            // 解压到目标目录
            zip.extractAllTo(targetDir, true);

            resolve();
        } catch (error) {
            reject(error);
        }
    });
}
