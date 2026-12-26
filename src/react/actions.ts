import type { ReactElement, ReactNode } from 'react'
import { type AnyAction, type Child, callServer, withBase } from '../runtime.js'

type Whole = ((...args: never[]) => unknown) | Date | RegExp | URL | Blob | FormData | ArrayBuffer | ArrayBufferView | ReadonlyMap<unknown, unknown> | ReadonlySet<unknown> | PromiseLike<unknown>
/** Elements that the action returned arrive as elements of React, and may go back in the arguments. */
type Shown<T> = unknown extends T ? T : [Child] extends [T] ? ReactNode : T extends Node ? ReactElement : T extends Whole ? T : T extends object ? { [K in keyof T]: Shown<T[K]> } : T
export type RemoteAction<F extends AnyAction> = F extends (...args: infer A) => infer R ? (...args: { [K in keyof A]: Shown<A[K]> }) => Promise<Shown<Awaited<R>>> : never

/**
 * Calls a function of the server from a component. url is a handler made with actionHandler().
 * Arguments and answers may have dates, Map, Set, bytes and, in the arguments, files and FormData.
 */
export function serverAction<F extends AnyAction>(url: string, name: string): RemoteAction<F> {
  return ((...args: unknown[]) => callServer(() => withBase(url), name, args)) as RemoteAction<F>
}
