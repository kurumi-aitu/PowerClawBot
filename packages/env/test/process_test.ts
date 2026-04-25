import { EnvProcess } from "@/EnvProcess"


// "command":"pnpm","args":["build"],"cwd":"C:\\Users\\Kurumi\\AppData\\Roaming\\.power-claw-bot\\workflow_contexts\\xieyx1777022790446\\workspace\\industrial-park-monitor","timeoutMs":120000
(async () => {
    const result = await EnvProcess.runShell(
`pnpm`,
        ["build"],
        "powershell",
        undefined,
        true,
        undefined,
        "C:\\Users\\Kurumi\\AppData\\Roaming\\.power-claw-bot\\workflow_contexts\\xieyx1777022790446\\workspace\\industrial-park-monitor",
        120000
    )
    console.log(result)
})()