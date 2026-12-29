// Tries again when it fails, with more time between the tries. The names and the options of p-retry 7 and later.
import { isNetworkError } from './network-error.js'

/** Stops the tries. */
export class AbortError extends Error {
  override readonly name = 'AbortError' as const
  readonly originalError: Error
  constructor(message?: string | Error) {
    super(typeof message === 'string' ? message : undefined)
    this.originalError = message instanceof Error ? message : Error(message)
    this.message = this.originalError.message
  }
}
export type RetryContext = {
  readonly error: Error
  readonly attemptNumber: number
  readonly retriesLeft: number
  readonly retriesConsumed: number
  readonly retryDelay: number
}
export type Options = {
  readonly onFailedAttempt?: ((context: RetryContext) => void | Promise<void>) | undefined
  readonly shouldRetry?: ((context: RetryContext) => boolean | Promise<boolean>) | undefined
  /** With false, this failure does not count. */
  readonly shouldConsumeRetry?: ((context: RetryContext) => boolean | void | Promise<boolean | void>) | undefined
  readonly retries?: number | undefined
  readonly factor?: number | undefined
  readonly minTimeout?: number | undefined
  readonly maxTimeout?: number | undefined
  readonly randomize?: boolean | undefined
  readonly maxRetryTime?: number | undefined
  readonly signal?: AbortSignal | undefined
  readonly unref?: boolean | undefined
}
const wrong = (name: string, kind: string) => {
  throw TypeError(`Expected \`${name}\` to be ${kind}.`)
}
function check(options: Options): void {
  const { retries, signal } = options
  if (typeof retries !== 'number') wrong('retries', 'a number or Infinity')
  else if (retries < 0) wrong('retries', 'a non-negative number')
  else if (Number.isNaN(retries)) wrong('retries', 'a valid number or Infinity, got NaN')
  else if (retries !== Number.POSITIVE_INFINITY && !Number.isInteger(retries)) wrong('retries', 'a non-negative integer or Infinity')
  if (Object.hasOwn(options, 'forever')) throw Error('The `forever` option is no longer supported. For many use-cases, you can set `retries: Infinity` instead.')
  for (const name of ['onFailedAttempt', 'shouldRetry', 'shouldConsumeRetry'] as const) if (typeof options[name] !== 'function') wrong(name, 'a function')
  for (const name of ['randomize', 'unref'] as const) if (options[name] != null && typeof options[name] !== 'boolean') wrong(name, 'a boolean')
  if (signal != null && [signal.throwIfAborted, signal.addEventListener, signal.removeEventListener].some((one) => typeof one !== 'function')) wrong('signal', 'an AbortSignal')
  for (const name of ['factor', 'minTimeout', 'maxTimeout', 'maxRetryTime'] as const) {
    const value = options[name]
    const endless = name.startsWith('max')
    if (typeof value !== 'number' || Number.isNaN(value)) wrong(name, 'a number' + (endless ? ' or Infinity' : ''))
    else if (!endless && !Number.isFinite(value)) wrong(name, 'a finite number')
    else if (value < 0) wrong(name, '\u2265 0')
  }
}
const wait = (time: number, signal: AbortSignal | undefined, unref: boolean | undefined) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop)
      resolve()
    }, time)
    // Node.js can end while this waits.
    if (unref) (timer as unknown as { unref?: () => void }).unref?.()
    signal?.addEventListener('abort', stop, { once: true })
  })
const textOf = (value: unknown) => {
  try {
    return String(value)
  } catch {
    return Object.prototype.toString.call(value)
  }
}
const defaults = { retries: 10, factor: 2, minTimeout: 1000, maxTimeout: Number.POSITIVE_INFINITY, maxRetryTime: Number.POSITIVE_INFINITY, randomize: false, onFailedAttempt: () => {}, shouldRetry: () => true, shouldConsumeRetry: () => true }

export default async function pRetry<T>(input: (attemptNumber: number) => PromiseLike<T> | T, options: Options = {}): Promise<T> {
  const all = { ...defaults, ...options } as Required<{ [Key in keyof Options]: NonNullable<Options[Key]> }> & { signal?: AbortSignal }
  for (const [name, value] of Object.entries(defaults)) (all as Record<string, unknown>)[name] ??= value
  check(all)
  const { retries, signal, minTimeout, maxTimeout, maxRetryTime } = all
  const alive = () => signal?.throwIfAborted()
  alive()
  const started = performance.now()
  const timeLeft = () => maxRetryTime - (performance.now() - started)
  for (let attemptNumber = 1, retriesConsumed = 0; ; attemptNumber++) {
    try {
      alive()
      const result = await input(attemptNumber)
      alive()
      return result
    } catch (thrown) {
      let error = thrown instanceof Error ? thrown : TypeError(`Non-error was thrown: "${textOf(thrown)}". You should only throw errors.`)
      alive()
      if (error instanceof AbortError) {
        while (error instanceof AbortError) error = error.originalError
        throw error
      }
      const retriesLeft = retries - retriesConsumed
      // A TypeError is a mistake in the code, except when it comes from the network.
      const good = !(error instanceof TypeError) || isNetworkError(error)
      const delay = good && timeLeft() > 0 && retriesLeft > 0 && minTimeout ? Math.min(Math.round((all.randomize ? Math.random() + 1 : 1) * minTimeout * (all.factor || 1) ** retriesConsumed), Math.ceil(maxTimeout), 2147483647) : 0
      const context = { error, attemptNumber, retriesLeft, retriesConsumed, retryDelay: delay }
      const counts = (await all.shouldConsumeRetry(Object.freeze({ ...context }))) ?? true
      alive()
      if (!counts) context.retryDelay = 0
      Object.freeze(context)
      await all.onFailedAttempt(context)
      alive()
      if (!good || timeLeft() <= 0 || retriesLeft <= 0) throw error
      const again = await all.shouldRetry(context)
      alive()
      const left = timeLeft()
      if (!again || left <= 0) throw error
      if (!counts) continue
      if (delay > 0) await wait(Math.min(delay, left), signal, all.unref)
      retriesConsumed++
    }
  }
}
export function makeRetriable<Arguments extends readonly unknown[], Result, This = unknown>(function_: (this: This, ...arguments_: Arguments) => PromiseLike<Result> | Result, options?: Options): (this: This, ...arguments_: Arguments) => Promise<Result> {
  return function (this: This, ...values: Arguments) {
    return pRetry(() => (function_ as unknown as (this: This, ...arguments_: unknown[]) => PromiseLike<Result> | Result).apply(this, values as unknown as unknown[]), options)
  }
}
