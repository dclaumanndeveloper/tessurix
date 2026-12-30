#!/usr/bin/env node
import { createRequire, SourceMap } from 'node:module'
import { mkdir, rm, cp, writeFile, readFile, readdir, rename, mkdtemp, lstat, realpath } from 'node:fs/promises'
import { existsSync, readdirSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs'
import { resolve, join, basename, dirname, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { fork, spawn } from 'node:child_process'
import { createServer, request } from 'node:http'
import { createServer as createSecureServer } from 'node:https'
import { networkInterfaces } from 'node:os'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { copyOutput, note } from './dev-log.mjs'
import { bundlerPlan } from './bundler-syntax.mjs'
import { extractMessages } from './extract-messages.mjs'
import { generate, together, watchGenerators } from './generate.mjs'
import { answerTools } from './dev-tools.mjs'
import { environmentFiles, loadEnvironment } from './environment.mjs'
import { kindOf, waitOf } from './project-tools.mjs'

/** In development, the build says which other folders it reads. */
let followPlan = () => {}
// The folder of the project may come right after the command: tessurix build apps/site.
if (['dev', 'build', 'start', 'info', 'typegen', 'analyze', 'upgrade', 'requests'].includes(process.argv[2]) && process.argv[3] && process.argv[3][0] !== '-') {
  const [folder] = process.argv.splice(3, 1)
  if (!existsSync(join(resolve(folder), 'package.json'))) {
    console.error('Não há um projeto em ' + folder)
    process.exit(1)
  }
  process.chdir(folder)
}
const root = process.cwd(),
  repo = fileURLToPath(new URL('../', import.meta.url))
const local = existsSync(join(repo, 'compiler/Cargo.toml')) && root === resolve(repo)
/** Folder of the builds: "tessurix": { "distDir": "build" }. */
function releases() {
  const name = existsSync('package.json') ? JSON.parse(readFileSync('package.json', 'utf8')).tessurix?.distDir : undefined
  if (name === undefined) return resolve('.tessurix-releases')
  const inside = typeof name === 'string' ? relative(root, resolve(name)).split(sep) : ['']
  // The first group would be served, compiled or erased. Outside the project, the packages would not be found.
  if (/^(|\.\.|src|public|node_modules|ssr|tools|dist|\.tessurix|\.vercel|\.git)$/i.test(inside[0]) || resolve(...inside) !== resolve(name))
    throw Error('distDir inválido: escolha uma pasta só do Tessurix dentro do projeto, fora de src, public, dist e node_modules')
  return resolve(name)
}
const base = releases(),
  devLog = join(base, 'dev.log'),
  current = join(base, 'current.json')
const cmd = process.argv[2]
// Set by main(), which runs before the end of this file.
let devOrigin,
  devHosts = []
/** Development: the process that builds the other pages of each version, and the files of the pages that somebody opened, the last one at the end. */
const builders = new Map()
const used = new Set()
/** Value of an option of dev and start: -p 3000 or --port 3000. */
function option(...names) {
  const at = process.argv.findIndex((text, i) => i > 2 && names.includes(text))
  if (at < 0) return
  const value = process.argv[at + 1]
  if (!value || value.startsWith('-')) throw Error('Informe um valor para ' + names.at(-1))
  return value
}
if (cmd === 'migrate-next') {
  const [from = '.', ...options] = process.argv.slice(3)
  const write = options.indexOf('--write')
  if (write < 0) {
    const { migrationPlan } = await import('./migrate-next.mjs')
    console.log(JSON.stringify(await migrationPlan(from), null, 2))
  } else {
    const { writeMigration } = await import('./migrate-next-write.mjs')
    try {
      const { counts, review } = writeMigration(from, options[write + 1] ?? '.', { force: options.includes('--force') })
      console.log(counts.source + ' arquivos lidos, ' + counts.clean + ' sem pendência. ' + review.length + ' itens em MIGRACAO-NEXT.md')
      console.log('Instale as dependências e rode tessurix build.')
    } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }
  }
} else if (cmd === 'test') {
  const { runTests } = await import('./test.mjs')
  loadEnvironment(root, 'test')
  await generate(root)
  process.exitCode = await runTests(root, base, process.argv.slice(3))
} else if (['-v', '--version'].includes(cmd)) {
  console.log(cliVersion())
} else if (['info', 'typegen', 'analyze', 'upgrade', 'requests'].includes(cmd)) {
  await tool().catch((error) => {
    console.error(error.output || error.message)
    process.exitCode = 1
  })
} else if (!['dev', 'build', 'start', 'rollback'].includes(cmd)) {
  console.log(`tessurix <comando> [pasta do projeto] [opções]

  dev           Servidor de desenvolvimento
                  -p, --port <porta>   -H, --hostname <endereço>
                  --https   --https-key <arquivo> --https-cert <arquivo>
  build         Build de produção
                  --export <pasta>   --standalone [pasta]   --adapter <arquivo>   --vercel
                  --no-mangling   --profile   --no-cache   --build-mode compile|generate
  start         Servidor de produção
                  -p, --port <porta>   -H, --hostname <endereço>   --keep-alive-timeout <ms>
  rollback      Volta para o build anterior
  test          Testes do projeto
  analyze       JavaScript de cada página, em uma página HTML
                  --snapshot <nome>   --json
  typegen       Grava os tipos dos endereços, sem build
  requests      Últimas requisições do tessurix dev
                  -p, --port <porta>   --route <endereço>   --limit <quantidade>   --json
  info          Versões do projeto, para relatar um problema
  upgrade       Atualiza os pacotes @tessurix
                  --revision <versão>   --dry-run
  migrate-next  Converte um projeto Next.js
                  [projeto] --write <destino>

  -v, --version   -h, --help`)
  if (cmd && !['help', '--help', '-h'].includes(cmd)) process.exitCode = 1
} else await main()
function cliVersion() {
  return JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).version
}
async function tool() {
  const { info, upgrade, runAll, requests, requestLines } = await import('./project-tools.mjs')
  if (cmd === 'info') return console.log(await info(root))
  if (cmd === 'upgrade') {
    const commands = await upgrade(root, option('--revision'))
    if (process.argv.includes('--dry-run')) return console.log(commands.map((args) => args.join(' ')).join('\n'))
    runAll(commands, root)
    return console.log('Pacotes atualizados. O que mudou está em node_modules/@tessurix/cli/docs/CHANGELOG.md')
  }
  if (cmd === 'requests') {
    const running = await readFile(join(base, 'dev.json'), 'utf8').then(JSON.parse, () => ({}))
    const port = option('-p', '--port') ?? running.port ?? 4173
    const limit = option('--limit')
    const list = await requests('http://127.0.0.1:' + port, { route: option('--route'), limit: limit && Number(limit) })
    return console.log(process.argv.includes('--json') ? JSON.stringify(list, null, 2) : requestLines(list) || 'Nenhuma requisição ainda')
  }
  if (cmd === 'typegen') {
    const { writeRouteTypes } = await fromServer('route-types.mjs')
    await writeRouteTypes(root, root)
    return console.log(existsSync('src/tessurix-routes.d.ts') ? 'Tipos em src/tessurix-routes.d.ts' : 'Nada a gravar: typedRoutes não está ligado em src/pages/_routes.server.ts')
  }
  process.env.NODE_ENV ||= 'production'
  loadEnvironment(root, 'production')
  const { summary, writeAnalysis } = await import('./analyze.mjs')
  const snapshot = option('--snapshot') ?? 'ultima'
  await mkdir(base, { recursive: true })
  process.env.TESSURIX_ANALYZE = '1'
  await generate(root)
  const id = await compile()
  try {
    const data = JSON.parse(await readFile(join(dir(id), '.tessurix/analysis.json'), 'utf8'))
    data.version = cliVersion()
    data.pages = data.pages.map(({ segments, ...page }) => ({ path: pattern(segments), ...page }))
    const address = await writeAnalysis(root, snapshot, data)
    console.log(process.argv.includes('--json') ? JSON.stringify(data, null, 2) : summary(data) + '\n\n' + address)
  } finally {
    // It is not a version of the site.
    await rm(dir(id), { recursive: true, force: true })
  }
}
function fromServer(name) {
  return import(local ? '../ssr/' + name : pathToFileURL(join(root, 'node_modules/@tessurix/server/ssr', name)))
}
async function read() {
  try {
    return JSON.parse(await readFile(current, 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return {}
    throw e
  }
}
function dir(id) {
  if (!/^release-[a-zA-Z0-9]+$/.test(id)) throw Error('Execute pnpm build primeiro')
  return join(base, id)
}
async function publish(id, previous) {
  const file = current + '.' + randomUUID()
  await writeFile(file, JSON.stringify({ id, previous }))
  await rename(file, current)
}
/** types: the check that runs at the same time. The program receives a message when it ends, and what it says waits for it. */
/** stays: the process goes on after the build, and says when it ends. Returns it. */
async function run(cwd, args, env, types, stays) {
  const child = spawn(process.execPath, ['--import', new URL('exit-code.mjs', import.meta.url).href, ...args], {
    cwd,
    env: { ...env, TESSURIX_WAITED_BY: String(process.pid) },
    stdio: ['inherit', 'pipe', 'pipe', 'pipe', ...(types || stays ? ['ipc'] : [])],
    windowsHide: true,
  })
  let output = ''
  // Written by exit-code.mjs when the process has nothing else to do. A deadlock in Node may keep it there.
  let told
  child.stdio[3].on('data', (data) => {
    told = Number(data)
    const timer = setTimeout(() => child.kill('SIGKILL'), 3000)
    child.once('exit', () => clearTimeout(timer))
  })
  let held = types && []
  for (const name of ['stdout', 'stderr'])
    child[name].on('data', (data) => {
      if (held) held.push([name, data])
      else process[name].write(data)
      output = (output + data).slice(-20000)
    })
  const closed = once(child, 'close')
  // The errors of the types are told first, and alone.
  const right = types?.then(
    () => {
      for (const [name, data] of held) process[name].write(data)
      held = undefined
      if (child.connected) child.send('types', () => {})
    },
    async (error) => {
      child.kill()
      await closed
      throw error
    },
  )
  if (stays && (await Promise.race([once(child, 'message').then(() => true), closed]))  === true) return child
  const [[code, signal]] = await Promise.all([closed, right])
  if ((signal === 'SIGKILL' ? told : code) !== 0) throw Object.assign(Error('Falha na compilação'), { output: explain(output, cwd) })
}
/** Keep the messages that name a source file. Drop the internals of the build script. */
function explain(output, cwd) {
  const slash = (text) => text.replaceAll('\\', '/')
  // biome-ignore lint/suspicious/noControlCharactersInRegex: removes the colors of the terminal
  const text = slash(output.replace(/\x1b\[[\d;]*m/g, '')).replaceAll(slash(cwd) + '/', '')
  const lines = text
    .split('\n')
    .filter((line) => !/^\s+at (?!.*\bsrc\/)|^Node\.js v|node:internal|^\s*$/.test(line))
  return lines.join('\n').replaceAll('file:///', '').trim().slice(0, 6000)
}
/** "tessurix": { "typescript": { "ignoreBuildErrors": true, "tsconfigPath": "tsconfig.build.json", "native": true } }. */
async function typescriptOptions() {
  const { ignoreBuildErrors = false, tsconfigPath = 'tsconfig.json', native = false, ...rest } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).tessurix?.typescript ?? {}
  if (typeof ignoreBuildErrors !== 'boolean' || typeof native !== 'boolean' || Object.keys(rest).length) throw Error('tessurix.typescript aceita ignoreBuildErrors, tsconfigPath e native')
  if (typeof tsconfigPath !== 'string' || !/^[\w.-]+\.json$/.test(tsconfigPath)) throw Error('tsconfigPath inválido: escolha um arquivo na raiz do projeto')
  const version = (name) => readFile(resolve('node_modules', name, 'package.json'), 'utf8').then((text) => Number.parseInt(JSON.parse(text).version, 10), () => 0)
  if ((await version('typescript')) >= 7)
    throw Error('O build ainda usa funções do TypeScript que a versão 7 não tem. Instale "typescript": "^5.9.3". Para conferir os tipos com a 7, instale também "@typescript/native": "npm:typescript@^7" e use "tessurix": { "typescript": { "native": true } } no package.json')
  if (native && !ignoreBuildErrors && (await version('@typescript/native')) < 7)
    throw Error('tessurix.typescript.native precisa do TypeScript 7 ao lado do atual. Instale "@typescript/native": "npm:typescript@^7" nas devDependencies')
  return { skip: ignoreBuildErrors, config: tsconfigPath, native }
}
/** The program that checks the types, with the defaults of TypeScript 5.9 where tsconfig.json says nothing. */
async function typeChecker({ config, native }) {
  if (!native) return [resolve('node_modules/typescript/bin/tsc')]
  const ts = createRequire(join(root, 'package.json'))('typescript')
  const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile(join(root, config), ts.sys.readFile).config ?? {}, { ...ts.sys, readDirectory: () => [] }, root)
  return [
    resolve('node_modules/@typescript/native/bin/tsc'),
    ...(options.types ? [] : ['--types', '*']),
    ...(options.noUncheckedSideEffectImports === undefined ? ['--noUncheckedSideEffectImports', 'false'] : []),
    ...(options.strict === undefined ? ['--strict', 'false'] : []),
  ]
}
/** What to do about an option of tsconfig.json that TypeScript 7 no longer has. */
function oldOptions(text) {
  return /\berror TS(5102|5108|5090)\b/.test(text)
    ? 'O TypeScript 7 não aceita mais estas opções do tsconfig.json. Troque-as como a mensagem diz, ou tire "native" de "tessurix.typescript", no package.json, para conferir com o TypeScript 5.9.'
    : ''
}
/** Tells coding agents to read the documentation of the installed version. Only the text between the marks changes. */
async function agentRules() {
  const rules = /\n*<!-- BEGIN:tessurix-agent-rules -->[\s\S]*?<!-- END:tessurix-agent-rules -->\n*/
  const own = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).tessurix?.agentRules ?? true
  if (typeof own !== 'boolean') throw Error('tessurix.agentRules precisa ser true ou false')
  const file = join(root, 'AGENTS.md')
  const text = await readFile(file, 'utf8').catch(() => '')
  const [before, after = ''] = text.split(rules)
  const block = `<!-- BEGIN:tessurix-agent-rules -->
## Tessurix não é o Next.js

As APIs, convenções e pastas são próprias. Antes de escrever código, leia o guia do assunto em \`node_modules/@tessurix/cli/docs/\`, que é o da versão instalada. Comece por \`APLICACOES.md\`. Componentes React ficam em \`REACT.md\`, e a conversão de um projeto Next.js em \`MIGRACAO.md\`.

\`tessurix dev\` escreve este bloco. Para desligar, use \`"tessurix": { "agentRules": false }\` no \`package.json\`.
<!-- END:tessurix-agent-rules -->`
  const next = [before.trimEnd(), own && block, after.trim()].filter(Boolean).join('\n\n')
  if (!own && !rules.test(text)) return
  if (!next) return rm(file, { force: true })
  if (next + '\n' !== text) await writeFile(file, next + '\n')
}
/** What src/tessurix.d.ts does not declare, because the project is older than the feature. */
async function missingTypes(endings = []) {
  // The names of Vite.
  const importMeta = `interface ImportMetaEnv {
  readonly DEV: boolean
  readonly PROD: boolean
  readonly MODE: string
  readonly BASE_URL: string
  readonly SSR: boolean
}
interface ImportMetaGlobOptions {
  eager?: boolean
  import?: string
  query?: string | Record<string, string | boolean>
  base?: string
  caseSensitive?: boolean
}
interface ImportMeta {
  readonly env: ImportMetaEnv
  readonly turbopackHot?: undefined
  glob<M = unknown>(pattern: string | string[], options: ImportMetaGlobOptions & { eager: true }): Record<string, M>
  glob<M = unknown>(pattern: string | string[], options?: ImportMetaGlobOptions & { eager?: false | undefined }): Record<string, () => Promise<M>>
  glob<M = unknown>(pattern: string | string[], options?: ImportMetaGlobOptions): Record<string, M> | Record<string, () => Promise<M>>
}
`
  const text = '(props: { components?: Record<string, unknown>; [name: string]: unknown }): HTMLElement'
  const moduleTypes = {
    '*.module.css': '  const classes: Readonly<Record<string, string>>\n  export default classes\n',
    '*.module.scss': '  const classes: Readonly<Record<string, string>>\n  export default classes\n',
    '*.module.sass': '  const classes: Readonly<Record<string, string>>\n  export default classes\n',
    ...Object.fromEntries(['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg', 'ico', 'bmp'].map((end) => ['*.' + end, "  const image: Readonly<{ src: string; width: number; height: number; blurDataURL?: string }>\n  export default image\n"])),
    '*.react.mdx': '  export default function Content' + text.replace('HTMLElement', 'never') + '\n  export const metadata: Record<string, unknown> | undefined\n',
    '*.react.md': '  export default function Content' + text.replace('HTMLElement', 'never') + '\n',
    '*.mdx': '  export default function Content' + text + '\n  export const metadata: Record<string, unknown> | undefined\n',
    '*.md': '  export default function Content' + text + '\n',
  }
  for (const [kind, result] of [['component', 'HTMLElement'], ['react', 'never']])
    for (const end of ['', '&icon']) moduleTypes['*.svg?' + kind + end] = '  export default function Drawing(props: { title?: string; [name: string]: unknown }): ' + result + '\n'
  // What comes out of a loader has no known type, unless the project declares it.
  for (const { glob, output } of await loaders()) {
    const name = '*.' + (/\*\.([\w.]+)$/.exec(glob)?.[1] ?? '')
    if (name !== '*.' && !/\.[cm]?[jt]sx?$/.test(name)) moduleTypes[name] = output === 'text' ? '  const text: string\n  export default text\n' : undefined
  }
  // The files that one import turns into a module, with "with".
  for (const end of endings) moduleTypes['*.' + end] ??= undefined
  const texts = (await readdir('src', { recursive: true })).filter((path) => path.endsWith('.d.ts'))
  const own = (await Promise.all(texts.map((path) => readFile(join('src', path), 'utf8')))).join('\n')
  return Object.entries(moduleTypes)
    .filter(([name]) => !own.includes("'" + name + "'") && !own.includes('"' + name + '"'))
    .map(([name, body]) => "declare module '" + name + "'" + (body === undefined ? '\n' : ' {\n' + body + '}\n'))
    .join('') + (/\bvite\/client\b|interface ImportMeta\b/.test(own) ? '' : importMeta)
}
/** The rules of tessurix.loaders, which turn other files into modules. */
async function loaders() {
  const value = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).tessurix?.loaders
  if (value === undefined) return []
  const { loaderRules } = await import(local ? '../ssr/build-loaders.mjs' : pathToFileURL(join(root, 'node_modules/@tessurix/compiler/ssr/build-loaders.mjs')))
  return loaderRules(value)
}
/** Folders and files the server reads, such as texts in Markdown: "tessurix": { "files": ["textos"] }. */
async function dataFiles() {
  const list = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).tessurix?.files ?? []
  for (const path of list)
    if (typeof path !== 'string' || !/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(path) || /^(node_modules|src|ssr|dist|tools)(\/|$)/.test(path))
      throw Error('Caminho inválido em tessurix.files: ' + path)
  return list
}
/** --build-mode generate: a copy of the compiled build, with its pages made. The current one keeps answering. */
async function finish(from) {
  if (!from || !existsSync(join(dir(from), '.tessurix/compiled.json'))) throw Error('Execute antes: tessurix build --build-mode compile')
  const stage = await mkdtemp(join(base, 'release-'))
  try {
    await cp(dir(from), stage, { recursive: true, verbatimSymlinks: true })
    await run(stage, ['ssr/prerender.mjs'], { ...process.env, TESSURIX_ROOT: root })
  } catch (error) {
    await rm(stage, { recursive: true, force: true }).catch(() => {})
    throw error
  }
  return basename(stage)
}
async function compile() {
  const stage = await mkdtemp(join(base, 'release-'))
  try {
    return await fill(stage)
  } catch (error) {
    if (cmd === 'dev') await rm(stage, { recursive: true, force: true }).catch(() => {})
    throw error
  }
}
/** What a build keeps for the next one. Hosting services keep node_modules, and Vercel also keeps .vercel/cache. */
function cacheFolder() {
  if (cmd === 'dev') return join(base, 'cache')
  if (cmd !== 'build' || local || process.argv.includes('--no-cache')) return ''
  return join(root, process.env.VERCEL === '1' ? '.vercel/cache/tessurix' : 'node_modules/.cache/tessurix', process.argv.includes('--vercel') ? 'vercel' : 'server')
}
/** Checks the types in a copy, because the build changes the files of its folder. end: a promise. */
async function stagedTypes(stage, types, cache) {
  const args = [...(await typeChecker(types)), '-p', types.config, '--noEmit', '--jsxFragmentFactory', 'Fragment']
  // Always the same folder, so TypeScript finds what it already checked. Another build at the same time uses its own.
  const place = join(base, 'types')
  const mark = join(base, 'types.lock')
  const own = cache && (await lock(mark))
  const folder = own ? place : await mkdtemp(join(base, 'types-'))
  const clean = async () => {
    await rm(folder, { recursive: true, force: true }).catch(() => {})
    if (own) await rm(mark, { force: true }).catch(() => {})
  }
  try {
    await rm(folder, { recursive: true, force: true })
    await mkdir(folder, { recursive: true })
    for (const { name } of await readdir(stage, { withFileTypes: true }))
      if (!/^(ssr|tools|dist|\.tessurix|tessurix-server\.mjs|application\.mjs|server\.mjs)$/.test(name)) await cp(join(stage, name), join(folder, name), { recursive: true })
    if (own) await mkdir(cache, { recursive: true })
  } catch (error) {
    await clean()
    throw error
  }
  const running = run(folder, own ? [...args, '--incremental', '--tsBuildInfoFile', join(cache, types.native ? 'types-native.tsbuildinfo' : 'types.tsbuildinfo')] : args, process.env)
    .catch((error) => {
      const help = types.native && oldOptions(error.output ?? '')
      if (help) console.error(help)
      throw help ? Object.assign(error, { output: error.output + '\n' + help }) : error
    })
    .finally(clean)
  running.catch(() => {})
  return { end: running }
}
/** false: another build that is still running has it. */
async function lock(file) {
  try {
    await writeFile(file, String(process.pid), { flag: 'wx' })
    return true
  } catch {}
  const pid = Number(await readFile(file, 'utf8').catch(() => 0))
  try {
    if (pid && pid !== process.pid) process.kill(pid, 0)
  } catch (error) {
    if (error.code === 'ESRCH') return writeFile(file, String(process.pid)).then(() => true)
  }
  return false
}
async function fill(stage) {
  const id = basename(stage)
  const source = (name) => (local ? repo : join(root, 'node_modules/@tessurix', name))
  const copy = (from, file) =>
    cp(join(from, file), join(stage, file), {
      recursive: true,
      filter: async (path) => {
        if ((await lstat(path)).isSymbolicLink()) throw Error('Link simbólico em ' + path)
        return true
      },
    })
  if (existsSync('public')) await copy(root, 'public')
  const types = await typescriptOptions()
  for (const path of new Set(['src', 'package.json', 'tsconfig.json', types.config])) await copy(root, path)
  for (const path of ['ssr', 'tessurix-server.mjs']) await copy(source('server'), path)
  for (const path of ['ssr/build.mjs', 'ssr/build-cache.mjs', 'ssr/build-shared.mjs', 'ssr/build-code.mjs', 'ssr/build-beside.mjs', 'ssr/build-actions.mjs', 'ssr/build-worker.mjs', 'ssr/build-nested.mjs', 'ssr/build-loaders.mjs', 'ssr/build-compiler.mjs', 'ssr/build-config.mjs', 'ssr/build-styles.mjs', 'ssr/build-scoped.mjs', 'ssr/build-typescript.mjs', 'ssr/next-names.mjs', 'ssr/build-analysis.mjs', 'ssr/build-metadata.mjs', 'ssr/mdx.mjs', 'ssr/mdx-docs.mjs', 'ssr/sass.mjs', 'tools/build-vercel.mjs']) await copy(source('compiler'), path)
  if(process.argv.includes('--vercel'))await copy(source('compiler'),'tools/package-vercel.mjs')
  if (local && existsSync('orders.txt')) await copy(root, 'orders.txt')
  if (existsSync('application.mjs')) await copy(root, 'application.mjs')
  else await copy(source('server'), 'application.mjs')
  if (existsSync('actions.server.mjs')) await copy(root, 'actions.server.mjs')
  for (const path of await dataFiles()) await copy(root, path)
  await copy(source('server'), 'server.mjs')
  const { writeRouteTypes } = await import(pathToFileURL(join(stage, 'ssr/route-types.mjs')))
  await writeRouteTypes(root, stage)
  const cache = cacheFolder()
  // Both of the next steps ask for it, and the build does too.
  const { loadTypescript } = await fromServer('load-typescript.mjs')
  loadTypescript(join(root, 'package.json'), cache)
  const plan = await bundlerPlan(root, stage, types.config)
  await writeFile(join(stage, 'src/tessurix-modules.d.ts'), await missingTypes(plan.types))
  const extracted = await extractMessages(root, stage)
  for (const { locale, count } of extracted.missing) if (cmd !== 'dev') console.log(count + (count === 1 ? ' texto' : ' textos') + ' sem tradução em ' + locale)
  // In development the types are checked by another process, while the page already shows the edit.
  const checked = cmd !== 'dev' && !types.skip ? (await stagedTypes(stage, types, cache)).end : undefined
  // The types see the texts, and the build sees their keys.
  await extracted.write()
  await writeFile(join(stage, 'outside.json'), JSON.stringify(await plan.write()))
  // Texts and other files that import.meta.glob reads outside src/.
  await followPlan(plan)
  if (!local) await copy(source('runtime'), 'src/runtime.ts')
  const child = await run(stage, ['tools/build-vercel.mjs', '--portable', '--project'], {
    ...process.env,
    TESSURIX_DEV_ID: cmd === 'dev' ? id : '',
    TESSURIX_ROOT: root,
    TESSURIX_FONT_CACHE: join(base, 'fonts'),
    TESSURIX_BUILD_CACHE: cache,
    TESSURIX_TYPES: checked ? 'wait' : '',
    TESSURIX_OPEN: cmd === 'dev' ? JSON.stringify([...used].slice(-12)) : '',
    TESSURIX_TARGET: process.argv.includes('--vercel') ? 'vercel' : '',
  }, checked, cmd === 'dev')
  if (child) builders.set(id, child)
  return id
}
/** The console of the browser, with logging.browser. Only the pages of this server may write here. */
/** Addresses of the generated code, written as the ones of src/. */
async function sourcePlaces(text, port) {
  const maps = new Map()
  const read = async (path) => {
    const code = await (await fetch('http://127.0.0.1:' + port + path)).text()
    const [, data] = /sourceMappingURL=data:application\/json;base64,([\w+/=]+)\s*$/.exec(code) ?? []
    return data && new SourceMap(JSON.parse(Buffer.from(data, 'base64').toString()))
  }
  const place = /https?:\/\/[^\s/()]+(\/[^\s():?]*_tessurix\/[\w-]+\.js):(\d+):(\d+)/g
  for (const [, path] of [...text.matchAll(place)].slice(0, 50)) if (!maps.has(path)) maps.set(path, await read(path).catch(() => undefined))
  return text.replace(place, (all, path, line, column) => {
    const entry = maps.get(path)?.findEntry(line - 1, column - 1)
    return entry?.originalSource ? entry.originalSource.replace(/^(\.\.?\/)+/, '') + ':' + (entry.originalLine + 1) + ':' + (entry.originalColumn + 1) : all
  })
}
function browserLine(req, res, origin, port, onError) {
  let text = ''
  const done = (status) => res.writeHead(status).end()
  if (req.headers.origin !== origin) {
    req.resume()
    return done(403)
  }
  req.setEncoding('utf8').on('data', (data) => {
    if (text.length < 65536) text += data
  })
  req.on('end', async () => {
    try {
      const line = JSON.parse(text)
      const level = ['log', 'info', 'warn', 'error'].includes(line.level) ? line.level : 'log'
      const said = await sourcePlaces(String(line.text).slice(0, 4000) + (typeof line.at === 'string' ? ' (' + line.at.slice(0, 500) + ')' : ''), port)
      // biome-ignore lint/suspicious/noControlCharactersInRegex: nothing from the page may change the terminal
      const shown = said.replace(/[\0-\x08\x0b-\x1f\x7f-\x9f]+/g, ' ').slice(0, 6000)
      if (level === 'error') onError(String(line.path).slice(0, 500), shown)
      if (line.quiet) note(devLog, '[navegador] ' + shown + '\n')
      else console[level]('[navegador] ' + shown)
      done(204)
    } catch {
      done(400)
    }
  })
}
function addresses() {
  return Object.values(networkInterfaces()).flat().filter((item) => item && !item.internal && !item.address.startsWith('fe80')).map((item) => item.address)
}
/** Names of this machine, and the ones of "tessurix": { "devHosts": ["*.tunel.example"] }. */
function known(asked) {
  if (!URL.canParse('http://' + asked)) return false
  const name = new URL('http://' + asked).hostname.replace(/^\[|\]$/g, '')
  if (['localhost', '127.0.0.1', '::1'].includes(name) || addresses().includes(name)) return true
  return devHosts.some((item) => (item.startsWith('*.') ? name.endsWith(item.slice(1)) : name === item))
}
/** Checks the types on each change. report() receives the messages, or an empty text. */
async function checkTypes(report) {
  const file = join(base, 'tsconfig.json')
  const up = relative(base, root).replaceAll(sep, '/')
  const types = await typescriptOptions()
  const include = [up + '/src', './tessurix.d.ts']
  await writeFile(join(base, 'tessurix.d.ts'), await missingTypes((await bundlerPlan(root, root, types.config)).types))
  await writeFile(
    file,
    JSON.stringify({
      extends: up + '/' + types.config,
      compilerOptions: { noEmit: true, jsxFragmentFactory: 'Fragment' },
      include,
    }),
  )
  const child = spawn(
    process.execPath,
    [
      '--import',
      together,
      ...(types.native ? ['--import', new URL('native-types.mjs', import.meta.url).href] : []),
      ...(await typeChecker(types)),
      '-p',
      file,
      '--watch',
      '--preserveWatchOutput',
      '--pretty',
      'false',
    ],
    { cwd: root, stdio: ['ignore', 'pipe', 'inherit', 'ipc'], windowsHide: true },
  )
  let output = ''
  child.stdout.setEncoding('utf8').on('data', (data) => {
    output += data
    // TS6194 ends each round: "Found N errors. Watching for file changes."
    const end = /(?:^|\n)[^\n]*?(\d+)[^\n]*\. Watching for file changes\.\s*$/.exec(output)
    if (!end) return
    const text = Number(end[1])
      ? output
          .slice(0, end.index)
          .split('\n')
          .filter((line) => /error TS\d+|^\s+\S/.test(line) && !/Starting (compilation|incremental)/.test(line))
          .join('\n')
          .slice(0, 6000)
      : ''
    output = ''
    report([text, types.native && oldOptions(text)].filter(Boolean).join('\n'))
  })
  return child
}
function endBuilder(id) {
  const child = builders.get(id)
  builders.delete(id)
  child?.kill()
  return child
}
async function launch(id, previous) {
  const cwd = dir(id)
  const child = fork(join(cwd, 'server.mjs'), [], {
    cwd,
    windowsHide: true,
    execArgv: [...process.execArgv, '--import', new URL('./dev-log.mjs', import.meta.url).href],
    env: {
      ...process.env,
      TESSURIX_DEV_LOG: devLog,
      PORT: '0',
      TESSURIX_ORIGIN: devOrigin,
      TESSURIX_USERS_DIR: resolve('.tessurix/users'),
      TESSURIX_IMAGES_DIR: process.env.TESSURIX_IMAGES_DIR || resolve('.tessurix/resized'),
      TESSURIX_PREVIOUS: previous ? dir(previous) : '',
      TESSURIX_DEV: '1',
      TESSURIX_HMR_CACHE: join(base, 'fetches'),
    },
  })
  const port = await new Promise((ok, fail) => {
    child.once('message', (m) => ok(m.port))
    child.once('exit', () => fail(Error('Servidor encerrou na inicialização')))
    child.once('error', fail)
  })
  return { port, child, id }
}
/** The address as the files write it: /blog/[slug]. */
function pattern(segments) {
  return '/' + segments.map((part) => (/^:[?*]/.test(part) ? '[...' + part.replace(/^:[?*]+/, '') + ']' : part[0] === ':' ? '[' + part.slice(1) + ']' : part)).join('/')
}
/** --adapter: a module of the project that prepares the result of the build for a hosting service. */
async function adapt(file, id, output) {
  if (!file || file.startsWith('--')) throw Error('Informe o arquivo do adaptador: tessurix build --adapter ./adaptador.ts')
  const { default: adapter } = await import(pathToFileURL(resolve(file)))
  if (typeof adapter?.onBuildComplete !== 'function') throw Error('O adaptador precisa exportar { name, onBuildComplete() } como padrão')
  const json = async (name) => JSON.parse(await readFile(join(dir(id), '.tessurix', name + '.json'), 'utf8'))
  const [basePath, assetPrefix, trailingSlash] = await json('base')
  const routes = await json('routes')
  const { nextOutputs } = await import('./next-adapter.mjs')
  await adapter.onBuildComplete({
    // What an adapter for Next.js reads.
    ...(await nextOutputs({ adapter, built: dir(id), output, root, id, pattern })),
    buildId: id,
    projectDir: root,
    /** Folder that runs with node server.mjs. */
    outputDir: output,
    basePath,
    assetPrefix,
    trailingSlash,
    routes: routes
      .filter(({ kind }) => kind === 'page' || kind === 'api')
      .map(({ kind, segments, static: fixed, entries }) => ({
        kind,
        path: pattern(segments),
        prerendered: fixed ? [pattern(segments)] : (entries ?? []).map(({ path }) => path),
      })),
    /** Files with an address that changes with their content. */
    immutable: [...routes.filter((r) => !r.serverOnly).map((r) => '/_tessurix/' + r.asset + '.js'), ...Object.keys(await json('chunks')).map((name) => '/_tessurix/' + name)],
  })
  console.log('Adaptador ' + (adapter.name ?? file) + ' concluído')
}
async function main() {
  // Code of the project that reads process.env as a whole also finds it, as in Next.js.
  process.env.NODE_ENV ||= cmd === 'dev' ? 'development' : 'production'
  loadEnvironment(root, cmd === 'dev' ? 'development' : 'production')
  const port = Number(option('-p', '--port') ?? process.env.PORT ?? 4173)
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Porta inválida')
  // In development the environment does not open the server to the network: only the option does.
  const host = option('-H', '--hostname', '--host') ?? '127.0.0.1'
  const open = !['127.0.0.1', 'localhost', '::1'].includes(host)
  let [key, cert] = [option('--https-key'), option('--https-cert')]
  if (!key !== !cert) throw Error('Informe --https-key e --https-cert')
  const own = cmd === 'dev' && !key && process.argv.includes('--https')
  devOrigin = process.env.TESSURIX_ORIGIN || (key || own ? 'https' : 'http') + '://127.0.0.1:' + port
  if (cmd === 'dev' && !local) await agentRules()
  if (cmd === 'dev') devHosts = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).tessurix?.devHosts ?? []
  await mkdir(base, { recursive: true })
  if ((await lstat(base)).isSymbolicLink()) throw Error('Diretório de releases inválido')
  let trust
  if (own) {
    const { localCertificate, trustCommand } = await import('./certificate.mjs')
    const made = await localCertificate(join(base, 'https'), [...new Set(['localhost', '127.0.0.1', '::1', ...(open ? addresses() : []), ...(open && !['0.0.0.0', '::'].includes(host) ? [host] : [])])])
    ;[key, cert] = [made.key, made.cert]
    if (made.created) trust = 'Certificado criado. Para o navegador confiar nele, execute uma vez:\n' + trustCommand(made.ca)
  } else if (key && cmd === 'dev') [key, cert] = await Promise.all([readFile(key), readFile(cert)])
  const old = await read()
  if (cmd === 'rollback') {
    await lstat(join(dir(old.previous), '.tessurix/routes.json'))
    return publish(old.previous, old.id)
  }
  if (cmd === 'build') {
    const mode = option('--experimental-build-mode', '--build-mode') ?? 'default'
    if (!['default', 'compile', 'generate'].includes(mode)) throw Error('--build-mode aceita compile e generate')
    const packed = ['--vercel', '--export', '--standalone', '--adapter'].find((name) => process.argv.includes(name))
    if (mode !== 'default' && packed === '--vercel') throw Error('Na Vercel o build é um só: use --vercel sem --build-mode')
    if (mode === 'compile' && packed) throw Error('Use ' + packed + ' com --build-mode generate, que faz as páginas')
    if (mode === 'compile') process.env.TESSURIX_BUILD_MODE = 'compile'
    if (process.argv.includes('--no-mangling')) process.env.TESSURIX_NO_MANGLING = '1'
    if (process.argv.includes('--profile')) process.env.TESSURIX_PROFILE = '1'
    if (mode !== 'generate') await generate(root)
    const id = mode === 'generate' ? await finish(old.id) : await compile()
    if (process.argv.includes('--vercel')) {
      // Windows runners can expose the project through an 8.3 alias in TEMP.
      // Canonicalize only the root, then check each output directory before descending.
      const vercel = join(await realpath(root), '.vercel')
      const output = join(vercel, 'output')
      for (const path of [vercel, output]) {
        await mkdir(path, { recursive: true })
        if ((await realpath(path)) !== path) throw Error('Invalid Vercel output path')
      }
      await run(dir(id), ['tools/package-vercel.mjs', '--project', output], process.env)
    }
    const folder = process.argv.indexOf('--export')
    if (folder > 0) {
      const target = resolve(process.argv[folder + 1] ?? 'out')
      if (!target.startsWith(root + sep)) throw Error('Exporte para uma pasta dentro do projeto')
      await run(dir(id), ['ssr/export.mjs', target], { ...process.env, TESSURIX_REDIS_URL: '', TESSURIX_CACHE_HANDLER: '0', TESSURIX_COMPRESS: '0' })
    }
    const alone = process.argv.indexOf('--standalone')
    const plug = process.argv.indexOf('--adapter')
    if (alone > 0 || plug > 0) {
      const name = alone > 0 ? process.argv[alone + 1] : undefined
      const target = resolve(name && !name.startsWith('--') ? name : 'standalone')
      if (!target.startsWith(root + sep)) throw Error('Escolha uma pasta dentro do projeto')
      await run(dir(id), ['ssr/standalone.mjs', target, root], process.env)
      if (plug > 0) await adapt(process.argv[plug + 1], id, target)
    }
    await publish(id, old.id)
    console.log('Build', id)
    const { routeTable } = await import('./project-tools.mjs')
    console.log(routeTable(JSON.parse(await readFile(join(dir(id), '.tessurix/routes.json'), 'utf8')), pattern))
    return
  }
  if (cmd === 'start') {
    process.env.TESSURIX_USERS_DIR = resolve('.tessurix/users')
    process.env.TESSURIX_IMAGES_DIR ||= resolve('.tessurix/resized')
    if (old.previous) process.env.TESSURIX_PREVIOUS = dir(old.previous)
    process.chdir(dir(old.id))
    const { keepCompiled, writeCompiled } = await fromServer('compiled.mjs')
    keepCompiled(join(dir(old.id), '.tessurix/compiled'))
    const { server, bindShutdown } = await import(pathToFileURL(join(dir(old.id), 'server.mjs')))
    bindShutdown()
    const idle = option('--keep-alive-timeout', '--keepAliveTimeout')
    if (idle !== undefined && !/^\d{1,9}$/.test(idle)) throw Error('Informe --keep-alive-timeout em milissegundos')
    if (idle) server.keepAliveTimeout = Number(idle)
    server.listen(port, option('-H', '--hostname', '--host') || process.env.HOST || '127.0.0.1', () => {
      console.log('Tessurix', server.address().port)
      setTimeout(writeCompiled, 2000).unref()
    })
    return
  }
  await rm(join(base, 'fetches'), { recursive: true, force: true })
  await writeFile(devLog, '')
  copyOutput(devLog)
  // What only this process knows, for /_tessurix/mcp.
  const seen = { requests: [], server: [], browser: [], pages: new Map() }
  const keep = (list, item, limit) => (list.push(item), list.length > limit && list.shift())
  let active = null,
    failure = '',
    types = '',
    cssOnly = null,
    dirty = false,
    busy = false,
    timer,
    css = true
  const [{ errorPage }, { match }] = await Promise.all([fromServer('errors.mjs'), fromServer('patterns.mjs')])
  // Loaded only by the error page. Reload when a new version or a new message is available.
  const reloader = `const read=async()=>{const r=await fetch(new URL('dev',import.meta.url),{cache:'no-store'});return r.text()}
const version=new URL(import.meta.url).searchParams.get('v')
let first
setInterval(async()=>{try{const now=await read();first??=now;if(now!==first||JSON.parse(now).id!==version)location.reload()}catch{}},600)`
  /** Address and kind of the page that answers this path, for the indicator. */
  const routeOf = (path) => {
    if (!path || !active) return
    const route = active.routes.find(({ kind, segments }) => kind === 'page' && match(segments, path))
    return route && { path: pattern(route.segments), kind: kindOf(route), why: waitOf(route) }
  }
  const described = (route) => ({
    path: pattern(route.segments),
    file: 'src/pages/' + route.file,
    kind: route.kind === 'api' ? 'handler' : kindOf(route),
    browser: route.kind === 'page' ? (route.serverOnly ? 'islands' : 'page') : undefined,
    waits: waitOf(route),
    layouts: route.layouts.length ? route.layouts.map((file) => 'src/pages/' + file) : undefined,
    regions: route.slots && Object.keys(route.slots),
    prerendered: route.entries?.map(({ path }) => path),
  })
  const tools = {
    version: cliVersion(),
    errors: () => ({
      build: failure || [...(active?.failed.values() ?? [])].join('\n') || null,
      types: types || null,
      // The errors of an older version may be fixed already.
      server: seen.server.filter((item) => item.build === active?.id).map(({ build: _, ...item }) => item),
      browser: seen.browser.filter((item) => item.build === active?.id).map(({ build: _, ...item }) => item),
      // Pages that show nothing before their data.
      waits: (active?.routes ?? []).filter(waitOf).map((route) => ({ path: pattern(route.segments), why: waitOf(route) + ' fora de <Defer>' })),
      compiling: busy,
    }),
    routes: () => (active?.routes ?? []).filter(({ kind }) => kind === 'page' || kind === 'api').map(described),
    page: (path) => {
      const [clean] = path.split(/[?#]/)
      const route = active?.routes.find(({ kind, segments }) => (kind === 'page' || kind === 'api') && match(segments, clean))
      return route && described(route)
    },
    open: () => [...seen.pages].filter(([, time]) => Date.now() - time < 3000).map(([path]) => path),
    requests: (route) => seen.requests.filter((item) => route === undefined || item.route === route || pattern(item.route.split('/').slice(1).filter(Boolean)) === route || item.url.split('?')[0] === route).reverse(),
    logs: async (lines) => ({ file: devLog, last: (await readFile(devLog, 'utf8')).trimEnd().split('\n').slice(-lines) }),
    project: () => ({ root, url: devOrigin.replace(/:0$/, ':' + (proxy.address()?.port ?? 0)), version: cliVersion(), node: process.versions.node, build: active?.id ?? null, docs: local ? repo : join(repo, 'docs') }),
  }
  const answer = (req, res) => {
    // Another address of this machine, such as the one that a phone on the same network uses.
    const own = new URL(devOrigin)
    const asked = req.headers.host
    delete req.headers['x-tessurix-origin']
    if (asked && asked !== own.host && known(asked)) {
      const from = (key ? 'https://' : 'http://') + asked
      req.headers.host = own.host
      // The sign-in returns to the address where the person started.
      req.headers['x-tessurix-origin'] = from
      if (req.headers.origin === from) req.headers.origin = own.origin
      const head = res.writeHead
      res.writeHead = (status, headers) => {
        if (headers?.location?.startsWith(own.origin + '/')) headers = { ...headers, location: from + headers.location.slice(own.origin.length) }
        return head.call(res, status, headers)
      }
    }
    if (req.url === '/_tessurix/mcp') return answerTools(req, res, { ...tools, origins: [own.origin, 'http://localhost:' + own.port, 'https://localhost:' + own.port] })
    if (req.method === 'POST' && req.url.endsWith('/_tessurix/dev')) return browserLine(req, res, own.origin, active?.port, (path, text) => keep(seen.browser, { path, text, build: active?.id }, 50))
    // With basePath, the pages ask for it inside the base.
    const [address, query] = req.url.split('?')
    if (address.endsWith('/_tessurix/dev')) {
      const path = new URLSearchParams(query).get('path')
      // An open page asks a few times each second.
      if (path) seen.pages.delete(path), seen.pages.set(path, Date.now()), seen.pages.size > 100 && seen.pages.delete(seen.pages.keys().next().value)
      res.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ id: active?.id ?? '', cssOnly, error: failure || undefined, types: types || undefined, busy: busy || undefined, route: routeOf(path) }))
    }
    if (req.url.startsWith('/_tessurix/dev.js')) {
      res.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'text/javascript' })
      return res.end(reloader)
    }
    if (!active) {
      res.writeHead(500, { 'Cache-Control': 'no-store', 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(errorPage('A compilação falhou', failure))
    }
    const upstream = request(
      { host: '127.0.0.1', port: active.port, path: req.url, headers: req.headers, method: req.method },
      (out) => {
        res.writeHead(out.statusCode, out.headers)
        out.pipe(res)
      },
    )
    upstream.on('error', () => {
      res.statusCode = 502
      res.end()
    })
    req.pipe(upstream)
  }
  const proxy = key ? createSecureServer({ key, cert }, answer) : createServer(answer)
  /** Receives what the server of a version says, and has the pages that it asks for built. */
  function serve(next) {
    const builder = builders.get(next.id)
    const asked = []
    const waiting = new Set()
    const ended = (list) => next.child.connected && next.child.send({ opened: list, error: 'O processo que compila as páginas terminou. Salve um arquivo para compilar de novo.' })
    next.child.on('message', ({ request, failure, open, used: file }) => {
      if (request) keep(seen.requests, request, 200)
      if (failure) keep(seen.server, { ...failure, build: next.id }, 50)
      if (file) used.delete(file), used.add(file)
      if (open === undefined) return
      // The ones that arrive together are built together.
      if (!asked.length)
        setTimeout(() => {
          const list = asked.splice(0)
          if (!builder?.connected) return ended(list)
          for (const id of list) waiting.add(id)
          builder.send({ open: list })
        }, 5)
      asked.push(open)
    })
    builder?.on('message', (answer) => {
      if (!answer.opened) return
      for (const id of answer.opened) waiting.delete(id)
      const files = next.routes.filter(({ id }) => answer.opened.includes(id)).map(({ file }) => file)
      for (const file of files) answer.error ? next.failed.set(file, explain(answer.error, dir(next.id))) : next.failed.delete(file)
      if (answer.error) answer.error = next.failed.get(files[0]) ?? answer.error
      for (const route of answer.routes ?? []) next.routes[next.routes.findIndex(({ id }) => id === route.id)] = route
      if (next.child.connected) next.child.send(answer)
    })
    builder?.once('exit', () => waiting.size && ended([...waiting]))
  }
  async function refresh() {
    if (busy) return
    busy = true
    while (dirty) {
      dirty = false
      const only = css
      css = true
      try {
        const old = active
        const made = await compile()
        const next = await launch(made, old?.id).catch((error) => {
          endBuilder(made)
          throw error
        })
        next.failed = new Map()
        serve(next)
        next.routes = JSON.parse(await readFile(join(dir(next.id), '.tessurix/routes.json'), 'utf8'))
        active = next
        failure = ''
        cssOnly = only && old ? old.id : null
        // The next version already read the files it reuses from the previous one.
        if (old)
          setTimeout(() => {
            // Both of them run inside the folder.
            Promise.all([old.child, endBuilder(old.id)].map((child) => child && child.exitCode === null && child.signalCode === null && once(child, 'exit'))).then(() => rm(dir(old.id), { recursive: true, force: true }).catch(() => {}))
            old.child.kill()
          }, 2000).unref()
        console.log('Atualizado', active.id)
      } catch (e) {
        failure = e.output || e.message
        console.error(e.message)
      }
    }
    busy = false
  }
  const onChange = (_, name) => {
    // Written by the build itself.
    if (name?.endsWith('tessurix-routes.d.ts')) return
    dirty = true
    // CSS Modules change the class names inside the pages.
    css = css && /\.css$/.test(name ?? '') && !name.endsWith('.module.css')
    clearTimeout(timer)
    timer = setTimeout(refresh, 40)
  }
  const followed = new Set()
  let endings = ''
  followPlan = async ({ folders, types }) => {
    if (types.join() !== endings) {
      endings = types.join()
      await writeFile(join(base, 'tessurix.d.ts'), await missingTypes(types))
    }
    // The root has node_modules, so its folders are watched one by one.
    for (const folder of folders.flatMap((path) => (path ? path : readdirSync(root, { withFileTypes: true }).filter((item) => item.isDirectory() && !/^(\.|node_modules$|src$)/.test(item.name)).map((item) => item.name)))) {
      if (followed.has(folder) || !existsSync(join(root, folder))) continue
      followed.add(folder)
      watch(join(root, folder), { recursive: true }, (event, name) => {
        if (!/^(\.tessurix|\.git|\.vercel|node_modules|src)([\\/]|$)/.test(name ?? '')) onChange(event, name)
      })
    }
  }
  // Before the watch of src/, where they write.
  await generate(root)
  const watcher = watch(resolve('src'), { recursive: true }, onChange)
  if (existsSync('public')) watch(resolve('public'), { recursive: true }, onChange)
  for (const path of await dataFiles()) watch(resolve(path), { recursive: true }, onChange)
  for (const path of JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).tessurix?.sass?.loadPaths ?? [])
    if (existsSync(path) && !/^(\.\/)?(src|node_modules)(\/|$)/.test(path)) watch(resolve(path), { recursive: true }, onChange)
  const near = (await loaders()).flatMap((rule) => rule.loaders).filter(({ loader }) => loader.startsWith('./')).map(({ loader }) => resolve(dirname(loader)))
  for (const path of new Set(near)) if (existsSync(path) && path !== root && path !== resolve('src') && !path.startsWith(resolve('src') + sep)) watch(path, onChange)
  // An editor may replace the file, so the folder is watched.
  const { configFiles } = await import(local ? '../ssr/build-config.mjs' : pathToFileURL(join(root, 'node_modules/@tessurix/compiler/ssr/build-config.mjs')))
  const settings = new Set([...environmentFiles('development'), ...configFiles])
  watch(root, (_, name) => {
    if (!settings.has(name)) return
    try {
      loadEnvironment(root, 'development')
      onChange(_, name)
    } catch (error) {
      console.error(error.message)
    }
  })
  const checker = await checkTypes((text) => {
    if (text && text !== types) console.error(text)
    if (!text && types) console.log('Tipos corrigidos')
    types = text
  })
  const programs = watchGenerators(root)
  process.on('exit', () => {
    active?.child.kill()
    for (const id of [...builders.keys()]) endBuilder(id)
    for (const program of programs) program.kill()
    rmSync(join(base, 'dev.json'), { force: true })
    // On Windows, kill() would end the launcher of TypeScript 7 before it ends the compiler. The end of the channel ends both.
    if (process.platform !== 'win32') checker.kill()
  })
  dirty = true
  css = false
  await refresh()
  for (const sig of ['SIGINT', 'SIGTERM'])
    process.once(sig, () => {
      watcher.close()
      process.exit(0)
    })
  proxy.listen(port, host, () => {
    writeFileSync(join(base, 'dev.json'), JSON.stringify({ port: proxy.address().port, pid: process.pid }))
    console.log('Tessurix dev', proxy.address().port)
    if (trust) console.log(trust)
    if (open) for (const address of addresses()) console.log('Na rede: ' + (key ? 'https' : 'http') + '://' + (address.includes(':') ? '[' + address + ']' : address) + ':' + proxy.address().port)
  })
}
