declare module 'lodash' {
  export interface DebouncedFunc<T extends (...args: never[]) => unknown> {
    (...args: Parameters<T>): ReturnType<T> | undefined
    cancel(): void
    flush(): ReturnType<T> | undefined
  }
}
