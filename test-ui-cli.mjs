import {
  mkdtempDisposableSync,
  mkdirSync,
  copyFileSync,
  readFileSync,
  appendFileSync,
  existsSync,
} from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const temp = mkdtempDisposableSync('.tessurix/cli-')
try {
  const root = temp.path
  mkdirSync(join(root, 'src'))
  for (const path of ['package.json', 'src/runtime.ts', 'src/style.css', 'tsconfig.json'])
    copyFileSync(path, join(root, path))
  const cli = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, ['tools/tessurix.mjs', ...args, '--cwd', root, '--json'], {
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    )
  assert.equal(cli('doctor').components, 67)
  assert.equal(cli('init').changes.length, 1)
  // The components, and the code of data-table.
  assert.equal(cli('add', '--all', '--dry-run').changes.length, 69)
  assert.deepEqual(
    cli('add', 'data-table', '--dry-run').changes.map((c) => c.path).sort(),
    ['src/components/ui/data-table.tsx', 'src/table-classic-types.ts', 'src/table-classic.ts'],
  )
  assert.deepEqual(
    cli('add', 'command', '--dry-run').changes.map((c) => c.path),
    ['src/components/ui/command.tsx', 'src/components/ui/combobox.tsx'],
  )
  const button = join(root, 'src/components/ui/button.tsx')
  assert(!existsSync(button))
  assert.throws(() => cli('add', 'button', '../x'))
  assert(!existsSync(button))
  assert.equal(cli('add', '--all').changes.length, 69)
  assert.equal(cli('add', '--all').changes.length, 0)
  assert.match(readFileSync(button, 'utf8'), /\.\.\/\.\.\/runtime\.js/)
  appendFileSync(button, '\n// editado')
  assert.throws(() => cli('add', 'button'))
  assert.match(readFileSync(button, 'utf8'), /editado/)
  cli('add', 'button', '--force')
  assert(!readFileSync(button, 'utf8').includes('editado'))
  cli('theme', 'contrast')
  cli('theme', 'light')
  const css = readFileSync(join(root, 'src/style.css'), 'utf8')
  assert.equal(css.match(/tessurix-default/g).length, 1)
  cli('theme', 'system')
  assert(!readFileSync(join(root, 'src/style.css'), 'utf8').includes('tessurix-default'))
  execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', root], { stdio: 'inherit' })
  console.log('OK · CLI, 67 arquivos TSX, temas e proteção de alterações')
} finally {
  temp.remove()
}
