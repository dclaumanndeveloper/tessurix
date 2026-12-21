import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium, firefox, webkit } from 'playwright'
import { loadRoutes } from './ssr/routes.mjs'
import { match, parseSegments, localPath } from './ssr/patterns.mjs'
import { h, render } from './ssr/renderer.mjs'
import { createApp } from './tessurix-server.mjs'
for (const value of ['//other', '/x/../y', 'https://invalid.example', '/a\\b'])
  assert.throws(() => localPath(value))
for (const path of ['/x/%2f', '/x/..', '/x/%zz', '/x//z'])
  assert.equal(match(parseSegments(['x', '[...id]']), path), undefined)
assert.throws(() => parseSegments(['[[a]]', 'tail']))
assert.throws(() => render(h('img', { src: '//other' })))
assert.throws(() => render(h('form', { method: 'post', action: '//other' })))
assert.match(render(h('img', { src: '/photo.png', alt: '<foto>' })), /&lt;foto&gt;/)
const router = await loadRoutes()
router.config.rewrites['/phase/private'] = '/api/me'
const server = createApp({ router })
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
async function send(path, status = 200, init = {}) {
  const response = await fetch(base + path, { redirect: 'manual', ...init })
  assert.equal(response.status, status, path + ' ' + (init.method ?? 'GET'))
  return response
}
const text = async (path, status) => (await send(path, status)).text()
try {
  const path = '/api/phase/foo/bar'
  assert.deepEqual(await (await send(path + '?q=test')).json(), {
    parts: ['foo', 'bar'],
    filter: 'test',
  })
  assert.equal(await (await send(path, 200, { method: 'HEAD' })).text(), '')
  assert.match(
    (await send(path, 204, { method: 'OPTIONS' })).headers.get('allow'),
    /GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS/,
  )
  for (const method of ['POST', 'PATCH', 'PUT']) {
    const r = await send(path, 201, { method, body: 'corpo' })
    assert.equal(await r.text(), 'corpo')
    assert.equal(r.headers.getSetCookie().length, 2)
  }
  assert.match((await send(path, 204, { method: 'DELETE' })).headers.get('set-cookie'), /Max-Age=0/)
  await send(path, 403, { method: 'POST', headers: { origin: 'https://invalid.example' } })
  assert.equal((await send('/api/phase/redirect', 303)).headers.get('location'), '/phase')
  await send('/phase/private', 401)
  assert.equal((await send('/phase/old', 307)).headers.get('location'), '/phase')
  assert.match(await text('/phase/home'), /Renderizado no servidor/)
  assert.match(await text('/phase/optional'), /visitante/)
  assert.match(await text('/phase/optional/Renata'), /Renata/)
  assert.match(await text('/phase/docs'), /Documentação/)
  assert.match(await text('/phase/docs/guia/in%C3%ADcio'), /início/)
  await send('/phase/docs/unknown', 404)
  await send('/phase/limits/go', 303)
  await send('/phase/items/%2F',404)
  await send('/phase/items/%2e%2e%2Fsecret',404)
  assert.match(await text('/phase/limits/unknown/child', 404), /Item ausente/)
  assert.match(await text('/phase/limits/missing', 404), /Item ausente/)
  const error = await text('/phase/limits/error', 500)
  assert.match(error, /Erro no segmento/)
  assert(!error.includes('internal-only'))
  const form = { method: 'POST', body: new URLSearchParams({ color: 'azul' }) }
  await send('/_actions/preference', 403, form)
  await send('/_actions/preference', 303, { ...form, headers: { origin: base } })
  await send('/_actions/preference', 400, {
    ...form,
    headers: { origin: base },
    body: new URLSearchParams({ color: 'x' }),
  })
  console.log('OK · HTTP, cookies, origin, endpoints, routes, errors and form contracts')
  const one = '/phase/items/um',
    two = '/phase/items/dois'
  const a = await text(one),
    b = await text(two)
  assert.equal(await text(one + '?private=1'), a)
  const cold = await Promise.all(Array.from({ length: 10 }, () => text('/phase/items/outro')))
  assert.equal(new Set(cold).size, 1)
  await sleep(3)
  await router.revalidatePath(one)
  assert.notEqual(await text(one), a)
  assert.equal(await text(two), b)
  await router.revalidateTag('itens')
  assert.notEqual(await text(two), b)
  assert.notEqual(await text('/phase/items/outro'), cold[0])
  const r = await send('/phase/parallel')
  let raw = '',
    early = false
  for await (const data of r.body) {
    raw += Buffer.from(data).toString()
    if (raw.includes('Resumo disponível') && !raw.includes('Visão geral')) early = true
  }
  assert(early && raw.includes('Visão geral') && raw.includes('Carregando painéis'))
  const html = await text('/phase')
  const ids = Array.from(html.matchAll(/data-island="([a-f0-9]{24})"/g), (m) => m[1])
  assert.equal(ids.length, 2)
  assert(!(await text('/_tessurix/' + ids[0] + '.js')).includes('Renderizado no servidor'))
  console.log('OK · dynamic SSG/ISR, path/tag invalidation, parallel streaming and client boundary')
  for (const [name, engine] of Object.entries({ edge: chromium, firefox, webkit })) {
    const browser = await engine.launch(
      name === 'edge' ? { channel: process.env.BROWSER_CHANNEL || 'msedge' } : {},
    )
    try {
      const page = await browser.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.setDefaultTimeout(12000)
      await page.goto(base + '/phase')
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await page.getByRole('button', { name: 'Primeiro 2' }).click()
      await page.getByRole('button', { name: 'Primeiro 3' }).waitFor()
      await page.getByRole('button', { name: 'Segundo 8' }).waitFor()
      await page.getByText('Detalhes', { exact: true }).click()
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.waitForURL(base + '/phase')
      await page.getByRole('button', { name: 'Primeiro 3' }).waitFor()
      await page.evaluate(() => (window.sameDocument = true))
      await page.locator('select').selectOption('verde')
      await page.getByText('Salvar cor').click()
      await page.locator('output').filter({ hasText: 'verde' }).waitFor()
      assert.equal(await page.evaluate(() => window.sameDocument), true)
      await page.getByText('Carregar painéis').click()
      await page.getByRole('button', { name: 'Itens 1' }).click()
      await page.getByRole('button', { name: 'Itens 2' }).waitFor()
      await page.goto(base + '/phase/details')
      assert.equal(await page.locator('dialog').count(), 0)
      assert.deepEqual(errors, [])
      const plain = await browser.newPage({ javaScriptEnabled: false })
      await plain.goto(base + '/phase')
      const post = plain.waitForResponse((r) => r.request().method() === 'POST')
      await plain.getByRole('button', { name: 'Salvar cor' }).click()
      assert.equal((await post).status(), 303)
      await plain.getByText('azul', { exact: true }).last().waitFor({ timeout: 5000 })
      assert.equal(await plain.locator('output').textContent(), 'azul')
      console.log('OK ·', name, 'interactive islands, modal interception, progressive form')
    } finally {
      await browser.close()
    }
  }
} finally {
  server.closeAllConnections()
  server.close()
}
