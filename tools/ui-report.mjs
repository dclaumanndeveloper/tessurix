import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const results = {
  browsers: ['edge', 'firefox', 'webkit'].map((n) => read('.tessurix/a11y-' + n + '.json')),
  nvda: Object.entries(read('nvda-results.json')).map(([browser, steps]) => ({
    browser,
    passed: steps.filter((s) => s.match).length,
    total: steps.length,
  })),
  virtualExamples: Object.keys(read('.tessurix/virtual-reader.json')).length,
  safari: 'not run',
  voiceOver: 'not run',
}
for (const browser of results.browsers) {
  assert.equal(browser.audit.length, 12)
  assert.equal(browser.examples, 67)
  assert.equal(browser.advancedAudit.length, 3)
}
writeFileSync('ui-a11y-results.json', JSON.stringify(results, null, 2) + '\n')
console.log(
  results.browsers.map((b) => [
    b.engine,
    b.at,
    b.audit.length + b.advancedAudit.length,
    [...b.audit, ...b.advancedAudit].flatMap((a) => a.issues).length,
  ]),
  results.nvda,
  results.virtualExamples,
)
