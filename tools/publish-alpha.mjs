import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { dirname, join } from 'node:path'

function runNpm(args, options) {
  if (process.platform !== 'win32') return execFileSync('npm', args, options)
  for (const dir of [process.env.APPDATA && join(process.env.APPDATA, 'npm'), dirname(process.execPath)]) {
    if (!dir) continue
    const cli = join(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js')
    if (existsSync(cli)) return execFileSync(process.execPath, [cli, ...args], options)
  }
  throw Error('npm-cli.js not found. Verify Node.js and npm installation.')
}

export const names = [
  '@tessurix/runtime', '@tessurix/compiler', '@tessurix/server',
  '@tessurix/ui', '@tessurix/cli', '@tessurix/react', '@tessurix/icons', 'create-tessurix',
]
// Not part of a new project. Each project adds it when needed.
export const optional = ['@tessurix/react', '@tessurix/icons']
const registry = 'https://registry.npmjs.org/'
const alpha = /^(\d+)\.(\d+)\.(\d+)-alpha\.(\d+)$/

export function authorize(env, version) {
  assert.equal(env.GITHUB_REPOSITORY, 'dclaumanndeveloper/tessurix')
  assert.equal(env.GITHUB_EVENT_NAME, 'push')
  assert.equal(env.GITHUB_REF, 'refs/tags/v' + version)
  assert(env.ACTIONS_ID_TOKEN_REQUEST_URL, 'GitHub OIDC unavailable')
}

export function checkNpmVersion(rawVersion) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(String(rawVersion ?? '').trim())
  assert(match, 'Invalid npm version: ' + rawVersion)
  const [major, minor] = match.slice(1).map(Number)
  assert(major > 11 || (major === 11 && minor >= 21), 'npm >= 11.21.0 required, got ' + rawVersion)
}

export async function artifacts(dir, version, expectedManifestSha256 = process.env.TESSURIX_MANIFEST_SHA256) {
  assert.match(version, alpha)
  const raw = await readFile(join(dir, 'alpha-packages.json'))
  if (expectedManifestSha256) {
    const actual = createHash('sha256').update(raw).digest('hex')
    assert.equal(actual, expectedManifestSha256.trim().toLowerCase(), 'Manifest digest mismatch')
  }
  const report = JSON.parse(raw.toString('utf8'))
  assert.equal(report.version, version)
  assert.deepEqual(report.packages.map(p => p.name), names)
  return Promise.all(report.packages.map(async ({ name, filename, sha256, version: packed }) => {
    assert.equal(packed, version)
    assert.equal(filename, name.replace('@', '').replace('/', '-') + '-' + version + '.tgz')
    const file = join(dir, filename)
    const bytes = await readFile(file)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, filename)
    const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64')
    return { name, version, file, integrity }
  }))
}

async function lookup(name) {
  const response = await fetch(registry + name.replace('/', '%2f'), {
    signal: AbortSignal.timeout(15000), redirect: 'error',
  })
  if (response.status === 404) return {}
  assert(response.ok, name + ': npm HTTP ' + response.status)
  return response.json()
}

// Check every package before publishing the first one. A retry can skip identical uploads.
export async function plan(packages, read = lookup) {
  const pending = []
  for (const pkg of packages) {
    const { name, version, integrity } = pkg
    const remote = await read(name)
    const current = remote['dist-tags']?.alpha
    if (current && current !== version) {
      assert.match(current, alpha)
      const a = current.match(alpha).slice(1).map(BigInt)
      const b = version.match(alpha).slice(1).map(BigInt)
      const i = a.findIndex((n, index) => n !== b[index])
      assert(i >= 0 && a[i] < b[i], name + ': refusing to downgrade alpha')
    }
    const existing = remote.versions?.[version]
    if (!existing) pending.push(pkg)
    else {
      assert.equal(existing.dist.integrity, integrity, name + ': different archive already published')
      assert.equal(current, version, name + ': check the alpha tag on npm')
    }
  }
  return pending
}

// npm accepts an upload minutes before serving it, and caches metadata for 5 minutes.
export async function confirm(pkg, read = lookup, pause = sleep) {
  for (let attempt = 0; attempt < 41; attempt++) {
    if (attempt) await pause(15000)
    const remote = await read(pkg.name)
    const published = remote.versions?.[pkg.version]
    if (!published) continue
    assert.equal(published.dist.integrity, pkg.integrity, pkg.name + ': npm integrity mismatch')
    if (remote['dist-tags']?.alpha === pkg.version) return
  }
  throw Error(pkg.name + ': alpha publication not confirmed')
}

// Upload the libraries together and share one wait. The generator goes out only
// after every library it depends on is publicly available.
export async function release(packages, upload, verify = confirm) {
  const generator = names.at(-1)
  for (const group of [
    packages.filter(p => p.name !== generator),
    packages.filter(p => p.name === generator),
  ]) {
    for (const pkg of group) await upload(pkg)
    await Promise.all(group.map(pkg => verify(pkg)))
  }
}

// npmjs.com shows the version tagged latest. Keep it on a stable release if one exists.
// Runs after every upload, so a missing dist-tag permission never blocks a publication.
export async function promote(packages, setLatest, read = lookup) {
  const failed = []
  for (const pkg of packages) {
    const latest = (await read(pkg.name))['dist-tags']?.latest
    if (latest === pkg.version) continue
    if (latest && !alpha.test(latest)) {
      console.log(pkg.name + ': keeping latest on ' + latest)
      continue
    }
    try { await setLatest(pkg) } catch { failed.push(pkg.name) }
  }
  if (failed.length) throw Error('Published, but latest was not updated for ' + failed.join(', ') +
    '. Enable "Allow npm dist-tag" in each trusted publisher on npm and re-run the failed job.')
}

if (import.meta.main) {
  const { version, private: isPrivate } = JSON.parse(await readFile('package.json', 'utf8'))
  assert(isPrivate)
  const live = process.argv[2] === '--publish'
  if (live) {
    authorize(process.env, version)
    checkNpmVersion(runNpm(['--version'], { encoding: 'utf8' }))
    if (process.env.GITHUB_ACTIONS === 'true') {
      assert(process.env.TESSURIX_MANIFEST_SHA256, 'TESSURIX_MANIFEST_SHA256 is required in GitHub Actions')
    }
  }
  const files = await artifacts('.tessurix/npm', version)
  // npm accepts a trusted publisher only for a package that exists. Finds it before the first upload.
  if (live) for (const { name } of files) assert((await lookup(name)).versions, name + ' is not on npm yet. See "Nome novo no npm" in LANCAMENTO.md')
  const pending = live ? await plan(files) : files
  const upload = pkg => runNpm([
    'publish', pkg.file, '--registry', registry, '--access', 'public', '--tag', 'alpha',
    '--ignore-scripts', ...(live ? ['--provenance'] : ['--dry-run', '--offline']),
  ], { stdio: 'inherit' })
  await release(pending, upload, live ? confirm : () => {})
  if (live) await promote(files, pkg => runNpm([
    'dist-tag', 'add', pkg.name + '@' + pkg.version, 'latest', '--registry', registry,
  ], { stdio: 'inherit' }))
  console.log(live ? 'Published or verified' : 'Dry run completed', version)
}
