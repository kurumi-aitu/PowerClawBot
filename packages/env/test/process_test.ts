import { EnvProcess } from "@/EnvProcess"

(async () => {
    const result = await EnvProcess.runShell(
`cd ..\\..\\..\\..\\..\\
ls`,
        undefined,
        "powershell"
    )
    console.log(result)
})()