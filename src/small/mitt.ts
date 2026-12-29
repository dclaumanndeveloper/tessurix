// Events between two parts of the code, with the names of the mitt package.
export type EventType = string | symbol
export type Handler<T = unknown> = (event: T) => void
export type WildcardHandler<T = Record<string, unknown>> = (type: keyof T, event: T[keyof T]) => void
export type EventHandlerList<T = unknown> = Array<Handler<T>>
export type WildCardEventHandlerList<T = Record<string, unknown>> = Array<WildcardHandler<T>>
export type EventHandlerMap<Events extends Record<EventType, unknown>> = Map<keyof Events | '*', EventHandlerList<Events[keyof Events]> | WildCardEventHandlerList<Events>>
export interface Emitter<Events extends Record<EventType, unknown>> {
  all: EventHandlerMap<Events>
  on<Key extends keyof Events>(type: Key, handler: Handler<Events[Key]>): void
  on(type: '*', handler: WildcardHandler<Events>): void
  /** Without a handler, all of the event. */
  off<Key extends keyof Events>(type: Key, handler?: Handler<Events[Key]>): void
  off(type: '*', handler: WildcardHandler<Events>): void
  emit<Key extends keyof Events>(type: Key, event: Events[Key]): void
  emit<Key extends keyof Events>(type: undefined extends Events[Key] ? Key : never): void
}
type Call = (...values: unknown[]) => void

export default function mitt<Events extends Record<EventType, unknown>>(all?: EventHandlerMap<Events>): Emitter<Events> {
  const lists = (all || new Map()) as Map<unknown, Call[]>
  return {
    all: lists,
    on(type: unknown, handler: Call) {
      const list = lists.get(type)
      if (list) list.push(handler)
      else lists.set(type, [handler])
    },
    off(type: unknown, handler?: Call) {
      const list = lists.get(type)
      if (!list) return
      if (!handler) lists.set(type, [])
      else if (list.includes(handler)) list.splice(list.indexOf(handler), 1)
    },
    // A handler may take itself away, so each round has its own list.
    emit(type: unknown, event: unknown) {
      for (const handler of [...(lists.get(type) ?? [])]) handler(event)
      for (const handler of [...(lists.get('*') ?? [])]) handler(type, event)
    },
  } as unknown as Emitter<Events>
}
