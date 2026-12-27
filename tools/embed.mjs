// The application inside a server of the project: WebSocket, another framework or another protocol on the same port.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { request } from 'node:http'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadEnvironment } from './environment.mjs'

const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
async function built(folder) {
  const base = resolve(folder, json(join(folder, 'package.json')).tessurix?.distDir ?? '.tessurix-releases')
  const file = join(base, 'current.json')
  const { id, previous } = existsSync(file) ? json(file) : {}
  if (!/^release-[a-zA-Z0-9]+$/.test(id)) throw Error('Execute tessurix build antes de iniciar o servidor')
  process.env.TESSURIX_USERS_DIR ||= join(folder, '.tessurix/users')
  process.env.TESSURIX_IMAGES_DIR ||= join(folder, '.tessurix/resized')
  if (previous) process.env.TESSURIX_PREVIOUS = join(base, previous)
  // The build reads its files from the current folder.
  process.chdir(join(base, id))
  const { server } = await import(pathToFileURL(join(base, id, 'server.mjs')))
  return {
    // It listens to nothing: the requests come from the server of the project.
    handle: (req, res) => void server.emit('request', req, res),
    close: () => server.drain(),
  }
}
async function development(folder, origin, outside) {
  const child = spawn(process.execPath, [fileURLToPath(new URL('./project.mjs', import.meta.url)), 'dev', '-p', '0'], {
    cwd: folder,
    env: { ...outside, TESSURIX_ORIGIN: origin },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  })
  const stop = () => child.kill()
  process.once('exit', stop)
  let log = ''
  const port = await new Promise((done, fail) => {
    child.once('error', fail)
    child.once('exit', () => fail(Error('tessurix dev encerrou na inicialização')))
    child.stdout.on('data', (data) => {
      process.stdout.write(data)
      if (log === undefined) return
      log += data
      const found = /^Tessurix dev (\d+)$/m.exec(log)
      if (!found) return
      log = undefined
      done(Number(found[1]))
    })
  })
  return {
    handle(req, res) {
      const upstream = request({ host: '127.0.0.1', port, path: req.url, method: req.method, headers: req.headers }, (answer) => {
        res.writeHead(answer.statusCode, answer.headers)
        answer.pipe(res)
      })
      upstream.on('error', () => (res.headersSent ? res.destroy() : res.writeHead(502).end()))
      res.once('close', () => upstream.destroy())
      req.pipe(upstream)
    },
    async close() {
      process.off('exit', stop)
      if (child.exitCode !== null || child.signalCode !== null) return
      const ended = new Promise((done) => child.once('exit', done))
      stop()
      await ended
    },
  }
}
/** dir: folder of the project. origin: address that the visitors use, such as http://localhost:3000. */
export async function application({ dir = '.', dev = false, origin } = {}) {
  const folder = resolve(dir)
  process.env.NODE_ENV ||= dev ? 'development' : 'production'
  // The files stay out, so tessurix dev notices when they change.
  const outside = { ...process.env }
  loadEnvironment(folder, dev ? 'development' : 'production')
  origin = process.env.TESSURIX_ORIGIN || origin
  if (!dev) {
    if (origin) process.env.TESSURIX_ORIGIN = origin
    return built(folder)
  }
  if (!origin) throw Error('Informe origin, como http://127.0.0.1:3000')
  return development(folder, origin, outside)
}
