// The reactive core without a browser: order, laziness, cleanup, errors and cycles.
import assert from 'node:assert/strict'
import { signal, computed, effect, batch, untrack, createContext } from './dist/runtime.js'
import * as server from './ssr/renderer.mjs'

// A derived value runs once per change, and only while someone reads it.
{
  const a = signal(1)
  let runs = 0
  const double = computed(() => (runs++, a.get() * 2))
  const parity = computed(() => double.get() % 4 === 0)
  assert.equal(runs, 0)
  const seen = []
  const stop = parity.subscribe((v) => seen.push(v))
  assert.deepEqual([seen, runs], [[false], 1])
  a.set(3)
  assert.deepEqual([seen, runs], [[false], 2])
  a.set(4)
  assert.deepEqual([seen, runs, parity.get()], [[false, true], 3, true])
  assert.equal(runs, 3)
  stop()
  a.set(5)
  assert.equal(runs, 3)
  assert.equal(double.get(), 10)
}
// A diamond never shows a mix of old and new values.
{
  const n = signal(1)
  const left = computed(() => n.get() + 1)
  const right = computed(() => n.get() * 10)
  const seen = []
  const stop = effect(() => void seen.push(left.get() + ':' + right.get()))
  n.set(2)
  batch(() => {
    n.set(3)
    n.set(4)
  })
  n.set(4)
  assert.deepEqual(seen, ['2:10', '3:20', '5:40'])
  stop()
  n.set(9)
  assert.equal(seen.length, 3)
}
// Dependencies follow the last execution, cleanup runs before the next one, untrack does not subscribe.
{
  const which = signal(true)
  const [a, b, hidden] = [signal('a'), signal('b'), signal(0)]
  const log = []
  const stop = effect(() => {
    untrack(() => hidden.get())
    const value = which.get() ? a.get() : b.get()
    log.push(value)
    return () => log.push('-' + value)
  })
  b.set('b2')
  hidden.set(1)
  assert.deepEqual(log, ['a'])
  which.set(false)
  a.set('a2')
  stop()
  stop()
  assert.deepEqual(log, ['a', '-a', 'b2', '-b2'])
}
// One failure does not stop the others, and a cycle ends with an error.
{
  const n = signal(0)
  const seen = []
  const stops = [
    effect(() => {
      if (n.get() === 1) throw Error('falhou')
    }),
    effect(() => void seen.push(n.get())),
  ]
  assert.throws(() => n.set(1), /falhou/)
  assert.deepEqual(seen, [0, 1])
  n.set(2)
  assert.deepEqual(seen, [0, 1, 2])
  stops.forEach((stop) => stop())
  const loop = signal(0)
  assert.throws(() => effect(() => loop.set(loop.get() + 1)), /ciclo/)
}
// An effect that stops another one during the same update wins.
{
  const n = signal(0)
  const seen = []
  let stop
  const first = effect(() => {
    if (n.get()) stop()
  })
  stop = effect(() => void seen.push(n.get()))
  n.set(1)
  first()
  assert.deepEqual(seen, [0])
}
{
  const Theme = createContext('claro')
  assert.equal(Theme.provide('escuro', () => Theme.provide('azul', () => Theme.use())), 'azul')
  assert.equal(Theme.use(), 'claro')
}
// Server: async components, fragments and an error boundary around an async failure.
{
  const { h, Fragment, settle, render, errorBoundary, signal, effect } = server
  const Late = async ({ text }) => {
    await null
    if (text === 'x') throw Error('banco')
    return h(Fragment, null, h('b', null, text), [null, h('i', null, 1)])
  }
  const html = async (tree) => render(await settle(tree))
  assert.equal(await html(h('p', null, h(Late, { text: 'a' }), h(Fragment, null))), '<p><b>a</b><i>1</i></p>')
  const error = console.error
  console.error = () => {}
  assert.match(
    await html(h('main', null, errorBoundary(() => h('p', null, h(Late, { text: 'x' })), (e) => h('p', null, e.message)))),
    /data-failed[^>]*><p>banco<\/p>/,
  )
  console.error = error
  await assert.rejects(html(h('p', null, h(Late, { text: 'x' }))), /banco/)
  const n = signal(3)
  effect(() => assert.fail('effects do not run on the server'))
  assert.equal(render(h('p', { class: n.bind((v) => (v > 2 ? 'alto' : null)), hidden: n.bind((v) => v > 9) }, n)), '<p class="alto">3</p>')
}
console.log('OK · computed, effects, batch, cycles, context, async components and server boundaries')
