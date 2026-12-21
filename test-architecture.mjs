import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const read = (path) => readFile('.tessurix/' + path)
const routes = JSON.parse(await read('routes.json')),
  chunks = JSON.parse(await read('chunks.json'))
for (const route of routes.filter((r) => !r.serverOnly)) {
  const js = await read(route.id + '.js')
  assert.equal(route.asset, createHash('sha256').update(js).digest('hex').slice(0, 24))
  for (const [, name] of js.toString().matchAll(/\.\/(chunk-[A-Z0-9]+\.js)/g))
    assert(Object.hasOwn(chunks, name))
  if (!route.segments.length) {
    assert(gzipSync(js).length < 8192, 'Home JS budget exceeded')
    assert(!js.toString().includes('banner.png'),'Unused image catalog in counter')
    assert(!js.toString().includes('chunk-'), 'Unexpected dependency in counter')
    console.log('Home', js.length, gzipSync(js).length)
  }
}
assert(Object.keys(chunks).length > 0)
for (const file of ['src/runtime.ts', 'ssr/build.mjs', 'tessurix-server.mjs']) {
  const source = await readFile(file, 'utf8')
  assert.doesNotMatch(source, /api\/pedidos|login\.tsx|conta\.tsx|bench-next/)
}
console.log('OK · package boundaries, assets and JS budget')
