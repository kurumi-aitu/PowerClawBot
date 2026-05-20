import fs from 'fs/promises';
import path from 'path';
export async function ensureDir(dir) {
    await fs.mkdir(dir, { recursive: true });
}
export async function readJsonFile(filePath) {
    try {
        const content = await fs.readFile(filePath, 'utf-8');
        return JSON.parse(content);
    }
    catch {
        return undefined;
    }
}
export async function writeJsonFile(filePath, data) {
    await ensureDir(path.dirname(filePath));
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
}
export async function readTextFile(filePath) {
    try {
        return await fs.readFile(filePath, 'utf-8');
    }
    catch {
        return '';
    }
}
export async function writeTextFile(filePath, content) {
    await ensureDir(path.dirname(filePath));
    await fs.writeFile(filePath, content, 'utf-8');
}
export async function deleteFile(filePath) {
    try {
        await fs.unlink(filePath);
    }
    catch {
        // ignore
    }
}
