import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
const pnpm = process.env.npm_execpath
const report = []
function test(name, command, args, enabled = true) {
  if (!enabled) {
    report.push({ name, status: 'unsupported' })
    return
  }
  const result = spawnSync(command, args, { stdio: 'inherit', windowsHide: true })
  report.push({ name, status: result.status === 0 ? 'passed' : 'failed' })
}
function node(file, ...args) {
  test([file, ...args].join(' '), process.execPath, [file, ...args])
}
test('rust', 'cargo', ['test', '--locked', '--manifest-path', 'compiler/Cargo.toml'])
test('lint', process.execPath, [pnpm, 'run', 'lint'])
test('build', process.execPath, [pnpm, 'run', 'build'])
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
    node(file)
  node('tools/redis.mjs', 'test-infra.mjs')
  node('tools/redis.mjs', 'test-cache.mjs')
  node('tools/redis.mjs', 'test-phase5.mjs')
  for (const browser of ['edge', 'firefox', 'webkit']) node('test-ui.mjs', browser)
  node('test-virtual-reader.mjs')
  node('tools/check-ui-api.mjs')
  node('tools/docs.mjs')
  node('tools/packages.mjs')
  if (report.at(-1).status === 'passed') {
    node('tools/alpha-check.mjs')
    node('test-release.mjs')
    node('test-foundations.mjs')
    node('test-applications.mjs')
    node('test-delivery.mjs')
    node('test-react.mjs')
    node('test-migration.mjs')
    node('test-migration-server.mjs')
    node('test-migration-auth.mjs')
    node('test-migration-i18n.mjs')
    node('test-migration-intl.mjs')
    node('test-pages.mjs')
    node('test-migration-pages.mjs')
    node('test-tooling.mjs')
    node('test-commands.mjs')
    node('test-details.mjs')
    node('test-metadata-files.mjs')
    node('test-common-forms.mjs')
    node('test-context.mjs')
    node('test-suspense.mjs')
    node('test-generate.mjs')
    node('test-migration-clerk.mjs')
    node('test-migration-i18next.mjs')
    node('test-static-params.mjs')
    node('test-loaders.mjs')
    node('test-migration-loaders.mjs')
    node('test-migration-gaps.mjs')
    node('test-migration-patterns.mjs')
    node('test-migration-rest.mjs')
    node('test-packages.mjs')
    node('test-components.mjs')
    node('test-next-packages.mjs')
    node('test-server-extras.mjs')
    node('test-auto-static.mjs')
    node('test-migration-static.mjs')
    node('test-migration-services.mjs')
    node('test-migration-data.mjs')
    node('test-migration-libraries.mjs')
    node('test-migration-tools.mjs')
    node('test-migration-styles.mjs')
    node('test-own-packages.mjs')
    node('test-own-queries.mjs')
    node('test-own-fields.mjs')
    node('test-own-helpers.mjs')
    node('test-own-motion.mjs')
    node('test-own-drag.mjs')
    node('test-globs.mjs')
    node('test-configs.mjs')
    node('test-build-mode.mjs')
    node('test-build-cache.mjs')
    node('test-native-types.mjs')
    node('test-client-tests.mjs')
    node('test-own-env.mjs')
    node('test-own-email.mjs')
    node('test-own-chat.mjs')
    node('test-docs.mjs')
    node('test-guides.mjs')
    node('test-parity.mjs')
    node('test-drawing.mjs')
    node('test-hosting.mjs')
    node('test-content.mjs')
    node('test-segments.mjs')
    node('test-i18n.mjs')
    node('test-intl.mjs')
    node('test-extras.mjs')
    node('test-options.mjs')
    node('test-images.mjs')
    node('test-auth.mjs')
    node('test-login.mjs')
    node('test-server-api.mjs')
    node('test-client-actions.mjs')
    node('test-promises.mjs')
    node('test-drawn-actions.mjs')
    node('tools/redis.mjs', 'test-server-api.mjs')
    node('tools/redis.mjs', 'test-partial.mjs')
  }
  test(
    'NVDA',
    process.execPath,
    ['test-nvda.mjs'],
    process.platform === 'win32' && existsSync('.tessurix/nvda-a11y/portable/nvda.exe'),
  )
  test('Safari', process.execPath, ['test-safari.mjs'], process.platform === 'darwin')
  if (
    report.find((r) => r.name === 'NVDA').status !== 'unsupported' && existsSync('nvda-results.json') &&
    report.filter((r) => r.name.startsWith('test-ui.mjs')).every((r) => r.status === 'passed')
  )
    node('tools/ui-report.mjs')
  node('tools/build-vercel.mjs', '--portable')
  if (report.at(-1).status === 'passed') {
    node('test-vercel.mjs')
    node('test-phase4.mjs', '--compare')
  }
  test('restore local build', process.execPath, [pnpm, 'run', 'build'])
}
console.table(report)
writeFileSync('test-results.json', JSON.stringify({ at: new Date(), report }, null, 2) + '\n')
if (report.some((r) => r.status === 'failed')) process.exitCode = 1
