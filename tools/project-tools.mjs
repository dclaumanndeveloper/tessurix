// tessurix info, upgrade, requests and the table of the routes.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { arch, cpus, platform, release, totalmem } from 'node:os'
import { join } from 'node:path'

const json = async (file) => JSON.parse(await readFile(file, 'utf8'))
const installed = (root, name) => json(join(root, 'node_modules', name, 'package.json')).then(({ version }) => version, () => undefined)
const all = ({ dependencies, devDependencies }) => ({ ...dependencies, ...devDependencies })

/** Nothing here says who or where the person is: no paths, no names, no variables. */
export async function info(root) {
  const pkg = await json(join(root, 'package.json'))
  const names = Object.keys(all(pkg)).filter((name) => name.startsWith('@tessurix/')).sort()
  const rows = {
    'Sistema': platform() + ' ' + release() + ' ' + arch(),
    'Processadores': String(cpus().length),
    'Memória': Math.round(totalmem() / 1024 ** 3) + ' GB',
    Node: process.versions.node,
    Gerenciador: pkg.packageManager ?? 'não informado',
  }
  for (const name of [...names, 'typescript', 'esbuild', '@biomejs/biome', 'react', 'react-dom']) rows[name] = (await installed(root, name)) ?? (name.startsWith('@tessurix/') ? 'não instalado' : undefined)
  rows['Opções em package.json'] = Object.keys(pkg.tessurix ?? {}).join(', ') || 'nenhuma'
  const config = join(root, 'src/pages/_routes.server.ts')
  const text = existsSync(config) ? await readFile(config, 'utf8') : ''
  rows['Opções em _routes.server.ts'] = [...text.matchAll(/^export (?:const|async function|function) (\w+)/gm)].map(([, name]) => name).join(', ') || 'nenhuma'
  return Object.entries(rows).filter(([, value]) => value).map(([name, value]) => name + ': ' + value).join('\n')
}
const managers = { 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn', 'bun.lock': 'bun', 'package-lock.json': 'npm' }
const validOwnPackage = /^@tessurix\/[a-z0-9-]+$/
/** The commands that put every package of Tessurix in the same version. */
export async function upgrade(root, revision) {
  const pkg = await json(join(root, 'package.json'))
  const own = (list = {}) =>
    Object.keys(list)
      .filter((name) => name.startsWith('@tessurix/'))
      .map((name) => {
        if (!validOwnPackage.test(name)) throw Error('Nome de pacote @tessurix inválido: ' + name)
        return name
      })
  const names = own(all(pkg))
  if (!names.length) throw Error('Este projeto não usa pacotes @tessurix')
  const channel = revision ?? (/-(\w+)/.exec((await installed(root, names[0])) ?? '')?.[1] || 'latest')
  if (!/^[\w.-]+$/.test(channel) || channel[0] === '-') throw Error('Versão inválida: ' + channel)
  const manager = /^\w+/.exec(pkg.packageManager ?? '')?.[0] ?? Object.entries(managers).find(([file]) => existsSync(join(root, file)))?.[1] ?? 'pnpm'
  if (!Object.values(managers).includes(manager)) throw Error('Gerenciador de pacotes desconhecido: ' + manager)
  return [[pkg.dependencies, []], [pkg.devDependencies, manager === 'npm' ? ['--save-dev'] : ['-D']]]
    .map(([list, flags]) => [own(list), flags])
    .filter(([list]) => list.length)
    .map(([list, flags]) => [manager, manager === 'npm' ? 'install' : 'add', ...flags, ...list.map((name) => name + '@' + channel)])
}
export function runAll(commands, cwd) {
  for (const [name, ...args] of commands) {
    // On Windows these programs are .cmd files. Every argument was checked above.
    const { status, error } = spawnSync(name, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
    if (error || status) throw Error('Falhou: ' + [name, ...args].join(' '))
  }
}
export async function requests(url, given) {
  const answer = await fetch(new URL('/_tessurix/mcp', url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_requests', arguments: given } }),
  }).catch(() => undefined)
  const { result, error } = answer?.ok ? await answer.json() : {}
  if (error) throw Error(error.message)
  if (!result) throw Error('Nenhum tessurix dev responde em ' + url)
  return JSON.parse(result.content[0].text)
}
export const requestLines = (list) =>
  list
    .flatMap(({ method, url, status, ms, cache, fetches }) => [
      method + ' ' + url + ' ' + status + ' em ' + ms + ' ms' + (cache ? ' · ' + cache : ''),
      ...fetches.map((item) => '  +' + item.at + ' ms  ' + item.method + ' ' + item.url + ' ' + item.status + ' em ' + item.ms + ' ms' + (item.cached ? ' (cache)' : '')),
    ])
    .join('\n')
export const kindOf = (route) => (route.pending ? 'unbuilt' : route.static || route.dynamic || route.entries ? 'static' : route.shell !== undefined || (route.shells && !(route.shells.length && route.shells.every(({ why }) => why))) ? 'partial' : 'dynamic')
/** Why nothing of a page appears before its data, when the page does not say `instant = false`. */
export const waitOf = (route) => route.shells?.find(({ why, known }) => why && !known)?.why
/** Each address and how it is made, after the build. */
export function routeTable(routes, pattern) {
  const mark = { static: '○', partial: '◐', dynamic: 'ƒ' }
  const rows = routes
    .filter(({ kind }) => kind === 'page' || kind === 'api')
    .map((route) => [pattern(route.segments), mark[kindOf(route)], route.segments.some((part) => part[0] === ':') ? route.entries?.length : 0])
    .sort(([a], [b]) => (a < b ? -1 : 1))
  if (!rows.length) return ''
  const names = { '○': 'estática', '◐': 'parte estática', 'ƒ': 'dinâmica' }
  return (
    rows.map(([path, sign, made]) => sign + ' ' + path + (made ? '  (' + made + ' endereços)' : '')).join('\n') +
    '\n\n' +
    Object.entries(names).filter(([sign]) => rows.some((row) => row[1] === sign)).map((pair) => pair.join(' ')).join('   ')
  )
}
