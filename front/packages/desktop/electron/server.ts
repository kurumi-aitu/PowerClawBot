/**
 * Gateway 后台服务管理
 *
 * 负责启动和停止 Go 后端 gateway 服务
 * 仅在生产环境（打包后）启动，开发环境跳过
 */
import { app } from 'electron'
import { spawn, ChildProcess } from 'child_process'
import path from 'path'
import fs from 'fs'

let gatewayProcess: ChildProcess | null = null

/**
 * 判断是否是开发环境
 */
function isDev(): boolean {
  return !!process.env.VITE_DEV_SERVER_URL
}

/**
 * 获取 gateway 可执行文件路径
 */
function getGatewayPath(): { cwd: string; exe: string } | null {
  if (!app.isPackaged) return null
  const base = path.join(process.resourcesPath, 'gateway')
  const fileName = process.platform === 'win32' ? 'power-claw-bot.exe' : 'power-claw-bot'
  return {
    cwd: base,
    exe: path.join(base, fileName),
  }
}

/**
 * 启动 gateway 服务
 * 开发环境下跳过，生产环境下启动并等待就绪
 */
export async function startServer(): Promise<void> {
  // 开发环境不启动 gateway
  if (isDev()) {
    console.log('[server] 开发环境，跳过 gateway 启动')
    return
  }

  const cfg = getGatewayPath()
  if (!cfg) {
    console.log('[server] 非 packaged 环境，跳过 gateway 启动')
    return
  }

  if (!fs.existsSync(cfg.exe)) {
    console.error('[server] gateway 可执行文件不存在:', cfg.exe)
    return
  }

  console.log('[server] 启动 gateway:', cfg.exe)

  return new Promise((resolve, reject) => {
    gatewayProcess = spawn(cfg.exe, [], {
      cwd: cfg.cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
    })

    let ready = false

    if (gatewayProcess.stdout) {
      gatewayProcess.stdout.on('data', (d) => {
        const text = d.toString()
        process.stdout.write('[gateway] ' + text)
        // 检测 gateway 准备就绪的信号
        if (!ready && (text.includes('Gateway service started successfully') || text.includes('HTTP 服务器已启动'))) {
          ready = true
          console.log('[server] gateway 服务已就绪')
          resolve()
        }
      })
    }

    if (gatewayProcess.stderr) {
      gatewayProcess.stderr.on('data', (d) => {
        process.stderr.write('[gateway] ' + d.toString())
      })
    }

    gatewayProcess.on('exit', (code, signal) => {
      console.log(`[server] gateway 已退出 code=${code} signal=${signal}`)
      gatewayProcess = null
      if (!ready) {
        ready = true
        reject(new Error('Gateway exited before ready'))
      }
    })

    gatewayProcess.on('error', (err) => {
      console.error('[server] gateway 启动错误:', err)
      if (!ready) {
        ready = true
        reject(err)
      }
    })

    // 超时保护：10 秒后强制继续
    setTimeout(() => {
      if (!ready) {
        ready = true
        console.warn('[server] gateway 启动超时，继续启动前端')
        resolve()
      }
    }, 10000)
  })
}

/**
 * 停止 gateway 服务
 */
export function stopServer(): void {
  if (gatewayProcess && !gatewayProcess.killed) {
    console.log('[server] 停止 gateway 服务')
    try {
      gatewayProcess.kill()
    } catch (_) {}
    gatewayProcess = null
  }
}
