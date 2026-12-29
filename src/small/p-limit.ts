// So many tasks at a time, with the names of the p-limit package.
export type LimitFunction = {
  readonly activeCount: number
  readonly pendingCount: number
  concurrency: number
  /** The tasks that did not start do not start any more. */
  clearQueue: () => void
  map: <Input, ReturnType>(iterable: Iterable<Input>, mapperFunction: (input: Input, index: number) => PromiseLike<ReturnType> | ReturnType) => Promise<ReturnType[]>
  <Arguments extends unknown[], ReturnType>(function_: (...arguments_: Arguments) => PromiseLike<ReturnType> | ReturnType, ...arguments_: Arguments): Promise<ReturnType>
}
export type Options = {
  readonly concurrency: number
  /** clearQueue() rejects what was waiting, in place of leaving it without an answer. */
  readonly rejectOnClear?: boolean
}
type Task = (...values: unknown[]) => unknown
interface Waiting {
  start: () => void
  reject: (reason: unknown) => void
}
const check = (concurrency: unknown) => {
  if (!((Number.isInteger(concurrency) || concurrency === Number.POSITIVE_INFINITY) && (concurrency as number) > 0)) throw TypeError('Expected `concurrency` to be a number from 1 and up')
}

export default function pLimit(options: number | Options): LimitFunction {
  let { concurrency, rejectOnClear = false } = typeof options === 'object' ? options : { concurrency: options }
  check(concurrency)
  if (typeof rejectOnClear !== 'boolean') throw TypeError('Expected `rejectOnClear` to be a boolean')
  // The first one that waits is at `first`. Taking it out of the list would move all the others.
  let queue: Waiting[] = []
  let first = 0
  let active = 0
  const take = () => {
    const next = queue[first++] as Waiting
    if (first === queue.length || first > 1023) {
      queue = queue.slice(first)
      first = 0
    }
    return next
  }
  const fill = () => {
    if (active >= concurrency || first === queue.length) return
    active++
    take().start()
  }
  const limit = (task: Task, ...values: unknown[]) =>
    new Promise((resolve, reject) => {
      // The promise is made here, so the task sees the context of who asked for it.
      new Promise<void>((start) => queue.push({ start, reject })).then(async () => {
        const result = (async () => task(...values))()
        resolve(result)
        try {
          await result
        } catch {}
        active--
        fill()
      })
      fill()
    })
  return Object.defineProperties(limit, {
    activeCount: { get: () => active },
    pendingCount: { get: () => queue.length - first },
    clearQueue: {
      value() {
        const left = queue.slice(first)
        queue = []
        first = 0
        if (rejectOnClear) for (const { reject } of left) reject(AbortSignal.abort().reason)
      },
    },
    concurrency: {
      get: () => concurrency,
      set(value: number) {
        check(value)
        concurrency = value
        queueMicrotask(() => {
          while (active < concurrency && first < queue.length) fill()
        })
      },
    },
    map: {
      async value(iterable: Iterable<unknown>, task: Task) {
        const answers: Promise<unknown>[] = []
        try {
          let index = 0
          for (const item of iterable) answers.push(limit(task, item, index++))
        } catch (error) {
          // The list broke in the middle. Nobody waits for the ones that started.
          for (const answer of answers) answer.catch(() => {})
          throw error
        }
        return Promise.all(answers)
      },
    },
  }) as unknown as LimitFunction
}
export function limitFunction<Arguments extends unknown[], ReturnType>(function_: (...arguments_: Arguments) => PromiseLike<ReturnType>, options: Options): ((...arguments_: Arguments) => Promise<ReturnType>) & Pick<LimitFunction, 'clearQueue'> {
  const limit = pLimit(options)
  return Object.defineProperty((...values: Arguments) => limit(() => function_(...values)), 'clearQueue', { value: limit.clearQueue }) as ((...arguments_: Arguments) => Promise<ReturnType>) & Pick<LimitFunction, 'clearQueue'>
}
