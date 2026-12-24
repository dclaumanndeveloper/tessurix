import { localPath } from './patterns.mjs'
export async function dispatch(req, res, actions, name, origin, router, locals) {
  const fail = (code) => res.writeHead(code).end()
  if (!Object.hasOwn(actions, name)) return fail(404)
  if (req.method !== 'POST') return res.writeHead(405, { Allow: 'POST' }).end()
  const action = actions[name]
  const type = req.headers['content-type']?.split(';')[0]
  const form = type === 'application/x-www-form-urlencoded' && typeof action.form === 'function'
  const expected = origin ?? 'http://127.0.0.1:' + req.socket.localPort
  if (
    req.headers.origin !== expected ||
    req.headers.host !== new URL(expected).host ||
    (!form && req.headers['x-tessurix-action'] !== '1')
  )
    return fail(403)
  if (!form && type !== 'application/json') return fail(415)
  if (!(await action.authorize(req))) return fail(403)
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > (action.maxBytes ?? 16384)) return fail(413)
    chunks.push(chunk)
  }
  let input
  try {
    const text = Buffer.concat(chunks).toString()
    input = form ? action.form(new URLSearchParams(text)) : JSON.parse(text)
  } catch {
    return fail(400)
  }
  if (!action.validate(input)) return fail(400)
  const target = form ? localPath(action.success ?? '/') : null
  const result = await action.run(input, req, res, {
    locals,
    revalidatePath: router?.revalidatePath,
    revalidateTag: router?.revalidateTag,
  })
  if (form) return res.writeHead(303, { Location: target }).end()
  const payload = JSON.stringify(result)
  res.writeHead(res.statusCode, { 'Content-Type': 'application/json; charset=utf-8' }).end(payload)
}
