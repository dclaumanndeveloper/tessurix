// pnpm icons:update [version]: the drawings and the names of the icons, from a version of lucide on npm.
// The packages are only read as text. None of their code runs.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const registry = 'https://registry.npmjs.org/'
const [asked = 'latest'] = process.argv.slice(2)
if (!/^(latest|\d+\.\d+\.\d+)$/.test(asked)) throw Error('Informe uma versão do lucide, como 1.96.0')
const temp = await mkdtemp(join(tmpdir(), 'tessurix-icons-'))
async function get(address) {
  if (!address.startsWith(registry)) throw Error('Endereço inesperado: ' + address)
  const answer = await fetch(address, { signal: AbortSignal.timeout(60_000), redirect: 'error' })
  if (!answer.ok) throw Error(address + ': HTTP ' + answer.status)
  return answer
}
async function unpack(name, version) {
  const { dist, version: found } = await (await get(registry + name + '/' + version)).json()
  const bytes = Buffer.from(await (await get(dist.tarball)).arrayBuffer())
  if ('sha512-' + createHash('sha512').update(bytes).digest('base64') !== dist.integrity) throw Error(name + ': o arquivo baixado não confere')
  const folder = await mkdtemp(join(temp, name + '-'))
  await writeFile(join(folder, 'package.tgz'), bytes)
  execFileSync('tar', ['-xzf', 'package.tgz'], { cwd: folder })
  return { version: found, folder: join(folder, 'package') }
}
try {
  const { version, folder } = await unpack('lucide-react', asked)
  const drawings = JSON.parse(await readFile(join((await unpack('lucide-static', version)).folder, 'icon-nodes.json'), 'utf8'))
  const esm = join(folder, 'dist/esm')
  const icons = {}
  const names = new Map()
  for (const [, list, file] of (await readFile(join(esm, 'lucide-react.mjs'), 'utf8')).matchAll(/^export \{ (.*) \} from '\.\/icons\/([\w-]+)\.mjs';$/gm)) {
    const all = [...list.matchAll(/default as (\w+)/g)].map(([, name]) => name)
    // Each one also has HouseIcon and LucideHouse.
    const own = all.filter((name) => all.includes(name + 'Icon') && all.includes('Lucide' + name))
    const every = new Set(own.flatMap((name) => [name, name + 'Icon', 'Lucide' + name]))
    if (!own.length || every.size !== all.length || all.some((name) => !every.has(name))) throw Error(file + ': os nomes mudaram de forma: ' + all)
    names.set(file, own)
  }
  const main = new Map([...(await readFile(join(esm, 'icons/index.mjs'), 'utf8')).matchAll(/default as (\w+) \} from '\.\/([\w-]+)\.mjs'/g)].map(([, name, file]) => [file, name]))
  const other = new Map()
  for (const file of (await readdir(join(esm, 'icons'))).filter((file) => /^[\w-]+\.mjs$/.test(file) && file !== 'index.mjs').sort()) {
    const name = file.slice(0, -4)
    const text = await readFile(join(esm, 'icons', file), 'utf8')
    const real = /^export \{ default \} from '\.\/([\w-]+)\.mjs';/m.exec(text)?.[1]
    if (real) {
      other.set(real, [...(other.get(real) ?? []), name])
      continue
    }
    const classes = [...(/^ {2}aliases: \[([^\]]*)\]/m.exec(text)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map(([, alias]) => alias)
    const node = drawings[name]
    const first = main.get(name)
    if (!node || !first || !names.has(name) || !new RegExp(`^  name: "${name}",$`, 'm').test(text) || !/^ {2}size: 24,$/m.test(text)) throw Error(name + ': o ícone mudou de forma')
    for (const [tag, attrs, inner] of node)
      if (inner || !/^(path|rect|circle|line|ellipse|polyline|polygon)$/.test(tag) || Object.entries(attrs).some(([key, value]) => !/^[a-z][\w-]*$/.test(key) || !/^(string|number)$/.test(typeof value) || /[<>"'&]/.test(value))) throw Error(name + ': o desenho tem uma parte desconhecida')
    icons[name] = { names: [first, ...names.get(name).filter((item) => item !== first)], classes, node: node.map(([tag, attrs]) => (tag === 'path' && Object.keys(attrs).join() === 'd' ? attrs.d : [tag, attrs])) }
  }
  if (Object.keys(icons).length !== Object.keys(drawings).length || names.size !== Object.keys(icons).length) throw Error('Os pacotes do lucide têm quantidades diferentes de ícones')
  // DynamicIcon takes these names. lucide has one, fingerprint, without a file.
  for (const [name, icon] of Object.entries(icons)) {
    const files = [...new Set([...(other.get(name) ?? []), ...icon.classes])]
    if (files.length) icon.files = files
  }
  const before = JSON.parse(await readFile('src/icons/lucide.json', 'utf8').catch(() => '{"icons":{}}'))
  // One icon per line, so that a review shows which ones changed.
  await writeFile('src/icons/lucide.json', `{"version":"${version}","icons":{\n${Object.entries(icons).map(([name, icon]) => JSON.stringify(name) + ':' + JSON.stringify(icon)).join(',\n')}\n}}\n`)
  await writeFile('src/icons/LICENSE-lucide.txt', await readFile(join(folder, 'LICENSE')))
  await writeFile('tools/icon-names.json', JSON.stringify(Object.fromEntries(Object.entries(icons).map(([name, { names, files = [] }]) => [[name, ...files].join(' '), names.join(' ')])), null, 1) + '\n')
  const list = (from, to) => Object.keys(from).filter((name) => !to[name])
  const changed = Object.keys(icons).filter((name) => before.icons[name] && JSON.stringify(before.icons[name].node) !== JSON.stringify(icons[name].node))
  const gone = Object.values(before.icons).flatMap((icon) => icon.names).filter((name) => !Object.values(icons).some((icon) => icon.names.includes(name)))
  console.log(`lucide ${before.version ?? '(nenhuma versão)'} → ${version}: ${Object.keys(icons).length} ícones, ${list(icons, before.icons).length} novos, ${changed.length} redesenhados.`)
  if (gone.length) console.log('Nomes que deixaram de existir: ' + gone.join(', '))
} finally {
  await rm(temp, { recursive: true, force: true })
}
