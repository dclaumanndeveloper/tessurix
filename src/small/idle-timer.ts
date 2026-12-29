// Knows when nobody uses the page: the timer of the react-idle-timer package, without React.
export interface IdleTimers {
  setTimeout: (run: () => void, ms: number) => unknown
  // biome-ignore lint/suspicious/noExplicitAny: the id of any timer.
  clearTimeout: (id: any) => void
  setInterval?: (run: () => void, ms: number) => unknown
  // biome-ignore lint/suspicious/noExplicitAny: the id of any timer.
  clearInterval?: (id: any) => void
}
export type Presence = { type: 'idle'; prompted?: undefined } | { type: 'active'; prompted?: boolean }
type Tell = (event?: Event, timer?: IdleTimerApi) => void
export interface IdleOptions {
  /** In milliseconds, as all the others. */
  timeout: number
  /** How long before the end it warns. */
  promptBeforeIdle: number
  /** The old way: this time comes after the timeout. */
  promptTimeout: number
  element: Document | HTMLElement | null | undefined
  events: string[]
  /** These ones make it idle at once. */
  immediateEvents: string[]
  timers: IdleTimers | undefined
  debounce: number
  throttle: number
  eventsThrottle: number
  startOnMount: boolean
  startManually: boolean
  stopOnIdle: boolean
  crossTab: boolean
  name: string
  syncTimers: number
  leaderElection: boolean
  disabled: boolean
  onPresenceChange: ((presence: Presence, timer?: IdleTimerApi) => void) | undefined
  onPrompt: Tell | undefined
  onIdle: Tell | undefined
  onActive: Tell | undefined
  onAction: Tell | undefined
  // biome-ignore lint/suspicious/noExplicitAny: whatever the other tab sent.
  onMessage: ((data: any, timer?: IdleTimerApi) => void) | undefined
}
export interface IdleTimerApi {
  start(): boolean
  reset(): boolean
  activate(): boolean
  pause(): boolean
  resume(): boolean
  message(data: string | number | object, emitOnSelf?: boolean): boolean
  isIdle(): boolean
  isPrompted(): boolean
  isLeader(): boolean
  isLastActiveTab(): boolean
  getTabId(): string
  getRemainingTime(): number
  getElapsedTime(): number
  getTotalElapsedTime(): number
  getLastIdleTime(): Date | null
  getLastActiveTime(): Date | null
  getIdleTime(): number
  getTotalIdleTime(): number
  getActiveTime(): number
  getTotalActiveTime(): number
}
export const DEFAULT_EVENTS: string[] = ['mousemove', 'keydown', 'wheel', 'DOMMouseScroll', 'mousewheel', 'mousedown', 'touchstart', 'touchmove', 'MSPointerDown', 'MSPointerMove', 'visibilitychange', 'focus']

// ---------- Timers ----------
const page: Required<IdleTimers> = {
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (id) => clearTimeout(id),
  setInterval: (run, ms) => setInterval(run, ms),
  clearInterval: (id) => clearInterval(id),
}
let worker: Worker | undefined
let mocked = false
let lastId = 0
const waiting = new Map<number, [run: () => void, again: boolean]>()
function send(id: number, ms?: number, again = false) {
  if (!worker) {
    const url = URL.createObjectURL(new Blob(['const t={};onmessage=({data:[i,m,r]})=>{clearTimeout(t[i]);clearInterval(t[i]);delete t[i];if(m!=null)t[i]=(r?setInterval:setTimeout)(()=>postMessage(i),m)}'], { type: 'text/javascript' }))
    worker = new Worker(url)
    worker.onmessage = ({ data }) => {
      const [run, again] = waiting.get(data) ?? []
      if (!again) waiting.delete(data)
      run?.()
    }
  }
  worker.postMessage([id, ms, again])
}
const later = (run: () => void, ms: number, again: boolean) => {
  waiting.set(++lastId, [run, again])
  send(lastId, ms, again)
  return lastId
}
const stop = (id: number) => {
  if (waiting.delete(id)) send(id)
}
/** Timers that the browser does not slow down when the tab is not on the screen. */
export const workerTimers: Required<IdleTimers> = {
  setTimeout: (run, ms) => (mocked ? page.setTimeout(run, ms) : later(run, ms, false)),
  clearTimeout: (id) => (mocked ? page.clearTimeout(id) : stop(id)),
  setInterval: (run, ms) => (mocked ? page.setInterval(run, ms) : later(run, ms, true)),
  clearInterval: (id) => (mocked ? page.clearInterval(id) : stop(id)),
}
/** For tests: the timers of the page also in the place of the ones of the worker. */
export const createMocks = (): void => {
  mocked = true
}

// ---------- The other tabs ----------
type State = 'prompted' | 'active' | 'idle'
type Sent = [kind: State | 'hello' | 'here' | 'bye' | 'start' | 'reset' | 'activate' | 'pause' | 'resume' | 'message', from: string, data?: unknown]
class Tabs {
  id = Math.random().toString(36).slice(2)
  last = false
  private all = new Map<string, State>([[this.id, 'active']])
  private allIdle = false
  private channel: BroadcastChannel
  private leads: boolean | undefined
  private end: (() => void) | undefined
  constructor(
    private timer: IdleTimer,
    name: string,
    private election: boolean,
  ) {
    this.channel = new BroadcastChannel(name)
    this.channel.onmessage = ({ data }: MessageEvent<Sent>) => this.heard(data)
    this.send('hello')
    if (!election || !navigator.locks) return
    // The first tab holds the lock until it closes, and then the next one gets it.
    this.leads = false
    const off = new AbortController()
    const closed = new Promise<void>((done) => {
      this.end = () => {
        off.abort()
        done()
      }
    })
    navigator.locks
      .request('idle-timer:' + name, { signal: off.signal }, () => {
        this.leads = true
        return closed
      })
      .catch(() => {})
  }
  get leader(): boolean {
    if (!this.election) throw new Error('❌ Leader election is not enabled. To Enable it set the "leaderElection" property to true.')
    return this.leads ?? [...this.all.keys()].sort()[0] === this.id
  }
  private heard([kind, from, data]: Sent) {
    if (kind === 'hello' || kind === 'here') {
      this.all.set(from, (data as State) ?? 'active')
      if (kind === 'hello') this.send('here', this.all.get(this.id))
    } else if (kind === 'bye') this.all.delete(from)
    else if (kind === 'message') this.timer.tell('onMessage', data)
    else if (kind === 'pause' || kind === 'resume') this.timer[kind](true)
    else if (kind === 'start' || kind === 'reset' || kind === 'activate') {
      this.now(from)
      this.timer[kind](true)
    } else this.set(kind, from)
  }
  send(...sent: [Sent[0], unknown?]) {
    try {
      this.channel.postMessage([sent[0], this.id, sent[1]])
    } catch {}
  }
  now(from = this.id) {
    this.allIdle = false
    this.all.set(from, 'active')
    this.last = from === this.id
  }
  /** Idle and prompted only when all of them are. */
  set(state: State, from = this.id) {
    if (state === 'active') this.now(from)
    else this.all.set(from, state)
    if (from === this.id) this.send(state)
    if (state === 'active') return this.timer.becomeActive()
    if (![...this.all.values()].every((other) => other === state)) return
    if (state === 'prompted') this.timer.becomePrompted()
    else if (!this.allIdle) {
      this.allIdle = true
      this.timer.becomeIdle()
    }
  }
  close() {
    this.end?.()
    this.send('bye')
    this.channel.close()
  }
}

// ---------- One timer ----------
const MAX = 2147483647
function every<A extends unknown[]>(run: (...args: A) => void, ms: () => number): (...args: A) => void {
  let last = 0
  return (...args) => {
    const now = Date.now()
    if (now - last < ms()) return
    last = now
    run(...args)
  }
}
export class IdleTimer {
  /** The ones of now. */
  options: IdleOptions
  tabs: Tabs | undefined
  idle = false
  prompted = false
  private paused = false
  private bound: [EventTarget, string[]] | undefined
  private id: unknown = null
  private created = Date.now()
  private from = Date.now()
  private lastIdle: number | null = null
  private lastActive: number | null = null
  private idleTime = 0
  private totalIdle = 0
  private left = 0
  private late: ReturnType<typeof setTimeout> | undefined
  constructor(options: IdleOptions) {
    this.options = options
    this.check()
  }
  private get timers(): IdleTimers {
    return this.options.timers ?? page
  }
  private get first() {
    const { timeout, promptBeforeIdle } = this.options
    return timeout - promptBeforeIdle
  }
  private get second() {
    const { promptBeforeIdle, promptTimeout } = this.options
    return promptBeforeIdle || promptTimeout
  }
  check(): void {
    const { timeout, promptTimeout, promptBeforeIdle, debounce, throttle } = this.options
    if (promptBeforeIdle && promptTimeout) throw new Error('❌ Both promptTimeout and promptBeforeIdle can not be set. The promptTimeout property will be deprecated in a future version.')
    for (const [name, value] of Object.entries({ timeout, promptTimeout, promptBeforeIdle })) if (value >= MAX) throw new Error(`❌ The value for the ${name} property must fit in a 32 bit signed integer, ${MAX}.`)
    if (promptBeforeIdle >= timeout) throw new Error(`❌ The value for the promptBeforeIdle property must be less than the timeout property, ${timeout}.`)
    if (debounce > 0 && throttle > 0) throw new Error('❌ onAction can either be throttled or debounced, not both.')
  }
  tell(name: 'onPresenceChange' | 'onPrompt' | 'onIdle' | 'onActive' | 'onAction' | 'onMessage', value: unknown): void {
    ;(this.options[name] as ((value: unknown, timer: IdleTimerApi) => void) | undefined)?.(value, this.api)
  }

  // ---------- Events ----------
  private hear = every(
    (event: Event) => this.heard(event),
    () => this.options.eventsThrottle,
  )
  private action = every(
    (event: Event) => this.tell('onAction', event),
    () => this.options.throttle,
  )
  private sync = every(
    () => this.tabs?.set('active'),
    () => this.options.syncTimers,
  )
  bind(): void {
    const { element, events, immediateEvents } = this.options
    const target = element === undefined ? document : element
    if (this.bound || !target) return
    const names = [...new Set([...events, ...immediateEvents])]
    this.bound = [target, names]
    for (const name of names) target.addEventListener(name, this.hear, { capture: true, passive: true })
  }
  unbind(): void {
    const [target, names = []] = this.bound ?? []
    this.bound = undefined
    for (const name of names) target?.removeEventListener(name, this.hear, { capture: true })
  }
  private heard(event: Event) {
    const { startOnMount, debounce, immediateEvents, stopOnIdle, crossTab, syncTimers } = this.options
    if (!startOnMount && !this.lastActive) {
      this.lastActive = Date.now()
      this.tell('onActive', null)
    }
    if (debounce > 0) {
      clearTimeout(this.late)
      this.late = setTimeout(() => this.tell('onAction', event), debounce)
    } else this.action(event)
    if (this.prompted) return
    this.clear()
    const passed = Date.now() - (this.lastActive ?? Date.now())
    if ((!this.idle && immediateEvents.includes(event.type)) || (this.idle ? !stopOnIdle : passed >= this.first)) return this.turn(event)
    this.paused = false
    this.left = 0
    this.wait()
    if (crossTab && syncTimers) this.sync()
  }

  // ---------- What it is now ----------
  private clear() {
    if (this.id !== null) this.timers.clearTimeout(this.id)
    this.id = null
  }
  private wait(ms = 0, fresh = true) {
    this.clear()
    this.id = this.timers.setTimeout(() => this.turn(), ms || this.first)
    if (fresh) this.lastActive = Date.now()
  }
  private turn(event?: Event) {
    if (this.idle) this.to('active', event)
    else {
      clearTimeout(this.late)
      const passed = Date.now() - (this.lastActive ?? 0)
      this.to(this.second > 0 && !this.prompted && passed <= this.first + this.second ? 'prompted' : 'idle', event)
    }
  }
  private to(state: State, event?: Event) {
    if (this.tabs) this.tabs.set(state)
    else if (state === 'prompted') this.becomePrompted(event)
    else if (state === 'idle') this.becomeIdle()
    else this.becomeActive(event)
  }
  becomePrompted(event?: Event): void {
    if (!this.prompted && !this.idle) {
      this.tell('onPrompt', event)
      this.tell('onPresenceChange', { type: 'active', prompted: true })
    }
    this.left = 0
    this.prompted = true
    this.wait(this.second, false)
  }
  becomeIdle(): void {
    this.clear()
    const before = this.idle
    this.idle = true
    this.prompted = false
    if (!before) {
      this.lastIdle = Date.now()
      this.tell('onIdle', null)
      this.tell('onPresenceChange', { type: 'idle' })
    }
    // onIdle may have started it again.
    if (this.idle && this.options.stopOnIdle) this.unbind()
  }
  /** The idle time that ends now. */
  private settle() {
    if (!this.idle) return
    const passed = Date.now() - (this.lastIdle ?? Date.now())
    this.idleTime += passed
    this.totalIdle += passed
  }
  private fresh() {
    this.idle = this.prompted = this.paused = false
    this.left = 0
  }
  becomeActive(event?: Event): void {
    const before = this.idle || this.prompted
    this.settle()
    this.idle = this.prompted = false
    if (before) {
      this.tell('onActive', event)
      this.tell('onPresenceChange', { type: 'active', prompted: false })
    }
    this.bind()
    this.wait()
  }

  // ---------- What the page asks ----------
  start(remote = false): boolean {
    if (this.options.disabled) return false
    this.settle()
    this.fresh()
    this.bind()
    if (!remote) this.share('start')
    this.wait()
    return true
  }
  reset(remote = false): boolean {
    if (this.options.disabled) return false
    this.clear()
    this.settle()
    this.fresh()
    this.bind()
    this.from = Date.now()
    this.idleTime = 0
    if (!remote) this.share('reset')
    if (!this.options.startManually) this.wait()
    return true
  }
  activate(remote = false): boolean {
    if (this.options.disabled) return false
    this.becomeActive()
    this.fresh()
    this.from = Date.now()
    if (!remote) this.share('activate')
    return true
  }
  pause(remote = false): boolean {
    if (this.options.disabled || this.paused) return false
    this.hold()
    if (!remote) this.tabs?.send('pause')
    return true
  }
  /** Also when it becomes disabled. */
  hold(): void {
    this.left = this.remaining()
    this.paused = true
    this.unbind()
    this.clear()
  }
  resume(remote = false): boolean {
    if (this.options.disabled || !this.paused) return false
    this.paused = false
    if (!this.prompted) this.bind()
    if (!this.idle) this.wait(this.left)
    if (!remote) this.tabs?.send('resume')
    return true
  }
  private share(kind: 'start' | 'reset' | 'activate') {
    this.tabs?.now()
    this.tabs?.send(kind)
  }
  connect(name: string, election: boolean): () => void {
    const tabs = new Tabs(this, name, election)
    this.tabs = tabs
    return () => {
      tabs.close()
      this.tabs = undefined
    }
  }
  close(): void {
    clearTimeout(this.late)
    this.clear()
    this.unbind()
  }
  private remaining() {
    if (this.paused) return this.left
    const passed = this.lastActive ? Date.now() - this.lastActive : 0
    return Math.max(0, Math.floor((this.left || this.first + this.second) - passed))
  }
  private now(before: number) {
    return before + (this.idle ? Date.now() - (this.lastIdle ?? Date.now()) : 0)
  }
  api: IdleTimerApi = {
    start: () => this.start(),
    reset: () => this.reset(),
    activate: () => this.activate(),
    pause: () => this.pause(),
    resume: () => this.resume(),
    message: (data, self = false) => {
      if (self) this.tell('onMessage', data)
      this.tabs?.send('message', data)
      return true
    },
    isIdle: () => this.idle,
    isPrompted: () => this.prompted,
    // Without crossTab there is no answer, as in the original.
    isLeader: () => (this.tabs ? this.tabs.leader : (null as never)),
    isLastActiveTab: () => (this.tabs ? this.tabs.last : (null as never)),
    getTabId: () => (this.tabs ? this.tabs.id : (null as never)),
    getRemainingTime: () => this.remaining(),
    getElapsedTime: () => Date.now() - this.from,
    getTotalElapsedTime: () => Date.now() - this.created,
    getLastIdleTime: () => (this.lastIdle ? new Date(this.lastIdle) : null),
    getLastActiveTime: () => (this.lastActive ? new Date(this.lastActive) : null),
    getIdleTime: () => this.now(this.idleTime),
    getTotalIdleTime: () => this.now(this.totalIdle),
    getActiveTime: () => Math.max(0, Date.now() - this.from - this.now(this.idleTime)),
    getTotalActiveTime: () => Math.max(0, Date.now() - this.created - this.now(this.totalIdle)),
  }
}
