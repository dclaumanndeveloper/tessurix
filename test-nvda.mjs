import { chromium, firefox } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { copyFileSync, mkdirSync, writeFileSync, readFileSync, existsSync, mkdtempSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { server } from './server.mjs'
import assert from 'node:assert/strict'
const exe = resolve('.tessurix/nvda-a11y/portable/nvda.exe')
assert(existsSync(exe))
assert(
  !execFileSync('tasklist', ['/FI', 'IMAGENAME eq nvda.exe', '/NH'], { encoding: 'utf8' })
    .toLowerCase()
    .includes('nvda.exe'),
  'Existing NVDA session',
)
const root = mkdtempSync(resolve('.tessurix/nvda-a11y/profile-'))
const output = join(root, 'matches.txt')
const title = 'Tessurix UI ' + randomUUID()
mkdirSync(join(root, 'scratchpad', 'globalPlugins'), { recursive: true })
copyFileSync('tools/nvda-probe.py', join(root, 'scratchpad', 'globalPlugins', 'tessurix.py'))
writeFileSync(
  join(root, 'nvda.ini'),
  '[development]\n\tenableScratchpadDir = True\n[general]\n\tshowWelcomeDialog = False\n\tlanguage = pt_BR\n\tplayStartAndExitSounds = False\n[speech]\n\tsynth = silence\n[update]\n\tautoCheck = False\n\taskedAllowUsageStats = True\n',
)
const nvda = spawn(
  exe,
  [
    '--minimal',
    '--no-sr-flag',
    '--config-path',
    root,
    '--log-level',
    '20',
    '-f',
    join(root, 'diagnostic.log'),
  ],
  { windowsHide: true, env: { ...process.env, TESSURIX_NVDA_OUT: output, TESSURIX_NVDA_TITLE: title } },
)
let browser
try {
  for (let i = 0; i < 50 && !existsSync(output); i++) await wait(400)
  assert(existsSync(output), 'NVDA probe unavailable')
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const results = {}
  for (const engine of ['firefox', 'edge']) {
    browser =
      engine === 'edge'
        ? await chromium.launch({
            headless: false,
            channel: 'msedge',
            args: ['--force-renderer-accessibility'],
          })
        : await firefox.launch({ headless: false })
    const page = await browser.newPage()
    page.setDefaultTimeout(12000)
    const url = 'http://127.0.0.1:' + server.address().port + '/ui'
    // Use the isolated test title from the first accessibility event.
    await page.route(url, async (route) => {
      const response = await route.fetch()
      const body = (await response.text()).replace(
        /<title>[^<]*<\/title>/,
        '<title>' + title + '</title>',
      )
      await route.fulfill({ response, body })
    })
    await page.goto(url)
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length > 0)
    assert.equal(await page.title(), title)
    await page.bringToFront()
    await wait(1500)
    // Match only this test window. Never activate arbitrary browser processes.
    const focusTest = () =>
      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '$target=Get-Process -Name firefox,msedge -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle.StartsWith($env:TX_TEST_TITLE) }; if(@($target).Count -eq 1){[void](New-Object -ComObject WScript.Shell).AppActivate($target.Id)};exit 0',
        ],
        { windowsHide: true, env: { ...process.env, TX_TEST_TITLE: title } },
      )
    focusTest()
    await wait(800)
    const observations = []
    for (const [label, selector] of [
      ['filtrar componentes', '.tx-toolbar input'],
      ['salvar', '[data-example=Button] .tx-btn'],
      ['modo compacto', '.tx-switch'],
      ['abrir diálogo', '[data-example=Dialog] .tx-btn'],
      ['novo projeto', 'Enter'],
      ['abrir diálogo', 'Escape'],
      ['design', '[role=tab]'],
      ['engenharia', 'ArrowRight'],
      ...[
        ['receber avisos', '[data-example=Checkbox] input'],
        ['básico', '[data-example=RadioGroup] input'],
        ['volume', '[data-example=Slider] input'],
        ['use um nome curto', '[data-example=Field] input'],
        ['notas', '[data-example=Textarea] textarea'],
        ['código de seis dígitos', '[data-example=InputOTP] input'],
        ['departamento', '[data-example=Select] select'],
        ['equipe', '[data-example=Combobox] input'],
        ['comandos', '[data-example=Command] input'],
        ['escolher área', '[data-example=DropdownMenu] [aria-haspopup]'],
        ['design', 'ArrowDown'],
        ['engenharia', 'ArrowDown'],
        ['notificações', 'ArrowRight'],
        ['engenharia', 'Escape'],
        ['escolher área', 'Escape'],
        ['prazo', '[data-example=DatePicker] [popovertarget]'],
        ['tamanho do painel', '[data-example=Resizable] [role=separator]'],
        ['área personalizada', '[id=area-custom]'],
        ['abrir gaveta', '[data-example=Drawer] .tx-overlay>button'],
        ['tamanho da gaveta', 'Enter'],
        ['abrir gaveta', 'Escape'],
        ['arquivar', '[data-example=AlertDialog] .tx-btn'],
        ['preferências', '[data-example=Popover] .tx-btn'],
      ],
    ]) {
      // Reassert the test window before the action. A focus change after the
      // action must not be counted as an announcement by the original control.
      await page.bringToFront()
      if (!(await page.evaluate(() => document.hasFocus()))) {
        await page.bringToFront()
        focusTest()
        await page.waitForFunction(() => document.hasFocus())
        await wait(400)
      }
      await page.waitForFunction(() => document.visibilityState === 'visible' && document.hasFocus())
      await wait(250)
      const start = readFileSync(output, 'utf8').length
      if (selector.startsWith('[') || selector.startsWith('.'))
        await page.locator(selector).first().focus()
      else await page.keyboard.press(selector)
      const deadline = Date.now() + 3500
      let hits = []
      do {
        await wait(hits.length ? 200 : 450)
        const data = readFileSync(output, 'utf8').slice(start)
        hits = data
          .slice(0, data.lastIndexOf('\n') + 1)
          .split('\n')
          .filter(Boolean)
          .flatMap(JSON.parse)
      } while (!hits.includes(label) && Date.now() < deadline)
      if (!hits.length) console.warn(engine, label, "no matching speech", await page.evaluate(()=>({focused:document.hasFocus(),visibility:document.visibilityState})))
      await wait(400)
      observations.push({ label, hits: [...new Set(hits)], match: hits.includes(label) })
    }
    results[engine] = observations
    console.log(
      engine,
      observations.filter((x) => x.match).length,
      observations.filter((x) => !x.match).map((x) => x.label),
    )
    await browser.close()
    browser = null
  }
  writeFileSync('nvda-results.json', JSON.stringify(results, null, 2))
  assert(Object.values(results).every((rows) => rows.every((x) => x.match)))
} finally {
  await browser?.close()
  server.close()
  if (existsSync(output) && nvda.exitCode === null)
    execFileSync(exe, ['--quit'], { windowsHide: true, timeout: 8000 })
  else if (nvda.exitCode === null) nvda.kill()
}
