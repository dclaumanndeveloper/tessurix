import { h, Fragment, loaded, render, settle } from './renderer.mjs'
export { default as test } from 'node:test'
export { default as assert } from 'node:assert/strict'
/** @tessurix/runtime/testing inside tessurix test. */
export async function renderToString(view, { path = '/' } = {}) {
  await loaded()
  const node = await settle(h(Fragment, null, await view))
  return render(node, { path, scope: '' }).replaceAll('<!--sep-->', '').replaceAll('<!--empty-->', '')
}
