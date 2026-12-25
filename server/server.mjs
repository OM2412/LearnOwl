import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createServer, getReadyPayload } from './app.mjs'
import { loadConfig } from './config.mjs'

export { createServer, getReadyPayload, loadConfig }

function loadLocalEnvFile() {
  const envPath = fileURLToPath(new URL('../.env', import.meta.url))
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath)
  }
}

export function startServer(options = {}) {
  const config =
    options.config ?? loadConfig(options.env ?? process.env, options.overrides)
  const server = createServer({ ...options, config })

  let shuttingDown = false
  const shutdown = (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    console.log(JSON.stringify({ event: 'server_stopping', signal }))
    const timer = setTimeout(() => {
      server.closeAllConnections?.()
      process.exitCode = 1
    }, 5_000)
    timer.unref()
    server.closeIdleConnections?.()
    server.close(() => {
      clearTimeout(timer)
      console.log(JSON.stringify({ event: 'server_stopped' }))
    })
  }

  server.listen(config.port, config.host, () => {
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : config.port
    console.log(
      JSON.stringify({
        event: 'server_started',
        host: config.host,
        port,
        ready: getReadyPayload(config),
      }),
    )
  })

  if (options.handleSignals !== false) {
    process.once('SIGINT', () => shutdown('SIGINT'))
    process.once('SIGTERM', () => shutdown('SIGTERM'))
  }

  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  loadLocalEnvFile()
  try {
    startServer()
  } catch (error) {
    console.error(error?.message ?? error)
    process.exit(1)
  }
}
