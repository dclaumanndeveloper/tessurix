import { type AnyAction, callServer, withBase } from '../runtime.js'

export type RemoteAction<F extends AnyAction> = (...args: Parameters<F>) => Promise<Awaited<ReturnType<F>>>

/**
 * Calls a function of the server from a component. url is a handler made with actionHandler().
 * Arguments and answers may have dates, Map, Set, bytes and, in the arguments, files and FormData.
 */
export function serverAction<F extends AnyAction>(url: string, name: string): RemoteAction<F> {
  return (...args) => callServer(() => withBase(url), name, args) as Promise<Awaited<ReturnType<F>>>
}
