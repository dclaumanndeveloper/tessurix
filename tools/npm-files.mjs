// Downloads a package of npm to read its files as text. None of its code runs.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const registry = 'https://registry.npmjs.org/'
async function get(address) {
  if (!address.startsWith(registry)) throw Error('Endereço inesperado: ' + address)
  const answer = await fetch(address, { signal: AbortSignal.timeout(60_000), redirect: 'error' })
  if (!answer.ok) throw Error(address + ': HTTP ' + answer.status)
  return answer
}
/** Gives { version, folder }, with the files in a new folder inside temp. */
export async function unpack(temp, name, version) {
  const { dist, version: found } = await (await get(registry + name + '/' + version)).json()
  const bytes = Buffer.from(await (await get(dist.tarball)).arrayBuffer())
  if ('sha512-' + createHash('sha512').update(bytes).digest('base64') !== dist.integrity) throw Error(name + ': o arquivo baixado não confere')
  const folder = await mkdtemp(join(temp, name.replace('/', '-') + '-'))
  await writeFile(join(folder, 'package.tgz'), bytes)
  execFileSync('tar', ['-xzf', 'package.tgz'], { cwd: folder })
  return { version: found, folder: join(folder, 'package') }
}
