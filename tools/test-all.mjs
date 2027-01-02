import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
const pnpm = process.env.npm_execpath
const report = []
const limit = 8 * 60_000
const reports = join(tmpdir(), 'tessurix-test-reports')
/** A test that hangs stops here, with what each of its processes was doing. */
async function hung(name, child) {
  const list = spawnSync('ps', ['-eo', 'pid=,ppid=,etime=,stat=,wchan:24=,args='], { encoding: 'utf8' }).stdout.split('\n')
  const own = new Set([child.pid])
  for (const line of [...list, ...list, ...list, ...list]) {
    const [pid, parent] = line.trim().split(/\s+/).map(Number)
    if (own.has(parent)) own.add(pid)
  }
  console.error('PAROU: ' + name + ' passou de ' + limit / 60_000 + ' minutos')
  for (const line of list) if (own.has(Number.parseInt(line, 10))) console.error(line.slice(0, 240))
  // SIGUSR2 ends a process that is not Node.
  const nodes = list.filter((line) => own.has(Number.parseInt(line, 10)) && /(^|\/)node$/.test(line.trim().split(/\s+/)[5])).map((line) => Number.parseInt(line, 10))
  for (const pid of nodes) process.kill(pid, 'SIGUSR2')
  await sleep(10_000)
  const written = readdirSync(reports)
  for (const pid of nodes) if (!written.some((file) => file.includes('.' + pid + '.'))) console.error('Sem relatório, preso fora do loop de eventos: ' + pid)
  for (const file of written) {
    const { header, javascriptStack, nativeStack, libuv } = JSON.parse(readFileSync(join(reports, file), 'utf8'))
    console.error(JSON.stringify({ pid: header.processId, command: header.commandLine, js: javascriptStack, native: nativeStack?.slice(0, 25), handles: libuv.filter((item) => item.is_active) }, null, 1))
  }
  for (const pid of [...own].reverse())
    try {
      process.kill(pid, 'SIGKILL')
    } catch {}
}
function killTree(name, child) {
  console.error('PAROU: ' + name + ' passou de ' + limit / 60_000 + ' minutos')
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  else
    try {
      child.kill('SIGKILL')
    } catch {}
}
async function test(name, command, args, enabled = true) {
  if (!enabled) {
    report.push({ name, status: 'unsupported' })
    return
  }
  // The report of a hung process says where its code stopped.
  const linux = process.platform === 'linux'
  if (linux) rmSync(reports, { recursive: true, force: true })
  if (linux) mkdirSync(reports, { recursive: true })
  const options = [process.env.NODE_OPTIONS, linux && '--report-on-signal --report-directory=' + JSON.stringify(reports)].filter(Boolean).join(' ')
  const child = spawn(command, args, { stdio: 'inherit', windowsHide: true, env: { ...process.env, ...(options && { NODE_OPTIONS: options }) } })
  const timer = setTimeout(() => (linux ? hung(name, child) : killTree(name, child)), limit)
  const code = await new Promise((done) => child.once('error', () => done(1)).once('exit', done))
  clearTimeout(timer)
  report.push({ name, status: code === 0 ? 'passed' : 'failed' })
}
function node(file, ...args) {
  return test([file, ...args].join(' '), process.execPath, [file, ...args])
}
await test('rust', 'cargo', ['test', '--locked', '--manifest-path', 'compiler/Cargo.toml'])
await test('lint', process.execPath, [pnpm, 'run', 'lint'])
await test('build', process.execPath, [pnpm, 'run', 'build'])
if (report.at(-1).status === 'passed') {
  for (const file of [
    'test-architecture.mjs',
    'test-phase2.mjs',
    'test-phase3.mjs',
    'test-phase4.mjs',
    'test.mjs',
    'test-security.mjs',
    'test-isr.mjs',
    'test-reactivity.mjs',
    'test-cache.mjs',
    'test-ui-cli.mjs',
  ])
    await node(file)
  await node('tools/redis.mjs', 'test-infra.mjs')
  await node('tools/redis.mjs', 'test-cache.mjs')
  await node('tools/redis.mjs', 'test-phase5.mjs')
  for (const browser of ['edge', 'firefox', 'webkit']) await node('test-ui.mjs', browser)
  await node('test-virtual-reader.mjs')
  await node('tools/check-ui-api.mjs')
  await node('tools/docs.mjs')
  await node('tools/packages.mjs')
  if (report.at(-1).status === 'passed') {
    await node('tools/alpha-check.mjs')
    await node('test-release.mjs')
    await node('test-foundations.mjs')
    await node('test-applications.mjs')
    await node('test-delivery.mjs')
    await node('test-react.mjs')
    await node('test-migration.mjs')
    await node('test-migration-server.mjs')
    await node('test-migration-auth.mjs')
    await node('test-migration-i18n.mjs')
    await node('test-migration-intl.mjs')
    await node('test-pages.mjs')
    await node('test-migration-pages.mjs')
    await node('test-tooling.mjs')
    await node('test-commands.mjs')
    await node('test-details.mjs')
    await node('test-metadata-files.mjs')
    await node('test-common-forms.mjs')
    await node('test-context.mjs')
    await node('test-suspense.mjs')
    await node('test-generate.mjs')
    await node('test-migration-clerk.mjs')
    await node('test-migration-i18next.mjs')
    await node('test-static-params.mjs')
    await node('test-loaders.mjs')
    await node('test-migration-loaders.mjs')
    await node('test-migration-gaps.mjs')
    await node('test-migration-patterns.mjs')
    await node('test-migration-rest.mjs')
    await node('test-packages.mjs')
    await node('test-components.mjs')
    await node('test-next-packages.mjs')
    await node('test-server-extras.mjs')
    await node('test-auto-static.mjs')
    await node('test-migration-static.mjs')
    await node('test-migration-services.mjs')
    await node('test-migration-data.mjs')
    await node('test-migration-libraries.mjs')
    await node('test-migration-tools.mjs')
    await node('test-migration-styles.mjs')
    await node('test-own-packages.mjs')
    await node('test-primitives.mjs')
    await node('test-own-queries.mjs')
    await node('test-own-fields.mjs')
    await node('test-own-helpers.mjs')
    await node('test-own-small.mjs')
    await node('test-own-dates.mjs')
    await node('test-own-toasts.mjs')
    await node('test-own-panels.mjs')
    await node('test-own-carousel.mjs')
    await node('test-own-lists.mjs')
    await node('test-own-functions.mjs')
    await node('test-own-state.mjs')
    await node('test-own-inputs.mjs')
    await node('test-own-tanstack-form.mjs')
    await node('test-own-parts.mjs')
    await node('test-own-motion.mjs')
    await node('test-own-drag.mjs')
    await node('test-icons.mjs')
    await node('test-icon-sets.mjs')
    await node('test-globs.mjs')
    await node('test-configs.mjs')
    await node('test-build-mode.mjs')
    await node('test-build-cache.mjs')
    await node('test-one-react.mjs')
    await node('test-one-zod.mjs')
    await node('test-dev-pages.mjs')
    await node('test-native-types.mjs')
    await node('test-client-tests.mjs')
    await node('test-own-env.mjs')
    await node('test-own-email.mjs')
    await node('test-own-chat.mjs')
    await node('test-docs.mjs')
    await node('test-guides.mjs')
    await node('test-parity.mjs')
    await node('test-drawing.mjs')
    await node('test-hosting.mjs')
    await node('test-content.mjs')
    await node('test-segments.mjs')
    await node('test-i18n.mjs')
    await node('test-intl.mjs')
    await node('test-extras.mjs')
    await node('test-options.mjs')
    await node('test-images.mjs')
    await node('test-auth.mjs')
    await node('test-login.mjs')
    await node('test-server-api.mjs')
    await node('test-client-actions.mjs')
    await node('test-promises.mjs')
    await node('test-drawn-actions.mjs')
    await node('tools/redis.mjs', 'test-server-api.mjs')
    await node('tools/redis.mjs', 'test-partial.mjs')
  }
  await test(
    'NVDA',
    process.execPath,
    ['test-nvda.mjs'],
    process.platform === 'win32' && existsSync('.tessurix/nvda-a11y/portable/nvda.exe'),
  )
  await test('Safari', process.execPath, ['test-safari.mjs'], process.platform === 'darwin')
  if (
    report.find((r) => r.name === 'NVDA').status !== 'unsupported' && existsSync('nvda-results.json') &&
    report.filter((r) => r.name.startsWith('test-ui.mjs')).every((r) => r.status === 'passed')
  )
    await node('tools/ui-report.mjs')
  await node('tools/build-vercel.mjs', '--portable')
  if (report.at(-1).status === 'passed') {
    await node('test-vercel.mjs')
    await node('test-phase4.mjs', '--compare')
  }
  await test('restore local build', process.execPath, [pnpm, 'run', 'build'])
}
console.table(report)
writeFileSync('test-results.json', JSON.stringify({ at: new Date(), report }, null, 2) + '\n')
if (report.some((r) => r.status === 'failed')) process.exitCode = 1
