import * as fs from 'fs-extra';
export async function ensureDirectory(dir) {
    await fs.ensureDir(dir);
}
