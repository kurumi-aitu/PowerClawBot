import { EnvProcess } from "@/EnvProcess"

(async () => {
    console.log('=== 测试 1: cmd with dir (no encoding) ===')
    try {
        const result1 = await EnvProcess.runShell('dir', undefined, 'cmd')
        console.log('Result length:', result1.length)
        console.log('Result:', result1)
    } catch (error: any) {
        console.error('Error:', error.message)
    }

    console.log('\n=== 测试 2: cmd with dir (cp936 encoding) ===')
    try {
        const result2 = await EnvProcess.runShell('dir', undefined, 'cmd', undefined, true, 'cp936')
        console.log('Result length:', result2.length)
        console.log('Result:', result2)
    } catch (error: any) {
        console.error('Error:', error.message)
    }

    console.log('\n=== 测试 3: cmd with chcp 65001 && dir (utf-8 encoding) ===')
    try {
        const result3 = await EnvProcess.runShell('chcp 65001 && dir', undefined, 'cmd', undefined, true, 'utf-8')
        console.log('Result length:', result3.length)
        console.log('Result:', result3)
    } catch (error: any) {
        console.error('Error:', error.message)
    }
})()
