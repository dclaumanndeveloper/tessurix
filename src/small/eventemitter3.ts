// The emitter of Node.js for the browser too, with the names of the eventemitter3 package.
// biome-ignore-all lint/suspicious/noExplicitAny: the types are the ones of the package.
export type ListenerFn<Args extends any[] = any[]> = (...args: Args) => void
export type ValidEventTypes = string | symbol | object
export type EventNames<T extends ValidEventTypes> = T extends string | symbol ? T : keyof T
export type ArgumentMap<T extends object> = {
  [K in keyof T]: T[K] extends (...args: any[]) => void ? Parameters<T[K]> : T[K] extends any[] ? T[K] : any[]
}
export type EventListener<T extends ValidEventTypes, K extends EventNames<T>> = T extends string | symbol ? (...args: any[]) => void : (...args: ArgumentMap<Exclude<T, string | symbol>>[Extract<K, keyof T>]) => void
export type EventArgs<T extends ValidEventTypes, K extends EventNames<T>> = Parameters<EventListener<T, K>>
export interface EventEmitterStatic {
  new <EventTypes extends ValidEventTypes = string | symbol, Context = any>(): EventEmitter<EventTypes, Context>
}
export declare namespace EventEmitter {
  export type { ArgumentMap, EventArgs, EventEmitterStatic, EventListener, EventNames, ListenerFn, ValidEventTypes }
}
interface Entry {
  fn: ListenerFn
  context: unknown
  once: boolean
}

export class EventEmitter<EventTypes extends ValidEventTypes = string | symbol, Context = any> {
  static prefixed: string | boolean = false
  // An object: the event 1 is the event '1'.
  private _events: Record<PropertyKey, Entry[]> = Object.create(null)

  eventNames(): Array<EventNames<EventTypes>> {
    return Reflect.ownKeys(this._events) as Array<EventNames<EventTypes>>
  }
  listeners<T extends EventNames<EventTypes>>(event: T): Array<EventListener<EventTypes, T>> {
    return (this._events[event]?.map(({ fn }) => fn) ?? []) as Array<EventListener<EventTypes, T>>
  }
  listenerCount(event: EventNames<EventTypes>): number {
    return this._events[event]?.length ?? 0
  }
  emit<T extends EventNames<EventTypes>>(event: T, ...args: EventArgs<EventTypes, T>): boolean {
    const list = this._events[event]
    if (!list) return false
    // One that arrives now waits for the next time.
    for (let at = 0, { length } = list; at < length; at++) {
      const { fn, context, once } = list[at] as Entry
      if (once) this.removeListener(event, fn as EventListener<EventTypes, T>, undefined, true)
      fn.apply(context, args)
    }
    return true
  }
  private add(event: PropertyKey, fn: unknown, context: unknown, once: boolean): this {
    if (typeof fn !== 'function') throw TypeError('The listener must be a function')
    const entry = { fn: fn as ListenerFn, context: context || this, once }
    const list = this._events[event]
    if (list) list.push(entry)
    else this._events[event] = [entry]
    return this
  }
  on<T extends EventNames<EventTypes>>(event: T, fn: EventListener<EventTypes, T>, context?: Context): this {
    return this.add(event, fn, context, false)
  }
  addListener<T extends EventNames<EventTypes>>(event: T, fn: EventListener<EventTypes, T>, context?: Context): this {
    return this.add(event, fn, context, false)
  }
  once<T extends EventNames<EventTypes>>(event: T, fn: EventListener<EventTypes, T>, context?: Context): this {
    return this.add(event, fn, context, true)
  }
  /** Without a function, all of the event. */
  removeListener<T extends EventNames<EventTypes>>(event: T, fn?: EventListener<EventTypes, T>, context?: Context, once?: boolean): this {
    // A new list, because emit() may be going through this one.
    const left = fn && this._events[event]?.filter((item) => item.fn !== fn || (once && !item.once) || (context && item.context !== context))
    if (left?.length) this._events[event] = left
    else delete this._events[event]
    return this
  }
  off<T extends EventNames<EventTypes>>(event: T, fn?: EventListener<EventTypes, T>, context?: Context, once?: boolean): this {
    return this.removeListener(event, fn, context, once)
  }
  removeAllListeners(event?: EventNames<EventTypes>): this {
    if (event) delete this._events[event]
    else this._events = Object.create(null)
    return this
  }
  static get EventEmitter(): EventEmitterStatic {
    return EventEmitter
  }
}
export default EventEmitter
