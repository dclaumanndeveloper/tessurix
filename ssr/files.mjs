// Files that a built server reads. Used by --standalone and by the package of Vercel.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
/** A build made on the system of the functions can take the library that draws. */
export const vercelDraws = process.platform === 'linux' && process.arch === 'x64'
/** Says if images are drawn while the server runs. */
export async function drawsImages(manifest) {
  if (manifest.some((route) => route.drawsLater)) return true
  for (const { id, kind } of manifest) if (kind !== 'island' && (await readFile('.tessurix/' + id + '.mjs', 'utf8')).includes('tessurix.image"')) return true
  return false
}
export async function serverFiles(project = true) {
  const json = async (name) => JSON.parse(await readFile('.tessurix/' + name + '.json', 'utf8'))
  const manifest = await json('routes')
  const files = [
    '.tessurix/assets.json',
    ...new Set(
      Object.values(await json('assets')).map(({ hash }) => {
        if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid asset')
        return '.tessurix/' + hash + '.asset'
      }),
    ),
    '.tessurix/base.json',
    '.tessurix/fonts.json',
    '.tessurix/chunks.json',
    '.tessurix/maps.json',
    '.tessurix/draft',
    ...(await json('shared')).map((name) => {
      if (!/^shared-[a-f0-9]{24}\.mjs$/.test(name)) throw Error('Invalid shared module')
      return '.tessurix/' + name
    }),
    ...(await json('files')).map((name) => {
      if (!/^file-[a-f0-9]{24}(\.\w+)?$/.test(name)) throw Error('Invalid file of a module')
      return '.tessurix/' + name
    }),
    '.tessurix/routes.json',
    '.tessurix/navigation.js',
    '.tessurix/reading.js',
    ...(project ? ['runtime.js', 'style.css'] : ['runtime.js', 'style.css', 'index.html', 'main.js', 'ui.js', 'pages/index.js']).map(
      (f) => 'dist/' + f,
    ),
  ]
  for (const r of manifest) {
    if (!Number.isSafeInteger(r.id)) throw Error('Bad route ID')
    const base = '.tessurix/' + r.id
    if (r.kind !== 'island') files.push(base + '.mjs')
    if (!r.serverOnly) files.push(base + '.js')
    if (r.static) files.push(base + '.html')
    for (const item of r.entries ?? r.shells ?? []) {
      if (!/^\d+-\d+\.(html|shell|answer)$/.test(item.file)) throw Error('Invalid static path')
      files.push('.tessurix/' + item.file)
    }
  }
  // The maps that point the errors to src/.
  for (const path of [...files]) if (path.endsWith('.mjs') && existsSync(path + '.map')) files.push(path + '.map')
  return { manifest, files }
}
