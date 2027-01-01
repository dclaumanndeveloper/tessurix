import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { artifacts, authorize, checkNpmVersion, confirm, names, plan, promote, release } from './tools/publish-alpha.mjs'

const version = '0.6.0-alpha.10'
const env = {
  GITHUB_REPOSITORY: 'dclaumanndeveloper/tessurix',
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REF: 'refs/tags/v' + version,
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://example.invalid',
}

test('only the matching repository, tag, push and OIDC context can publish', () => {
  authorize(env, version)
  for (const change of [
    { GITHUB_REPOSITORY: 'fork/tessurix' },
    { GITHUB_EVENT_NAME: 'pull_request' },
    { GITHUB_REF: 'refs/heads/main' },
    { GITHUB_REF: 'refs/tags/v0.6.0-alpha.9' },
    { ACTIONS_ID_TOKEN_REQUEST_URL: '' },
  ]) assert.throws(() => authorize({ ...env, ...change }, version))
})

test('only the eight validated archives are eligible, generator last', async () => {
  const root = JSON.parse(await readFile('package.json'))
  const raw = await readFile('.tessurix/npm/alpha-packages.json')
  const digest = createHash('sha256').update(raw).digest('hex')
  const files = await artifacts('.tessurix/npm', root.version, digest)
  assert.equal(files.length, 8)
  assert.equal(files.at(-1).name, 'create-tessurix')
  assert.deepEqual(await plan(files, async () => ({})), files)
  await assert.rejects(artifacts('.tessurix/npm', root.version, '0'.repeat(64)), /Manifest digest mismatch/)
  await assert.rejects(artifacts('.tessurix/npm', '0.6.0'))
})

test('require npm >= 11.21.0 before publishing', () => {
  for (const ok of ['11.21.0', '11.22.1', '12.0.0']) checkNpmVersion(ok)
  for (const old of ['11.20.9', '10.9.0', 'invalid']) assert.throws(() => checkNpmVersion(old))
})

test('reject tampering before any upload', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'tx-check-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const report = JSON.parse(await readFile('.tessurix/npm/alpha-packages.json'))
  await writeFile(join(dir, 'alpha-packages.json'), JSON.stringify(report))
  for (const p of report.packages) await writeFile(join(dir, p.filename), 'changed')
  await assert.rejects(artifacts(dir, report.version), /\.tgz/)
})

test('resume only byte-identical uploads, avoid alpha downgrade and stop on registry failure', async () => {
  const runtime = { name: '@tessurix/runtime', version, integrity: 'sha512-test' }
  const cli = { ...runtime, name: '@tessurix/cli' }
  const published = {
    'dist-tags': { alpha: version },
    versions: { [version]: { dist: { integrity: runtime.integrity } } },
  }
  const lookup = async name => name === runtime.name
    ? published
    : { 'dist-tags': { alpha: '0.6.0-alpha.9' } }
  assert.deepEqual(await plan([runtime, cli], lookup), [cli])
  let reads = 0
  await confirm(runtime, async () => ++reads === 1 ? {} : published, async () => {})
  assert.equal(reads, 2)
  await assert.rejects(confirm(cli, lookup, async () => {}), /not confirmed/)
  await assert.rejects(plan([{ ...runtime, integrity: 'changed' }], lookup), /different archive/)
  await assert.rejects(plan([cli], async () => ({ 'dist-tags': { alpha: '0.6.0-alpha.11' } })), /downgrade/)
  await assert.rejects(plan([cli], async () => { throw Error('offline') }), /offline/)
})

test('wait through npm processing plus its metadata cache', async () => {
  const pkg = { name: '@tessurix/runtime', version, integrity: 'sha512-test' }
  let elapsed = 0
  await confirm(pkg, async () => elapsed < 8 * 60_000 ? {} : {
    'dist-tags': { alpha: version },
    versions: { [version]: { dist: { integrity: pkg.integrity } } },
  }, async ms => { elapsed += ms })
  assert(elapsed >= 8 * 60_000)
})

test('publish the generator only after every library is confirmed', async () => {
  const packages = names.map(name => ({ name }))
  const uploads = []
  const verified = []
  await release(packages, pkg => {
    if (pkg.name === 'create-tessurix') assert.deepEqual(verified, names.slice(0, -1))
    uploads.push(pkg.name)
  }, async pkg => { verified.push(pkg.name) })
  assert.deepEqual(uploads, names)
  assert.deepEqual(verified, names)

  uploads.length = 0
  await assert.rejects(release(packages, pkg => { uploads.push(pkg.name) },
    async () => { throw Error('not confirmed') }), /not confirmed/)
  assert.deepEqual(uploads, names.slice(0, -1))
})

test('move latest to the new alpha, keep stable releases and report every failure', async () => {
  const packages = names.map(name => ({ name, version }))
  const tags = latest => async () => ({ 'dist-tags': { latest } })
  const updated = []
  const set = pkg => { updated.push(pkg.name) }
  await promote(packages, set, tags('0.6.0-alpha.2'))
  assert.deepEqual(updated, names)
  await promote(packages, set, tags(version))
  await promote(packages, set, tags('1.0.0'))
  assert.equal(updated.length, names.length)
  let attempts = 0
  await assert.rejects(promote(packages, () => { attempts++; throw Error('forbidden') },
    tags('0.6.0-alpha.2')), /Allow npm dist-tag/)
  assert.equal(attempts, names.length)
})
