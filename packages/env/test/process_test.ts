import { EnvProcess } from "@/EnvProcess"

(async () => {
    const result = await EnvProcess.runShell(
`
cd ..\\..\\..\\..\\..\\ && dir
`,
        undefined,
        "cmd"
    )
    console.log(result)
})()