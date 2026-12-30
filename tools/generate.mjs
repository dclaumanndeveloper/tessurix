// Programs that write files of the project before each build, such as velite or graphql-codegen.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

/** "tessurix": { "generate": ["velite build", { "run": "node textos.mjs", "watch": "node textos.mjs --watch" }] }. */
export function generators(root) {
  const { tessurix, dependencies, devDependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const list = tessurix?.generate ?? []
  if (!Array.isArray(list)) throw Error('tessurix.generate precisa ser uma lista')
  return list.map((item) => {
    const { run, watch, ...rest } = typeof item === 'string' ? { run: item } : (item ?? {})
    if (typeof run !== 'string' || !run.trim() || (watch !== undefined && (typeof watch !== 'string' || !watch.trim())) || Object.keys(rest).length)
      throw Error('tessurix.generate aceita um comando ou { run, watch }')
    const names = Object.keys({ ...dependencies, ...devDependencies })
    return { run: { text: run, args: program(root, names, run) }, watch: watch && { text: watch, args: program(root, names, watch) } }
  })
}
/** Without a shell, so the same command works on every system. */
function program(root, names, text) {
  const [name, ...args] = [...text.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(([, double, single, word]) => double ?? single ?? word)
  if (args.some((arg) => ['&&', '||', '|', ';', '&', '>'].includes(arg))) throw Error('Escreva um comando em cada item de tessurix.generate: ' + text)
  if (name === 'node') return args
  for (const own of names) {
    const file = join(root, 'node_modules', own, 'package.json')
    if (!existsSync(file)) continue
    const { bin } = JSON.parse(readFileSync(file, 'utf8'))
    const path = typeof bin === 'string' ? own.split('/').at(-1) === name && bin : bin?.[name]
    if (path) return [resolve(root, 'node_modules', own, path), ...args]
  }
  throw Error('tessurix.generate: nenhum pacote do package.json tem o comando ' + name + '. Rode a instalação, ou use node arquivo.mjs')
}
const start = (root, { args }, ...stdio) => spawn(process.execPath, args, { cwd: root, stdio: ['ignore', 'inherit', 'inherit', ...stdio], windowsHide: true })
/** Ends the program with tessurix dev, also when a system stops it without a signal. */
export const together = 'data:text/javascript,' + encodeURIComponent("process.on('disconnect',()=>process.exit());process.channel?.unref();if(process.connected===false)process.exit()")

export async function generate(root) {
  for (const { run } of generators(root)) {
    const [code] = await once(start(root, run), 'close')
    if (code !== 0) throw Error('Falha em ' + run.text)
  }
}
/** The programs that write again at each edit, while tessurix dev runs. */
export function watchGenerators(root) {
  return generators(root).filter(({ watch }) => watch).map(({ watch }) => {
    const child = start(root, { args: ['--import', together, ...watch.args] }, 'ipc')
    child.on('error', (error) => console.error(watch.text + ': ' + error.message))
    child.on('exit', (code) => code && console.error(watch.text + ' terminou com o código ' + code))
    return child
  })
}
