import { control } from './control.mjs'
import { fromSite, toSite } from './origins.mjs'
import { revalidated } from './request.mjs'
import { received } from '../dist/runtime.js'
import { canonicalPath, destination } from './patterns.mjs'
const megabyte = 1024 * 1024
const secret = /pass|senha|secret|token|cvv|cvc/i
/** Standard Schema and Zod errors carry a list of issues with a path. */
function fieldErrors(error) {
  if (error?.txInvalid) return error.txInvalid
  if (!Array.isArray(error?.issues)) return
  const errors = {}
  for (const { path = [], message } of error.issues) {
    const name = path.map((key) => (typeof key === 'object' ? key.key : key)).join('.')
    errors[name] ??= String(message)
  }
  return errors
}
function invalid(errors) {
  const valid =
    errors && typeof errors === 'object' && Object.values(errors).every((text) => typeof text === 'string')
  if (!valid || !Object.keys(errors).length) throw Error('invalid() expects one message per field')
  throw Object.assign(Error('Invalid form'), { txInvalid: errors })
}
/** Answers a form sent to a page. Returns the page to send, or undefined when it already answered. */
export async function submit(ctx, form, { origin, router, context, query, ssoEnabled }) {
  const { req, res, user, requestId } = ctx
  const { action, name, params } = form
  const enhanced = req.headers['x-tessurix-action'] === '1'
  // From a function that an island received in its props.
  const called = enhanced && req.headers['x-tessurix-call'] === '1'
  const fail = (code) => {
    // Discard the rest of the body, so the browser reads the status instead of a broken connection.
    req.resume()
    res.writeHead(code).end()
  }
  const reply = (answer) => {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(answer))
  }
  const go = (location, replace) => {
    if (called) return reply({ redirect: location, replace })
    // fetch() cannot read a cross-origin redirect, so the enhanced form receives the address.
    if (enhanced) res.writeHead(204, { 'X-Tessurix-Location': location, ...(replace && { 'X-Tessurix-Replace': '1' }) }).end()
    else res.writeHead(303, { Location: location }).end()
  }
  if (!fromSite(req, origin, router) || !toSite(req, origin, router)) return fail(403)
  if (!action || (called && !action.call)) return fail(404)
  const search = new URLSearchParams(query)
  search.delete('_action')
  const actionContext = {
    ...context,
    params,
    query: search,
    user,
    requestId,
    invalid,
    revalidatePath: router.revalidatePath,
    revalidateTag: router.revalidateTag,
  }
  const state = { name, ok: false, errors: {}, values: {} }
  const page = (status) => 
    router.renderForm(form, search, user, ssoEnabled, { ...context, action: state }, res, status)
  try {
    if (!(await action.authorize(actionContext))) return fail(403)
    const type = req.headers['content-type'] ?? ''
    if (!/^(multipart\/form-data|application\/x-www-form-urlencoded)\b/i.test(type)) return fail(415)
    const limit = action.maxBytes ?? megabyte
    if (Number(req.headers['content-length']) > limit) return fail(413)
    const chunks = []
    let size = 0
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      if ((size += chunk.length) > limit) return fail(413)
      chunks.push(chunk)
    }
    let data
    try {
      data = await new Response(Buffer.concat(chunks), { headers: { 'content-type': type } }).formData()
    } catch {
      return fail(400)
    }
    if (called) {
      let args, call
      try {
        call = JSON.parse(String(data.get('call')))
        args = received(call.args, data)
      } catch {}
      if (!Array.isArray(args)) return fail(400)
      const value = await action.call(args)
      const changed = await revalidated()
      // Cookies may change what the page shows.
      return reply({ value: await action.answered(value, call.place, canonicalPath(form.path)), refresh: changed || res.hasHeader('Set-Cookie') })
    }
    for (const [key, value] of data)
      if (typeof value === 'string' && !secret.test(key)) state.values[key] = value
    const input = await action.parse(data, invalid)
    const result = await action.run(input, actionContext)
    await revalidated()
    // Post, redirect, get: reloading the page does not send the form again.
    if (result === undefined) return go(ctx.original + (search.size ? '?' + search : ''))
    state.ok = true
    state.data = result
    state.values = {}
    return await page(200)
  } catch (error) {
    // redirect() stops the action after what it changed.
    await revalidated()
    if (control(error)?.txRedirect) return go(destination(error.txRedirect, router.origins), error.txReplace)
    if (error?.txNotFound || error?.txDenied) return fail(error.txDenied ?? 404)
    const errors = !called && fieldErrors(error)
    if (!errors || state.ok) throw error
    state.errors = errors
    return page(422)
  }
}
/** Reports a wrong declaration in the build instead of on the first submission. */
export function checkActions(actions, serverOnly) {
  if (actions === undefined) return
  if (!serverOnly) throw Error('Page actions require .server.tsx')
  for (const [name, action] of Object.entries(actions)) {
    if (!/^[\w-]+$/.test(name)) throw Error('Invalid action name: ' + name)
    for (const part of ['authorize', 'parse', 'run'])
      if (typeof action?.[part] !== 'function') throw Error('Action ' + name + ' needs ' + part + '()')
    if (action.maxBytes !== undefined && (!Number.isSafeInteger(action.maxBytes) || action.maxBytes < 1))
      throw Error('Invalid maxBytes in action ' + name)
  }
}
