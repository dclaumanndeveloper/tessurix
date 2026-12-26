import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium, firefox, webkit } from 'playwright'
import sharp from 'sharp'
import { createApp } from './tessurix-server.mjs'
import { loadRoutes } from './ssr/routes.mjs'
import { metadata } from './ssr/seo.mjs'
const router = await loadRoutes()
const app = createApp({ router })
app.listen(0, '127.0.0.1')
await once(app, 'listening')
const base = 'http://127.0.0.1:' + app.address().port
const get = (path, headers = {}) => fetch(base + path, { headers })
try {
  const r = await get('/seo/en', { host: 'bogus.invalid' })
  const body = await r.text()
  assert.match(body, /lang="en"/)
  assert.match(body, /Explore Tessurix &amp; SEO/)
  assert.match(body, /https:\/\/tessurix.example\/banner.png/)
  assert.match(body, /srcset=.*320w/)
  assert.match(r.headers.get('cache-control'), /s-maxage=30/)
  assert.equal((await get('/seo/en', { 'If-None-Match': r.headers.get('etag') })).status, 304)
  // With a cookie nothing goes to a shared cache. The browser asks each time if the stored page changed.
  assert.equal((await get('/seo/en', { cookie: 'test=1' })).headers.get('cache-control'), 'private, no-cache')
  assert.equal((await get('/seo/fr')).status, 404)
  assert.equal((await get('/phase', { 'X-Tessurix-Prefetch': '1' })).status, 204)
  const xml = await (await get('/sitemap.xml')).text()
  assert.match(xml, /seo\/en/)
  assert.doesNotMatch(xml, /\/conta|\/login|\/api\//)
  assert.match(
    await (await get('/robots.txt')).text(),
    /Sitemap: https:\/\/tessurix.example\/sitemap.xml/,
  )
  assert.match(await (await get('/_tessurix/fonts.css')).text(), /font-display:swap/)
  assert.equal((await get('/fonts/inter.woff2')).headers.get('content-type'), 'font/woff2')
  const bytes = Buffer.from(await (await get('/_tessurix/img/320/banner.png.webp')).arrayBuffer())
  assert.equal((await sharp(bytes).metadata()).width, 320)
  console.log(
    'PNG / WebP 320 (bytes)',
    (await (await get('/banner.png')).arrayBuffer()).byteLength,
    bytes.length,
  )
  await assert.rejects(
    metadata({ page: { metadata: { canonical: '//other' } }, segments: [] }, { params: {} }),
  )
  for (const [name, engine] of Object.entries({ edge: chromium, firefox, webkit })) {
    const browser = await engine.launch(
      name === 'edge' ? { channel: process.env.BROWSER_CHANNEL || 'msedge' } : {},
    )
    try {
      const p = await browser.newPage()
      p.setDefaultTimeout(6000)
      const requests = []
      p.on('request', (req) => requests.push(req.url()))
      p.on('pageerror', (e) => console.error(e.message))
      await p.goto(base + '/seo/pt-BR')
      const id = await p.locator('[data-tx-island]').getAttribute('data-tx-island')
      assert(!requests.some((url) => url.includes(id)))
      await p.locator('button').click()
      await p.waitForFunction(() => document.querySelector('button').textContent.includes('1'))
      assert.equal(requests.filter((url) => url.includes(id)).length, 1)
      await p.evaluate(() => (window.sameDocument = true))
      const response = p.waitForResponse(base + '/seo/en')
      await p.locator('a').focus()
      assert.equal((await response).status(), 200)
      await p.locator('a').click()
      await p.waitForFunction(() => document.documentElement.lang === 'en')
      assert(await p.evaluate(() => window.sameDocument))
      assert.equal(await p.title(), 'Explore Tessurix')
      assert.equal(
        await p.locator('link[rel=canonical]').getAttribute('href'),
        'https://tessurix.example/seo/en',
      )
      assert.equal(
        await p.locator('meta[property="og:title"]').getAttribute('content'),
        'Explore Tessurix',
      )
      assert.equal(requests.filter((url) => url === base + '/seo/en').length, 1)
      console.log(name, 'SEO, SPA, prefetch and hydration OK')
    } finally {
      await browser.close()
    }
  }
} finally {
  app.close()
}
