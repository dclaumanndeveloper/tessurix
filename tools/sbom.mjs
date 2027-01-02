// Generates a CycloneDX 1.5 JSON SBOM from package.json, alpha-packages.json (when present), and compiler/Cargo.lock.
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const outPath = resolve(process.argv[2] ?? '.tessurix/sbom.cdx.json')
const rootPkg = JSON.parse(await readFile('package.json', 'utf8'))
const components = []
const seen = new Set()

const add = (entry) => {
  const key = entry['bom-ref']
  if (seen.has(key)) return
  seen.add(key)
  components.push(entry)
}

for (const [group, scope] of [
  [rootPkg.dependencies ?? {}, 'required'],
  [rootPkg.devDependencies ?? {}, 'excluded'],
  [rootPkg.optionalDependencies ?? {}, 'optional'],
]) {
  for (const [name, spec] of Object.entries(group)) {
    const version = String(spec).replace(/^[\^~>=<\s]+/, '')
    add({
      type: 'library',
      name,
      version,
      scope,
      'bom-ref': `pkg:npm/${name}@${version}`,
      purl: `pkg:npm/${name}@${version}`,
    })
  }
}

const manifestPath = resolve('.tessurix/npm/alpha-packages.json')
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  const list = Array.isArray(manifest.packages) ? manifest.packages : Object.values(manifest.packages ?? {})
  for (const pkg of list) {
    if (!pkg?.name) continue
    const version = String(pkg.version ?? rootPkg.version)
    const entry = {
      type: 'library',
      name: pkg.name,
      version,
      'bom-ref': `pkg:npm/${pkg.name}@${version}#artifact`,
      purl: `pkg:npm/${pkg.name}@${version}`,
    }
    if (pkg.sha256) entry.hashes = [{ alg: 'SHA-256', content: String(pkg.sha256) }]
    add(entry)
  }
}

const cargoLockPath = resolve('compiler/Cargo.lock')
if (existsSync(cargoLockPath)) {
  const text = await readFile(cargoLockPath, 'utf8')
  for (const block of text.split(/\r?\n\[\[package\]\]\r?\n/).slice(1)) {
    const name = /^name = "([^"]+)"/m.exec(block)?.[1]
    const version = /^version = "([^"]+)"/m.exec(block)?.[1]
    if (!name || !version) continue
    add({
      type: 'library',
      name,
      version,
      'bom-ref': `pkg:cargo/${name}@${version}`,
      purl: `pkg:cargo/${name}@${version}`,
    })
  }
}

const sbom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.5',
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: {
      type: 'framework',
      name: rootPkg.name ?? 'tessurix',
      version: rootPkg.version,
      'bom-ref': `pkg:npm/${rootPkg.name ?? 'tessurix'}@${rootPkg.version}`,
    },
  },
  components,
}

await mkdir(dirname(outPath), { recursive: true })
await writeFile(outPath, JSON.stringify(sbom, null, 2) + '\n')
console.log(`SBOM written: ${outPath.slice(process.cwd().length + 1).replaceAll('\\', '/')} (${components.length} components)`)
