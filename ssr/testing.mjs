import { cookies } from './http.mjs'
import { canonicalPath, destination } from './patterns.mjs'
import { complete, h, Fragment, loaded, render, settle } from './renderer.mjs'
import { pathMatcher } from './rules.mjs'
export { default as test } from 'node:test'
export { default as assert } from 'node:assert/strict'
/** @tessurix/runtime/testing inside tessurix test. */
export async function renderToString(view, { path = '/' } = {}) {
  await loaded()
  const node = await settle(h(Fragment, null, await view))
  return (await complete(render(node, { path, scope: '' }))).replaceAll('<!--sep-->', '').replaceAll('<!--empty-->', '')
}
const asked = (url, { method = 'GET', headers, cookies: values = {} } = {}) => {
  const request = new Request(new URL(url, 'http://localhost'), { method, headers })
  const pairs = Object.entries(values).map(([name, value]) => name + '=' + encodeURIComponent(value))
  if (pairs.length) request.headers.set('cookie', [request.headers.get('cookie'), ...pairs].filter(Boolean).join('; '))
  return request
}
/** Whether a request goes through _middleware.server.ts. module: import * as middleware from it. */
export function middlewareMatches(module, url, options) {
  const request = asked(url, options)
  const { pathname, searchParams, host } = new URL(request.url)
  return pathMatcher(module.matcher)(pathname, { method: request.method, url: request.url, headers: { host, ...Object.fromEntries(request.headers) } }, searchParams)
}
/** Runs the function of _middleware.server.ts, without its matcher, and says what it did. */
export async function runMiddleware(module, url, options) {
  const request = asked(url, options)
  const headers = new Headers()
  const locals = {}
  let rewrite
  const { pathname } = new URL(request.url)
  const origins = { has: () => true }
  const response = await module.default(request, {
    path: canonicalPath(pathname),
    requestId: 'test',
    cookies: cookies({ headers: Object.fromEntries(request.headers) }, { appendHeader: (name, value) => headers.append(name, value) }, true),
    headers,
    locals,
    redirect: (path, status = 303) => new Response(null, { status, headers: { location: destination(path, origins) } }),
    rewrite(path) {
      rewrite = destination(path, origins)
    },
  })
  return { response, rewrite, redirect: response?.headers.get('location') ?? undefined, headers, locals, request }
}
