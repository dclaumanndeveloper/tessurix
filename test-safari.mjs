import { Builder, By, Key } from 'selenium-webdriver'
import axe from 'axe-core'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { server } from './server.mjs'
if (process.platform !== 'darwin')
  throw Error('Safari requires macOS and safaridriver with Remote Automation enabled.')
const driver = await new Builder().forBrowser('safari').build()
try {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  await driver.get('http://127.0.0.1:' + server.address().port + '/ui')
  await driver.wait(
    () => driver.executeScript("return performance.getEntriesByName('tessurix:boot').length>0"),
    15000,
  )
  const elements = await driver.findElements(By.css('[data-example]'))
  assert.equal(elements.length, 67)
  const find = (selector) => driver.findElement(By.css(selector))
  const trigger = await find('[data-example=Dialog] .tx-btn')
  await trigger.sendKeys(Key.ENTER)
  const modal = await find('[data-example=Dialog] dialog')
  assert(await modal.isDisplayed())
  await driver.actions().sendKeys(Key.ESCAPE).perform()
  await driver.wait(async () => !(await modal.isDisplayed()), 3000)
  assert(await driver.executeScript('return document.activeElement===arguments[0]', trigger))
  await find('[role=tab]').sendKeys(Key.ARROW_RIGHT)
  assert.equal(
    await driver.executeScript('return document.activeElement.textContent.trim()'),
    'Engenharia',
  )
  const input = await find('#team')
  await input.sendKeys('Eng', Key.ENTER)
  assert.equal(await input.getAttribute('value'), 'Engenharia')
  const menuTrigger = await find('[data-example=DropdownMenu] button[aria-controls]')
  await menuTrigger.click()
  await driver.actions().sendKeys(Key.ESCAPE).perform()
  assert.equal(await menuTrigger.getAttribute('aria-expanded'), 'false')
  assert(await driver.executeScript('return document.activeElement===arguments[0]', menuTrigger))
  const accordionSummary = await find('[data-example=Accordion] summary')
  const accordionDetails = await find('[data-example=Accordion] details')
  const wasOpen = await accordionDetails.getAttribute('open')
  await accordionSummary.click()
  assert.notEqual(await accordionDetails.getAttribute('open'), wasOpen)
  const switchInput = await find('[data-example=Switch] input[role=switch]')
  await switchInput.click()
  assert.equal(await switchInput.isSelected(), true)
  const result = {
    browser: (await driver.getCapabilities()).getBrowserVersion(),
    examples: elements.length,
    issues: {},
  }
  await driver.executeScript(axe.source)
  for (const theme of ['light', 'dark', 'contrast']) {
    await driver.executeScript(
      "const select=document.querySelector('.tx-gallery select');select.value=arguments[0];select.dispatchEvent(new Event('change'))",
      theme,
    )
    const issues = await driver.executeAsyncScript(`
      const done=arguments[arguments.length-1]
      window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})
        .then(r=>done(r.violations.map(v=>({id:v.id,count:v.nodes.length}))),err=>done([String(err)]))
    `)
    result.issues[theme] = issues
  }
  writeFileSync('.tessurix/safari-results.json', JSON.stringify(result, null, 2))
  assert.deepEqual(result.issues, { light: [], dark: [], contrast: [] })
  console.log(result)
} finally {
  await driver.quit()
  server.close()
}
