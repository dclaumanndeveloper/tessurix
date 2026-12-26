// biome-ignore lint/suspicious/noTsIgnore: only some projects install the types of Node, so there is not always an error here.
// @ts-ignore
import { AsyncLocalStorage } from 'node:async_hooks'
import { answered, received, type RouteContext } from '../runtime.js'

type Context = RouteContext
interface Call {
  context: Context
  work: Promise<void>[]
}
interface Store {
  getStore(): Call | undefined
  run<T>(call: Call, job: () => T): T
}
// Each bundle has its copy of this file. All of them share one store.
const slot = Symbol.for('tessurix.react.actions')
const shared = globalThis as { [slot]?: Store }
const calls = () => (shared[slot] ??= new (AsyncLocalStorage as unknown as new () => Store)())
function current(name: string) {
  const call = calls().getStore()
  if (!call) throw Error(name + '() only works while an action runs')
  return call
}
/** The page and the data are refreshed before the answer of the action. */
export function revalidatePath(path: string, type?: 'page' | 'layout'): void {
  const { work, context } = current('revalidatePath')
  work.push(context.revalidatePath(path, type))
}
export function revalidateTag(tag: string, profile?: string | { expire?: number }): void {
  const { work, context } = current('revalidateTag')
  work.push(context.revalidateTag(tag, profile))
}
/** The next read of this same action already sees the change. */
export const updateTag = (tag: string): void => revalidateTag(tag)
/** The page is read again when the action ends. Nothing stored is discarded. */
export function refresh(): void {
  current('refresh').work.push(Promise.resolve())
}
/** Functions of @tessurix/runtime that the action called, such as revalidateTag(). */
async function outside(): Promise<boolean> {
  const request = (globalThis as { [key: symbol]: { get(): { work?: Promise<void>[]; refresh?: boolean } | undefined } | undefined })[Symbol.for('tessurix.request')]?.get()
  const jobs = request?.work?.splice(0) ?? []
  await Promise.all(jobs)
  return jobs.length > 0 || request?.refresh === true
}
/** User, cookies and values of the middleware, inside an action. */
export const actionContext = (): Context => current('actionContext').context

export interface ActionOptions {
  /** Mandatory: each function is a public address, so decide who may call it. */
  authorize: (name: string, context: Context) => boolean | Promise<boolean>
  /** Limit of the whole request, files included. Default: 1 MiB. */
  maxBytes?: number
}
const refuse = (status: number) => new Response(null, { status })
/** export const POST = actionHandler(actions, { authorize }) in a route.server.ts file. */
export function actionHandler(actions: object, { authorize, maxBytes = 1024 * 1024 }: ActionOptions) {
  if (typeof authorize !== 'function') throw Error('actionHandler() needs authorize()')
  return async (request: Request, context: Context): Promise<Response> => {
    // Other sites cannot send this header without permission.
    if (request.headers.get('x-tessurix-action') !== '1') return refuse(403)
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const chunk of (request.body ?? []) as AsyncIterable<Uint8Array>) {
      size += chunk.length
      if (size > maxBytes) return refuse(413)
      chunks.push(chunk)
    }
    let name: string
    let args: unknown[]
    let place: unknown
    try {
      const type = request.headers.get('content-type') ?? ''
      const body = await new Response(new Blob(chunks as BlobPart[]), { headers: { 'content-type': type } }).formData()
      const call = JSON.parse(String(body.get('call'))) as { name: string; args: unknown; place?: unknown }
      name = call.name
      place = call.place
      args = received(call.args, body) as unknown[]
      if (!Array.isArray(args)) return refuse(400)
    } catch {
      return refuse(400)
    }
    const run = Object.hasOwn(actions, name) ? Reflect.get(actions, name) : undefined
    if (typeof run !== 'function') return refuse(404)
    if (!(await authorize(name, context))) return refuse(403)
    const work: Promise<void>[] = []
    try {
      const value = await calls().run({ context, work }, () => run(...args))
      await Promise.all(work)
      return Response.json({ value: await answered(value, place), refresh: (await outside()) || work.length > 0 })
    } catch (error) {
      await Promise.all(work)
      await outside()
      // A package may throw the errors of Next.js.
      const known = (globalThis as { [key: symbol]: ((error: unknown) => unknown) | undefined })[Symbol.for('tessurix.control')]
      const { txRedirect, txReplace, txNotFound, txDenied } = (known?.(error) ?? error ?? {}) as {
        txRedirect?: string
        txReplace?: boolean
        txNotFound?: boolean
        txDenied?: number
      }
      if (txRedirect) return Response.json({ redirect: context.redirect(txRedirect).headers.get('location'), replace: txReplace })
      if (txNotFound) return refuse(404)
      if (txDenied) return refuse(txDenied)
      throw error
    }
  }
}
