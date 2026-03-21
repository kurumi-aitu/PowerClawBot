import * as fs from 'fs-extra';


export async function ensureDirectory(dir: string): Promise<void> {
  await fs.ensureDir(dir);
}