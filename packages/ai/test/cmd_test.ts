import { spawn } from "child_process";

(async () => {
    const child = spawn('npx', ['-v'], { stdio: ['pipe', 'pipe', 'pipe'], shell: true });
    child.stdout.pipe(process.stdout);
    child.stderr.pipe(process.stderr);
    
    await new Promise<void>((resolve) => {
        child.on('close', () => resolve());
    });
})()
