// Files that a built server reads. Used by --standalone and by the package of Vercel.
import { readFile } from 'node:fs/promises'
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
    '.tessurix/draft',
    ...(await json('shared')).map((name) => {
      if (!/^shared-[a-f0-9]{24}\.mjs$/.test(name)) throw Error('Invalid shared module')
      return '.tessurix/' + name
    }),
    '.tessurix/routes.json',
    '.tessurix/navigation.js',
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
    for (const item of r.entries ?? []) {
      if (!/^\d+-\d+\.html$/.test(item.file)) throw Error('Invalid static path')
      files.push('.tessurix/' + item.file)
    }
  }
  return { manifest, files }
}
