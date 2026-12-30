// Nothing that tessurix dev starts stays after it, also when the system ends it without a signal that it can hear.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { installedApp } from './tools/installed-app.mjs'

const { app, root, cli, put, remove } = await installedApp('dev-end', { '@types/node': '^24', '@typescript/native': 'npm:typescript@^7' })
const spec = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
/** The processes of the app. All of them have its folder, which has a unique name, in the command. */
const running = () => {
  const [command, ...args] =
    process.platform === 'win32'
      ? ['powershell', '-NoProfile', '-Command', "Get-CimInstance Win32_Process | ForEach-Object { '' + $_.ProcessId + ' ' + $_.CommandLine }"]
      : ['ps', '-Aww', '-o', 'pid=,args=']
  const { status, stdout, stderr } = spawnSync(command, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26 })
  assert.equal(status, 0, stderr)
  return stdout.split('\n').map((line) => line.trim()).filter((line) => line.includes(basename(root)))
}
const checks = (list) => list.filter((line) => line.includes('--watch'))

try {
  // The message of this error says that the first check ended.
  await put('src/errado.ts', "export const errado: number = 'x'\n")
  for (const native of [false, true]) {
    await put('package.json', JSON.stringify({ ...spec, tessurix: { ...spec.tessurix, typescript: { native } } }))
    for (const signal of ['SIGKILL', 'SIGTERM']) {
      const name = (native ? 'TypeScript 7' : 'TypeScript 5.9') + ', ' + signal
      const child = spawn(process.execPath, [cli, 'dev'], { cwd: app, env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
      let log = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (log += data))
      const exit = once(child, 'exit')
      for (let n = 0; n < 600 && !(/Tessurix dev \d+/.test(log) && /errado\.ts\(1,14\): error TS2322/.test(log)); n++) {
        assert.ok(child.exitCode === null && child.signalCode === null, name + ': ' + log)
        await sleep(100)
      }
      assert.match(log, /errado\.ts\(1,14\): error TS2322/, name)
      assert.ok(checks(running()).length, name + ': the type checker watches the files')
      child.kill(signal)
      await exit
      let left = running()
      for (const end = Date.now() + 5000; left.length && Date.now() < end; left = running()) await sleep(100)
      assert.deepEqual(left, [], name)
    }
  }
  console.log('OK the end of tessurix dev: no process stays')
} finally {
  for (const line of running())
    try {
      process.kill(Number.parseInt(line, 10), 'SIGKILL')
    } catch {}
  await remove()
}
