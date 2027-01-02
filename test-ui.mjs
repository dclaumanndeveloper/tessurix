import { writeFileSync } from 'node:fs'
import { server } from './server.mjs'
import { chromium, firefox, webkit } from 'playwright'
import axe from 'axe-core'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const names = JSON.parse(execFileSync(process.execPath, ['tools/tessurix.mjs', 'list', '--json']))
assert.equal(names.length, 67)
assert.equal(
  JSON.parse(
    execFileSync(process.execPath, ['tools/tessurix.mjs', 'add', '--all', '--dry-run', '--json']),
  ).dryRun,
  true,
)
const engine = process.argv[2] ?? 'edge'
const browsers = { edge: chromium, firefox, webkit }
if (!Object.hasOwn(browsers, engine)) throw Error('Expected edge, firefox or webkit')
const browser = await browsers[engine].launch(
  engine === 'edge' ? { channel: process.env.BROWSER_CHANNEL || 'msedge' } : {},
)
console.log(engine, browser.version())
try {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = 'http://127.0.0.1:' + server.address().port
  const page = await browser.newPage({ viewport: { width: 1280, height: 880 } })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e.message, e.stack)
    errors.push(e.message)
  })
  const res = await page.goto(base + '/ui')
  assert.equal(res.status(), 200)
  const count = await page.locator('[data-example]').count()
  assert.equal(count, names.length)
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length > 0)
  const example = (name) => page.locator('[data-example="' + name + '"]')
  const focus = (loc) => loc.evaluate((el) => el === document.activeElement)
  const open = example('Dialog').getByRole('button', { name: 'Abrir diálogo' })
  await open.focus()
  await page.keyboard.press('Enter')
  assert(await page.locator('dialog[open]').isVisible())
  await page.keyboard.press('Escape')
  assert(await focus(open))
  const tabs = example('Tabs').getByRole('tab')
  await tabs.first().focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true')
  assert(await focus(tabs.nth(1)))
  const combo = example('Combobox').locator('input')
  await combo.fill('Eng')
  await combo.press('Enter')
  assert.equal(await combo.inputValue(), 'Engenharia')
  const menu = example('DropdownMenu').getByRole('button', { name: 'Escolher área' })
  await menu.focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  assert(await focus(menu))
  await example('DataTable').getByRole('button', { name: 'Tarefas' }).click()
  assert.equal(await example('DataTable').locator('tbody td').first().innerText(), 'Produto')
  const grid = example('DataTable')
  await grid.getByRole('checkbox', { name: 'Selecionar página' }).check()
  assert.match(await grid.locator('output').innerText(), /2 selecionados/)
  await grid.getByRole('button', { name: 'Próxima' }).click()
  assert.equal(await grid.locator('tbody tr:visible').count(), 1)
  await grid.locator('summary').click()
  await grid.getByRole('checkbox', { name: 'Tarefas' }).uncheck()
  assert.equal(await grid.locator('tbody td:visible').count(), 1)
  await grid.getByRole('checkbox', { name: 'Tarefas' }).check()
  await grid.getByRole('searchbox').fill('zzz')
  assert.match(await grid.locator('output').innerText(), /Nenhum resultado/)
  await grid.getByRole('searchbox').fill('')
  await grid.locator('summary').click()
  const details = example('Accordion').locator('summary')
  await details.first().focus()
  await page.keyboard.press('End')
  assert(await focus(details.last()))
  const group = example('ToggleGroup').locator('[aria-pressed]')
  await group.first().focus()
  await page.keyboard.press('ArrowRight')
  assert(await focus(group.nth(1)))
  const otp = example('InputOTP').locator('input')
  await otp.fill('123-456')
  assert.equal(await otp.inputValue(), '123456')
  const day = example('Calendar').locator('[data-date="2026-12-20"]')
  await day.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  assert.equal(await example('Calendar').locator('input').inputValue(), '2026-12-21')
  await example('Sonner').getByRole('button', { name: 'Notificar' }).click()
  assert.match(await example('Sonner').getByRole('log').innerText(), /Projeto criado/)
  const graph = example('Chart')
  await graph.locator('canvas').waitFor()
  await graph.locator('summary').click()
  assert.equal(await graph.getByRole('row').count(), 4)
  await graph.locator('summary').click()
  const triggerPanel = example('Sidebar').getByRole('button', { name: 'Projetos recentes' })
  await triggerPanel.click()
  assert.equal(await triggerPanel.getAttribute('aria-expanded'), 'false')
  await triggerPanel.click()
  for (const name of ['Drawer', 'Sheet', 'AlertDialog']) {
    const btn = example(name).locator('.tx-overlay>button')
    await btn.focus()
    await page.keyboard.press('Enter')
    await example(name).locator('dialog[open]').waitFor()
    await page.keyboard.press('Escape')
    await example(name).locator('dialog[open]').waitFor({ state: 'hidden' })
    assert(await focus(btn))
  }
  const pop = example('Popover').locator('[popovertarget]')
  await pop.focus()
  await page.keyboard.press('Enter')
  await example('Popover').locator('[popover]').waitFor()
  await page.keyboard.press('Escape')
  await example('Popover').locator('[popover]').waitFor({ state: 'hidden' })
  const menuItems = example('Menubar').getByRole('menuitem')
  await menuItems.first().focus()
  await page.keyboard.press('End')
  assert(await focus(menuItems.last()))
  const toggle = example('Toggle').locator('[aria-pressed]')
  await toggle.press('Space')
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  for (const name of ['Switch', 'Checkbox']) {
    const box = example(name).locator('input')
    await box.press('Space')
    assert(await box.isChecked())
  }
  for (const name of ['Select', 'NativeSelect']) {
    const select = example(name).locator('select')
    await select.selectOption('Produto')
    assert.equal(await select.inputValue(), 'Produto')
  }
  const missingSlots = await page
    .locator('[data-example]')
    .evaluateAll((items) =>
      items.filter((x) => !x.querySelector('[data-slot]')).map((x) => x.dataset.example),
    )
  assert.deepEqual(missingSlots, [])
  const resize = example('Resizable').getByRole('separator').first()
  await resize.focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await resize.getAttribute('aria-valuenow'), '51')
  const second = example('Resizable').getByRole('separator').last()
  await second.press('ArrowRight')
  assert.equal(await second.getAttribute('aria-valuenow'), '25')
  await menu.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  const check = example('DropdownMenu').getByRole('menuitemcheckbox')
  assert(await focus(check))
  await check.press('Space')
  assert.equal(await check.getAttribute('aria-checked'), 'true')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  assert(await focus(menu))
  // DropdownMenu: aria-controls on submenu trigger + clicking open trigger closes without reopening
  await menu.click()
  const menuPanel = page.locator('#' + (await menu.getAttribute('aria-controls')))
  await menuPanel.waitFor({ state: 'visible' })
  const subTrigger = menuPanel.locator('[aria-haspopup="menu"]').first()
  const subId = await subTrigger.getAttribute('aria-controls')
  assert(subId, 'submenu trigger must define aria-controls')
  assert.equal(await menuPanel.locator('[id="' + subId + '"][role="menu"]').count(), 1)
  await menu.click()
  await page.waitForFunction((el) => el.getAttribute('aria-expanded') === 'false', await menu.elementHandle())
  assert.equal(await menu.getAttribute('aria-expanded'), 'false')
  assert.equal(await menuPanel.evaluate((el) => el.matches(':popover-open')), false)
  // Tooltip: popover="manual", hoverable grace period, and Escape dismiss without button focus
  const tipBox = example('Tooltip')
  const tipBtn = tipBox.locator('button[aria-describedby]')
  const tipEl = tipBox.locator('[role="tooltip"]')
  assert.equal(await tipEl.getAttribute('popover'), 'manual')
  await tipBtn.scrollIntoViewIfNeeded()
  await tipBtn.hover()
  await tipEl.waitFor({ state: 'visible' })
  await tipEl.hover()
  await page.waitForTimeout(220)
  assert.equal(await tipEl.evaluate((el) => el.matches(':popover-open')), true)
  await page.mouse.move(0, 0)
  await tipEl.waitFor({ state: 'hidden' })
  await tipBtn.hover()
  await tipEl.waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await tipEl.waitFor({ state: 'hidden' })
  const picker = example('DatePicker')
  await picker.locator('[popovertarget]').click()
  await picker.locator('[data-date="2026-12-31"]').click()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  assert.deepEqual(await picker.locator('input').evaluateAll((nodes) => nodes.map((x) => x.value)), [
    '2026-12-31',
    '2027-01-01',
  ])
  assert(await focus(picker.locator('[popovertarget]')))
  await triggerPanel.press('Control+b')
  assert.equal(await triggerPanel.getAttribute('aria-expanded'), 'false')
  await triggerPanel.click()
  await example('Drawer').locator('.tx-overlay>button').click()
  const grip = example('Drawer').getByRole('slider')
  await grip.press('End')
  assert.equal(await grip.getAttribute('aria-valuenow'), '95')
  await page.keyboard.press('Escape')
  assert.equal(await example('InputOTP').locator('[data-digit]').count(), 6)
  const custom = example('Select').locator('#area-custom')
  await custom.fill('Pro')
  await custom.press('Enter')
  assert.equal(await custom.inputValue(), 'Produto')
  const fav = toggle
  await fav.press('Space')
  assert.equal(await fav.getAttribute('aria-pressed'), 'false')
  const carousel = example('Carousel').locator('[data-slot=carousel]')
  await carousel.focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await carousel.locator('[data-slide]:visible').innerText(), 'Engenharia')
  const form = example('Questionnaire')
  await form.getByRole('radio').first().check()
  await form.getByRole('button', { name: 'Continuar' }).click()
  assert.equal(await form.getByRole('checkbox').count(), 2)
  await form.getByRole('button', { name: 'Voltar' }).click()
  assert(await form.getByRole('radio').first().isChecked())
  const command = example('Command').getByRole('combobox')
  await command.fill('sal')
  await command.press('Enter')
  assert.equal(await command.inputValue(), '')
  const attach = example('Attachment')
  await attach
    .locator('input')
    .setInputFiles({ name: 'demo.txt', mimeType: 'text/plain', buffer: Buffer.from('ok') })
  assert.match(await attach.locator('output').innerText(), /demo.txt/)
  await attach.getByRole('button', { name: 'Remover arquivos' }).click()
  assert.equal(await attach.locator('output').innerText(), '')
  const theme = page.getByRole('combobox', { name: 'Tema', exact: true })
  const failures = []
  const audit = []
  const search = page.getByRole('searchbox', { name: 'Filtrar componentes' })
  await search.fill('alert-dialog')
  assert.equal(await page.locator('[data-example]:visible').count(), 1)
  await search.fill('')
  await page.evaluate(axe.source)
  async function auditState(mode) {
    const issues = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
        })
      ).violations.map((v) => [
        v.id,
        v.nodes.length,
        v.nodes[0].target,
        v.nodes[0].failureSummary?.slice(0, 140),
      ]),
    )
    audit.push({ mode, issues })
    if (issues.length) failures.push({ mode, issues })
  }
  for (const mode of ['light', 'dark', 'contrast']) {
    await theme.selectOption(mode)
    await auditState(mode)
    await menu.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    assert(await focus(check))
    await auditState(mode + '-submenu')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await picker.locator('[popovertarget]').click()
    await picker.locator('[data-date="2026-12-19"]').click()
    await auditState(mode + '-calendar')
    await page.keyboard.press('Escape')
    await example('Drawer').locator('.tx-overlay>button').click()
    await auditState(mode + '-drawer')
    await page.keyboard.press('Escape')
  }
  console.log('axe', JSON.stringify(failures))
  await theme.selectOption('dark')
  await page.reload()
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  await page.screenshot({ path: '.tessurix/ui-' + engine + '-desktop.png' })
  await page.setViewportSize({ width: 320, height: 700 })
  await theme.selectOption('light')
  await page.screenshot({ path: '.tessurix/ui-' + engine + '-mobile.png' })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await triggerPanel.click()
  await example('Sidebar').locator('dialog[open]').waitFor()
  await page.keyboard.press('Escape')
  assert(await focus(triggerPanel))

  const ssrPage = await browser.newPage({ javaScriptEnabled: false })
  try {
    const ssrUi = await ssrPage.goto(base + '/ui')
    assert.equal(ssrUi.status(), 200)
    const holiday = ssrPage.locator(
      '[data-example="Calendar"] [data-date="2026-12-25"].underline[data-modifiers="holiday"] strong',
    )
    assert.equal(await holiday.innerText(), '25')
    const ssrAdv = await ssrPage.goto(base + '/ui-advanced')
    assert.equal(ssrAdv.status(), 200)
    assert.match(await ssrPage.locator('body').innerText(), /Design/)
    assert.match(await ssrPage.locator('table').first().textContent(), /Pontos e metas/)
  } finally {
    await ssrPage.close()
  }

  await page.setViewportSize({ width: 1280, height: 880 })
  const advRes = await page.goto(base + '/ui-advanced')
  assert.equal(advRes.status(), 200)
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length > 0)

  // Multiple Sidebars: scoped Ctrl/Cmd+B shortcut
  const side1 = page.getByRole('button', { name: 'Primeiro painel' })
  const side2 = page.getByRole('button', { name: 'Segundo painel' })
  await side1.focus()
  await page.keyboard.press('Control+b')
  assert.equal(await side1.getAttribute('aria-expanded'), 'false')
  assert.equal(await side2.getAttribute('aria-expanded'), 'true')
  await side2.focus()
  await page.keyboard.press('Control+b')
  assert.equal(await side2.getAttribute('aria-expanded'), 'false')

  // Radix Select via reactView + controlled() sync
  const radixTrigger = page.getByRole('combobox', { name: 'Escolha uma área' })
  await radixTrigger.waitFor()
  assert.match(await radixTrigger.innerText(), /Design/)
  await radixTrigger.click()
  await page.getByRole('option', { name: 'Engenharia' }).click()
  // Let the select finish returning focus before starting the next keyboard interaction.
  await page.waitForFunction(
    () => document.activeElement?.getAttribute('aria-label') === 'Escolha uma área' &&
      document.activeElement.getAttribute('aria-expanded') === 'false',
  )
  assert(await focus(radixTrigger))
  const stepBtn = page.getByRole('button', { name: /Avançar de/ })
  assert.equal(await stepBtn.innerText(), 'Avançar de Engenharia')
  await stepBtn.focus()
  await page.keyboard.press('Enter')
  assert.equal(await stepBtn.innerText(), 'Avançar de Design')
  assert(await focus(stepBtn))
  assert.match(await radixTrigger.innerText(), /Design/)

  // Recharts inside Chart.plot + fallback table
  const rechartSvg = page.locator('.recharts-wrapper svg').first()
  await rechartSvg.waitFor()
  const svgBox = await rechartSvg.boundingBox()
  assert(svgBox && svgBox.width > 0 && svgBox.height > 0)
  const advChart = page.locator('[data-slot="chart"]').first()
  await advChart.locator('summary').click()
  assert.equal(await advChart.getByRole('row').count(), 4)
  await advChart.locator('summary').click()

  // DataTable grouping, column visibility while grouped, and inline editing
  const grouped = page.locator('[data-slot="data-table"]').nth(0)
  const designGroup = grouped.locator('[data-group-toggle="Design"]')
  assert.equal(await grouped.locator('[data-group-toggle]').count(), 3)
  await designGroup.click()
  assert.equal(await designGroup.getAttribute('aria-expanded'), 'false')
  await designGroup.click()
  assert.equal(await designGroup.getAttribute('aria-expanded'), 'true')
  await grouped.locator('summary').click()
  await grouped.getByRole('checkbox', { name: 'Pontos' }).uncheck()
  assert.equal(await grouped.locator('tr[data-row] td:visible').count(), 6)
  await grouped.getByRole('checkbox', { name: 'Pontos' }).check()
  await grouped.locator('summary').click()
  const editInput = grouped.locator('input[data-edit-row="0"][data-edit-col="1"]')
  await editInput.focus()
  await editInput.fill('99')
  assert.equal(await editInput.inputValue(), '99')
  assert(await focus(editInput))
  await grouped.getByRole('button', { name: 'Pontos' }).click()
  await grouped.getByRole('button', { name: 'Pontos' }).click()
  assert.equal(await grouped.locator('input[data-edit-row="0"][data-edit-col="1"]').inputValue(), '99')

  // DataTable remote pagination & out-of-order abort
  const remoteTable = page.locator('[data-slot="data-table"]').nth(1)
  await page.waitForFunction(() => {
    const out = document.querySelectorAll('[data-slot="data-table"]')[1]?.querySelector('output')
    return out && /6 registros · Página 1 de 3/.test(out.textContent || '')
  })
  await remoteTable.getByRole('button', { name: 'Próxima' }).click()
  await page.waitForFunction(() => {
    const out = document.querySelectorAll('[data-slot="data-table"]')[1]?.querySelector('output')
    return out && /Página 2 de 3/.test(out.textContent || '')
  })
  const remoteSearch = remoteTable.getByRole('searchbox')
  await remoteSearch.fill('atrasado')
  assert(await remoteTable.locator('tbody').evaluate(el=>el.inert))
  await page.waitForTimeout(30)
  await remoteSearch.fill('Design')
  await page.waitForTimeout(500)
  assert.match(await remoteTable.locator('output').innerText(), /2 registros/)
  assert.match(await remoteTable.locator('tbody strong').first().innerText(), /Design/)

  // Axe-core audit on /ui-advanced in light, dark, contrast
  await remoteSearch.fill('')
  await page.waitForFunction(() => {
    const out = document.querySelectorAll('[data-slot="data-table"]')[1]?.querySelector('output')
    return out && /6 registros/.test(out.textContent || '')
  })
  await page.evaluate(axe.source)
  const advancedAudit = []
  for (const mode of ['light', 'dark', 'contrast']) {
    await page.evaluate((m) => {
      document.documentElement.dataset.theme = m
    }, mode)
    const issues = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
        })
      ).violations.map((v) => [
        v.id,
        v.nodes.length,
        v.nodes[0].target,
        v.nodes[0].failureSummary?.slice(0, 140),
      ]),
    )
    advancedAudit.push({ mode, issues })
    if (issues.length) failures.push({ mode: 'advanced-' + mode, issues })
  }
  await page.setViewportSize({ width: 320, height: 700 })
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'light'
  })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

  assert.deepEqual(errors, [])
  assert.equal(failures.length, 0, JSON.stringify(failures))
  writeFileSync(
    '.tessurix/a11y-' + engine + '.json',
    JSON.stringify(
      {
        engine,
        version: browser.version(),
        at: new Date(),
        examples: count,
        audit,
        advancedAudit,
        width: 320,
      },
      null,
      2,
    ),
  )
  console.log('OK · UI, /ui-advanced, teclado, temas, CLI, axe e viewport')
} finally {
  server.close()
  await browser.close()
}
