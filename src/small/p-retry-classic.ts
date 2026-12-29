// The versions 4 to 6 of p-retry: onFailedAttempt gets the error itself, with the numbers inside.
import { isNetworkError } from './network-error.js'
import { AbortError } from './p-retry.js'

export { AbortError }
export interface FailedAttemptError extends Error {
  readonly attemptNumber: number
  readonly retriesLeft: number
}
export interface Options {
  readonly onFailedAttempt?: (error: FailedAttemptError) => void | Promise<void>
  readonly shouldRetry?: (error: FailedAttemptError) => boolean | Promise<boolean>
  readonly signal?: AbortSignal
  readonly retries?: number
  readonly factor?: number
  readonly minTimeout?: number
  readonly maxTimeout?: number
  readonly randomize?: boolean
  readonly forever?: boolean
  readonly unref?: boolean
  readonly maxRetryTime?: number
}

export default function pRetry<T>(input: (attemptCount: number) => PromiseLike<T> | T, options?: Options): Promise<T> {
  return new Promise((resolve, reject) => {
    const { onFailedAttempt = () => {}, shouldRetry = () => true, signal, retries = 10, factor = 2, minTimeout = 1000, maxTimeout = Number.POSITIVE_INFINITY, randomize, unref, maxRetryTime, forever } = options ?? {}
    if (minTimeout > maxTimeout) throw Error('minTimeout is greater than maxTimeout')
    const endless = forever || retries === Number.POSITIVE_INFINITY
    // All the times are known at the start, from the shortest to the longest.
    const timeOf = (at: number) => Math.min(Math.round((randomize ? Math.random() + 1 : 1) * Math.max(minTimeout, 1) * factor ** at), maxTimeout)
    const times = retries === Number.POSITIVE_INFINITY ? [] : Array.from({ length: retries || (forever ? 1 : 0) }, (_, at) => timeOf(at)).sort((a, b) => a - b)
    const started = Date.now()
    let errors: Error[] = []
    let timer: ReturnType<typeof setTimeout> | undefined
    let over = false
    const abort = () => {
      end()
      reject(signal?.reason)
    }
    const end = () => {
      over = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
    }
    if (signal && !signal.aborted) signal.addEventListener('abort', abort, { once: true })
    /** The error that came more times. Of the same number, the last one. */
    const main = () => {
      let best = errors[0] as Error
      let most = 0
      const seen: Record<string, number> = Object.create(null)
      for (const error of errors) {
        seen[error.message] = (seen[error.message] ?? 0) + 1
        if ((seen[error.message] as number) >= most) [best, most] = [error, seen[error.message] as number]
      }
      return best
    }
    const run = async (attempt: number) => {
      try {
        const result = await input(attempt)
        end()
        resolve(result)
      } catch (thrown) {
        const withCounts = (error: unknown) => Object.assign(error as Error, { attemptNumber: attempt, retriesLeft: retries - (attempt - 1) })
        try {
          if (!(thrown instanceof Error)) throw TypeError(`Non-error was thrown: "${thrown}". You should only throw errors.`)
          if (thrown instanceof AbortError) throw thrown.originalError
          if (thrown instanceof TypeError && !isNetworkError(thrown)) throw thrown
          const error = withCounts(thrown)
          if (!(await shouldRetry(error))) {
            end()
            reject(error)
          }
          await onFailedAttempt(error)
          errors.push(error)
          if (maxRetryTime && Date.now() - started >= maxRetryTime) {
            errors.unshift(Error('RetryOperation timeout occurred'))
            throw main()
          }
          let time = over ? undefined : times[attempt - 1]
          if (time === undefined && endless && !over) {
            errors = errors.slice(-1)
            // Without an end, the times go on growing.
            time = Math.min(times.at(-1) ?? timeOf(attempt - 1), 2147483647)
          }
          if (time === undefined) throw main()
          timer = setTimeout(run, time, attempt + 1)
          if (unref) (timer as unknown as { unref?: () => void }).unref?.()
        } catch (last) {
          withCounts(last)
          end()
          reject(last)
        }
      }
    }
    run(1)
  })
}
