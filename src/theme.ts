// The theme of the page: light, dark, the one of the system, or any name of the project.
import { effect, h, type Readable, Script, signal } from './runtime.js'

type DataAttribute = `data-${string}`
export type Attribute = DataAttribute | 'class'
export interface ThemeOptions {
  /** Names of the themes. Default: light and dark. */
  themes?: string[] | undefined
  /** This page always uses this theme. The choice of the visitor stays saved. */
  forcedTheme?: string | undefined
  /** Adds the theme "system", which follows the device. Default: true. */
  enableSystem?: boolean | undefined
  /** The change does not run the transitions of the CSS. */
  disableTransitionOnChange?: boolean | undefined
  /** Fields and scroll bars of the browser follow the theme. Default: true. */
  enableColorScheme?: boolean | undefined
  /** Name in localStorage. Default: theme. */
  storageKey?: string | undefined
  /** For who did not choose yet. Default: system, or light without enableSystem. */
  defaultTheme?: string | undefined
  /** What changes in <html>. Default: data-theme. */
  attribute?: Attribute | Attribute[] | undefined
  /** Value of the attribute for each theme. */
  value?: Record<string, string> | undefined
}
export interface ThemeState {
  /** What the visitor chose, which may be "system". Not known on the server. */
  theme: string | undefined
  /** The same, with "system" already changed to light or dark. */
  resolvedTheme: string | undefined
  /** What the device asks for. */
  systemTheme: 'light' | 'dark' | undefined
}
interface Rules {
  names: string[]
  forced: string | undefined
  system: boolean
  still: boolean
  scheme: boolean
  key: string
  first: string
  places: Attribute[]
  value: Record<string, string> | undefined
}
interface Store {
  rules: Rules
  state: ThemeState
  watchers: Set<() => void>
  started: boolean
}
const rulesOf = (options: ThemeOptions): Rules => {
  const system = options.enableSystem ?? true
  return {
    names: options.themes ?? ['light', 'dark'],
    forced: options.forcedTheme,
    system,
    still: options.disableTransitionOnChange ?? false,
    scheme: options.enableColorScheme ?? true,
    key: options.storageKey ?? 'theme',
    first: options.defaultTheme ?? (system ? 'system' : 'light'),
    places: [options.attribute ?? 'data-theme'].flat(),
    value: options.value,
  }
}
const unknown: ThemeState = { theme: undefined, resolvedTheme: undefined, systemTheme: undefined }
// The islands of a page may have their own copy of this file. All of them share one store.
const slot = Symbol.for('tessurix.theme')
const fresh = (): Store => ({ rules: rulesOf({}), state: unknown, watchers: new Set(), started: false })
const store = (): Store => {
  if (typeof document === 'undefined') return fresh()
  const shared = globalThis as { [slot]?: Store }
  return (shared[slot] ??= fresh())
}
const question = '(prefers-color-scheme: dark)'

/** Puts the theme in <html>. It runs alone in the page, before anything is drawn, so it uses nothing from outside. */
const code = `(r=>{let e=document.documentElement,t=r.forced;if(!t)try{t=localStorage.getItem(r.key)}catch{}t||=r.first;if(r.system&&t==='system')t=matchMedia('${question}').matches?'dark':'light';let v=r.value?r.value[t]:t;for(let p of r.places)if(p==='class'){for(let n of r.value?Object.values(r.value):r.names)e.classList.remove(...n.split(' '));if(v)e.classList.add(...v.split(' '))}else v?e.setAttribute(p,v):e.removeAttribute(p);if(r.scheme)e.style.colorScheme=t==='light'||t==='dark'?t:r.first==='light'||r.first==='dark'?r.first:''})`
/** The text of the script for the beginning of the page. */
export const themeCode = (options: ThemeOptions = {}): string => code + '(' + JSON.stringify(rulesOf(options)).replaceAll('<', '\\u003c') + ')'

function apply() {
  const { rules, state } = store()
  const root = document.documentElement
  const name = (rules.forced ?? state.resolvedTheme)!
  const value = rules.value ? rules.value[name] : name
  const sheet = rules.still ? new CSSStyleSheet() : undefined
  if (sheet) {
    sheet.insertRule('*,*::before,*::after{transition:none!important}')
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  }
  for (const place of rules.places)
    if (place === 'class') {
      for (const other of rules.value ? Object.values(rules.value) : rules.names) root.classList.remove(...other.split(' '))
      if (value) root.classList.add(...value.split(' '))
    } else if (value) root.setAttribute(place, value)
    else root.removeAttribute(place)
  const plain = (text: string) => text === 'light' || text === 'dark'
  if (rules.scheme) root.style.colorScheme = plain(name) ? name : plain(rules.first) ? rules.first : ''
  if (!sheet) return
  // The browser has to see the new colors before the transitions return.
  void getComputedStyle(document.body).color
  setTimeout(() => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((item) => item !== sheet)
  }, 1)
}
function put(theme: string) {
  const own = store()
  const systemTheme = matchMedia(question).matches ? 'dark' : 'light'
  const next: ThemeState = {
    theme,
    resolvedTheme: own.rules.system && theme === 'system' ? systemTheme : theme,
    systemTheme: own.rules.system ? systemTheme : undefined,
  }
  const same = next.theme === own.state.theme && next.resolvedTheme === own.state.resolvedTheme && next.systemTheme === own.state.systemTheme
  if (!same) own.state = next
  apply()
  if (!same) for (const notify of [...own.watchers]) notify()
}
const saved = () => {
  const { key, first } = store().rules
  try {
    return localStorage.getItem(key) || first
  } catch {
    // The visitor may have blocked the storage.
    return first
  }
}
/** The options for the whole page. Only the browser uses it, after the first drawing. */
export function startTheme(options: ThemeOptions = {}): void {
  if (typeof document === 'undefined') return
  const own = store()
  const rules = rulesOf(options)
  const changed = JSON.stringify(rules) !== JSON.stringify(own.rules)
  own.rules = rules
  if (own.started && !changed) return
  if (!own.started) {
    own.started = true
    matchMedia(question).addEventListener('change', () => put(store().state.theme ?? saved()))
    addEventListener('storage', (event) => {
      if (event.key === store().rules.key) put(event.newValue || store().rules.first)
    })
  }
  put(saved())
}
export function setTheme(next: string | ((theme: string) => string)): void {
  const own = store()
  const theme = typeof next === 'function' ? next(own.state.theme ?? saved()) : next
  try {
    localStorage.setItem(own.rules.key, theme)
  } catch {
    // The choice stays until the page closes.
  }
  put(theme)
}
export const themeNow = (): ThemeState => store().state
/** The names of the themes, with "system" when it is allowed. */
export const themeNames = (options?: ThemeOptions): string[] => {
  const { names, system } = options ? rulesOf(options) : store().rules
  return system ? [...names, 'system'] : names
}
/** Calls notify on each change. */
export function watchTheme(notify: () => void): () => void {
  const own = store()
  own.watchers.add(notify)
  return () => void own.watchers.delete(notify)
}
/** The options that the script of the page left in the document. */
export const written = (): ThemeOptions => {
  const text = document.querySelector('script[data-tx-theme]')?.getAttribute('data-tx-theme')
  return text ? (JSON.parse(text) as ThemeOptions) : {}
}
/** At the beginning of the first layout: the page is already drawn with the right colors. */
export const Theme = (options: ThemeOptions): HTMLElement => h(Script, { 'data-tx-theme': JSON.stringify(options), children: themeCode(options) })
/** The theme as a signal, for components of Tessurix. It starts empty, the same as the HTML of the server. */
export function useTheme(): { state: Readable<ThemeState>; themes: string[]; setTheme: typeof setTheme } {
  const state = signal<ThemeState>(unknown)
  effect(() => {
    if (!store().started) startTheme(written())
    const follow = () => state.set(themeNow())
    follow()
    return watchTheme(follow)
  })
  return { state, themes: typeof document === 'undefined' || store().started ? themeNames() : themeNames(written()), setTheme }
}
