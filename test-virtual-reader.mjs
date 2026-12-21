import { JSDOM } from 'jsdom'
import { server } from './server.mjs'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
try {
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/ui')
  assert.equal(response.status, 200)
  const { window } = new JSDOM(await response.text())
  for (const key of Object.getOwnPropertyNames(window)) {
    if (!(key in globalThis) && key !== 'localStorage' && key !== 'sessionStorage')
      globalThis[key] = window[key]
  }
  const { virtual } = await import('@guidepup/virtual-screen-reader')
  const logs = {}
  for (const container of window.document.querySelectorAll('[data-example]')) {
    const name = container.dataset.example
    window.document.body.replaceChildren(container)
    await virtual.start({ container: window.document.body })
    try {
      for (let i = 0; i < 300 && (await virtual.lastSpokenPhrase()) !== 'end of document'; i++)
        await virtual.next()
      const log = await virtual.spokenPhraseLog()
      assert(log.length < 300, name)
      assert(log.join(' ').includes(name), name)
      logs[name] = log
    } finally {
      await virtual.stop()
    }
  }
  assert.equal(Object.keys(logs).length, 67)
  writeFileSync('.tessurix/virtual-reader.json', JSON.stringify(logs, null, 2))
  for (const [name, phrase] of Object.entries({
    Button: 'Salvar',
    Tabs: 'Design',
    Dialog: 'Abrir diálogo',
    Checkbox: 'Receber avisos',
    Slider: 'Volume',
    Combobox: 'Equipe',
    InputOTP: 'Código de seis dígitos',
  })) {
    assert(logs[name].join(' ').includes(phrase), name)
  }
  console.log('Guidepup · SSR · 67 examples traversed, 7 labels checked')
} finally {
  server.close()
}
