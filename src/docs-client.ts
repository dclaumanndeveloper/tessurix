/** What the screens of a documentation do in the browser. Once, in src/pages/_instrumentation.client.ts: startDocs(). */
import type { SearchIndex, SearchResult } from './docs.js'
import { navigate, pageUrl } from './runtime.js'
import { setTheme, startTheme, themeNow, written } from './theme.js'

const all = <T extends Element = HTMLElement>(selector: string, from: ParentNode = document) => [...from.querySelectorAll<T>(selector)]
const plain = (url: string) => {
  const { pathname } = new URL(url, location.href)
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
}
const store = (kind: 'localStorage' | 'sessionStorage', key: string, value?: string): string | null => {
  try {
    if (value === undefined) return window[kind].getItem(key)
    window[kind].setItem(key, value)
  } catch {
    // The visitor may have blocked the storage.
  }
  return null
}

// ---- the menu, which stays when the page changes

function follow() {
  const here = plain(location.href)
  const same = (link: HTMLAnchorElement) => link.origin === location.origin && plain(link.href) === here
  const mark = (link: Element, name: string, on: boolean) => (on ? link.setAttribute('aria-current', name) : link.removeAttribute('aria-current'))
  for (const link of all<HTMLAnchorElement>('[data-td-active]')) mark(link, 'page', same(link) || (link.dataset.tdActive === 'nested-url' && here.startsWith(plain(link.href) + '/')))
  for (const side of all('.td-side-nav')) {
    const lists = all('[data-td-root]', side)
    let shown: HTMLElement | undefined
    for (const list of lists) {
      let has = false
      for (const link of all<HTMLAnchorElement>('.td-side-link', list)) {
        const on = same(link)
        mark(link, 'page', on)
        if (!on) continue
        has = true
        for (let up = link.closest('details'); up; up = up.parentElement?.closest('details') ?? null) up.open = true
      }
      // The parts come after the whole menu, and the inner one is the last.
      if (has) shown = list
    }
    if (shown) for (const list of lists) list.hidden = list !== shown
    const link = shown?.querySelector<HTMLElement>('[aria-current]')
    if (link && side.clientHeight) {
      const [a, b] = [link.getBoundingClientRect(), side.getBoundingClientRect()]
      if (a.top < b.top || a.bottom > b.bottom) side.scrollTop += a.top - b.top - side.clientHeight / 2
    }
  }
  const parts = all('[data-td-part]')
  const now = parts.filter((part) => part.dataset.tdPart?.split(' ').some((url) => plain(url) === here)).at(-1)
  if (now)
    for (const part of parts) {
      const on = part.getAttribute('href') === now.getAttribute('href')
      mark(part, 'true', on)
      const name = part.closest('.td-parts')?.querySelector('[data-td-part-name]')
      if (on && name) name.textContent = part.querySelector('strong')?.textContent ?? ''
    }
  const page = document.querySelector<HTMLElement>('[data-td-languages]')?.dataset.tdLanguages
  if (page) {
    const urls = JSON.parse(page) as Record<string, string>
    for (const link of all('[data-td-language]')) {
      const url = urls[link.dataset.tdLanguage ?? '']
      if (url) link.setAttribute('href', url)
      mark(link, 'true', !!url && plain(url) === here)
    }
  }
}

// ---- the headings on the screen

let watching: AbortController | undefined
function headings() {
  watching?.abort()
  const links = all<HTMLAnchorElement>('[data-td-toc]')
  const ids = [...new Set(links.map((link) => decodeURIComponent(link.hash.slice(1))))]
  const found = ids.flatMap((id) => document.getElementById(id) ?? [])
  if (!found.length) return
  watching = new AbortController()
  let waiting = false
  const update = () => {
    waiting = false
    const height = innerHeight
    const seen = found.filter((item, i) => {
      const next = found[i + 1]
      return item.getBoundingClientRect().top < height * 0.9 && (next ? next.getBoundingClientRect().top > 96 : true)
    })
    const single = !!document.querySelector('.td-toc[data-single]')
    const active = new Set((single ? seen.slice(0, 1) : seen).map((item) => item.id))
    for (const link of links) link.toggleAttribute('data-active', active.has(decodeURIComponent(link.hash.slice(1))))
    const first = links.find((link) => link.hasAttribute('data-active'))
    for (const name of all('[data-td-toc-now]')) name.textContent = first?.textContent ?? ''
  }
  const later = () => {
    if (waiting) return
    waiting = true
    requestAnimationFrame(update)
  }
  for (const name of ['scroll', 'resize']) addEventListener(name, later, { passive: true, signal: watching.signal })
  update()
}

// ---- the tabs

const inside = (tabs: Element, selector: string) => all(selector, tabs).filter((item) => item.closest('[data-td-tabs]') === tabs)
let made = 0
function choose(tabs: HTMLElement, value: string): boolean {
  const buttons = inside(tabs, '[data-td="tab"]')
  if (!buttons.some((button) => button.dataset.value === value)) return false
  for (const button of buttons) {
    const on = button.dataset.value === value
    button.setAttribute('aria-selected', String(on))
    button.tabIndex = on ? 0 : -1
  }
  for (const panel of inside(tabs, '[data-td="panel"]')) panel.hidden = panel.dataset.value !== value
  return true
}
function prepareTabs() {
  for (const tabs of all('[data-td-tabs]:not([data-ready])')) {
    tabs.dataset.ready = ''
    const id = 'td-' + ++made
    const buttons = inside(tabs, '[data-td="tab"]')
    for (const [i, panel] of inside(tabs, '[data-td="panel"]').entries()) {
      const button = buttons.find((item) => item.dataset.value === panel.dataset.value)
      panel.id ||= id + '-' + i
      if (!button) continue
      button.id ||= id + '-tab-' + i
      button.setAttribute('aria-controls', panel.id)
      panel.setAttribute('aria-labelledby', button.id)
    }
    const { group, persist } = tabs.dataset
    const saved = group && (persist === undefined ? store('sessionStorage', group) : store('localStorage', group))
    if (saved) choose(tabs, saved)
    else if (buttons.length && !buttons.some((button) => button.getAttribute('aria-selected') === 'true')) choose(tabs, buttons[0]?.dataset.value ?? '')
  }
}
function press(button: HTMLElement) {
  const tabs = button.closest<HTMLElement>('[data-td-tabs]')
  const value = button.dataset.value
  if (!tabs || value === undefined) return
  const top = button.getBoundingClientRect().top
  const { group, persist, anchor } = tabs.dataset
  choose(tabs, value)
  if (group) {
    store(persist === undefined ? 'sessionStorage' : 'localStorage', group, value)
    for (const other of all('[data-td-tabs]')) if (other !== tabs && other.dataset.group === group) choose(other, value)
    // The ones above changed their height: the button stays under the pointer.
    scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' })
  }
  const id = anchor !== undefined && inside(tabs, '[data-td="panel"]').find((panel) => panel.dataset.value === value)?.id
  if (id && !/^td-\d/.test(id)) history.replaceState(history.state, '', '#' + id)
}
/** The address may point to something that is closed. */
function reveal() {
  const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)))
  if (!target) return
  for (let up: Element | null = target; up; up = up.parentElement) {
    if (up instanceof HTMLDetailsElement) up.open = true
    if (up instanceof HTMLElement && up.dataset.td === 'panel') {
      const tabs = up.closest<HTMLElement>('[data-td-tabs]')
      if (tabs) choose(tabs, up.dataset.value ?? '')
    }
  }
}

// ---- the search

let index: Promise<(query: string, options: { tag?: string | undefined; locale?: string | undefined }) => SearchResult[]> | undefined
async function ask(dialog: HTMLElement, query: string, tag: string, signal: AbortSignal): Promise<SearchResult[]> {
  const { api = '/api/search', type, locale } = dialog.dataset
  if (type === 'static') {
    index ??= Promise.all([fetch(api).then((response) => (response.ok ? (response.json() as Promise<SearchIndex>) : Promise.reject(Error(String(response.status))))), import('./docs-search.js')]).then(([{ pages }, { searchPages }]) => searchPages(pages))
    index.catch(() => {
      index = undefined
    })
    return (await index)(query, { tag: tag || undefined, locale })
  }
  const url = new URL(api, location.href)
  url.searchParams.set('query', query)
  if (tag) url.searchParams.set('tag', tag)
  if (locale) url.searchParams.set('locale', locale)
  const response = await fetch(url, { signal })
  if (!response.ok) throw Error(String(response.status))
  return (await response.json()) as SearchResult[]
}
const folded = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** The text with the words that were asked in <mark>. The API is of the site, but its texts are not HTML. */
function marked(text: string, query: string): Node[] {
  const words = folded(query).match(/[\p{L}\p{N}_]+/gu) ?? []
  const letters = [...text]
  const flat = letters.map(folded)
  const at = [0]
  for (const letter of flat) at.push((at.at(-1) as number) + letter.length)
  const whole = flat.join('')
  const lit = new Set<number>()
  for (const word of words)
    for (let i = whole.indexOf(word); i >= 0; i = whole.indexOf(word, i + 1)) for (let k = 0; k < letters.length; k++) if ((at[k] as number) < i + word.length && (at[k + 1] as number) > i) lit.add(k)
  const out: Node[] = []
  for (let i = 0; i < letters.length; ) {
    const on = lit.has(i)
    let end = i
    while (end < letters.length && lit.has(end) === on) end++
    const part = letters.slice(i, end).join('')
    if (on) {
      const mark = document.createElement('mark')
      mark.textContent = part
      out.push(mark)
    } else out.push(new Text(part))
    i = end
  }
  return out
}
let first: Node[] | undefined
let running: AbortController | undefined
let wait: ReturnType<typeof setTimeout> | undefined
const theDialog = () => document.querySelector<HTMLDialogElement>('dialog[data-td-search-dialog]')
const options = (dialog: HTMLElement) => all('[role=option]', dialog)
function select(dialog: HTMLElement, chosen: HTMLElement | undefined) {
  const input = dialog.querySelector('input')
  for (const option of options(dialog)) option.setAttribute('aria-selected', String(option === chosen))
  if (chosen) {
    input?.setAttribute('aria-activedescendant', chosen.id)
    chosen.scrollIntoView({ block: 'nearest' })
  } else input?.removeAttribute('aria-activedescendant')
}
function show(dialog: HTMLElement, items: Node[] | undefined, none: boolean) {
  const list = dialog.querySelector<HTMLElement>('[role=listbox]')
  const empty = dialog.querySelector<HTMLElement>('.td-none')
  if (!list || !empty) return
  if (items) list.replaceChildren(...items)
  empty.hidden = !none
  dialog.querySelector('input')?.setAttribute('aria-expanded', String(!!list.childElementCount))
  for (const [i, option] of options(dialog).entries()) option.id = 'td-result-' + i
  select(dialog, options(dialog)[0])
}
function row({ type, url, content, breadcrumbs }: SearchResult, query: string): HTMLElement {
  const item = document.createElement('li')
  item.setAttribute('role', 'option')
  item.dataset.kind = type
  const link = document.createElement('a')
  link.href = pageUrl(url)
  link.tabIndex = -1
  link.append(...marked(content, query))
  if (breadcrumbs?.length) {
    const place = document.createElement('small')
    place.textContent = breadcrumbs.join(' › ')
    link.append(place)
  }
  item.append(link)
  return item
}
function look(dialog: HTMLDialogElement) {
  const query = dialog.querySelector('input')?.value.trim() ?? ''
  const tag = dialog.querySelector<HTMLElement>('[data-td-tag][aria-pressed=true]')?.dataset.tdTag ?? ''
  clearTimeout(wait)
  running?.abort()
  if (!query) return show(dialog, first, false)
  const own = new AbortController()
  running = own
  wait = setTimeout(
    async () => {
      try {
        const found = await ask(dialog, query, tag, own.signal)
        if (!own.signal.aborted) show(dialog, found.map((item) => row(item, query)), !found.length)
      } catch (error) {
        if (own.signal.aborted) return
        console.error('A busca falhou', error)
        show(dialog, [], true)
      }
    },
    dialog.dataset.type === 'static' ? 0 : Number(dialog.dataset.delay ?? 100),
  )
}
export function openSearch(): void {
  const dialog = theDialog()
  if (!dialog || dialog.open) return
  first ??= [...(dialog.querySelector('[role=listbox]')?.childNodes ?? [])]
  dialog.showModal()
  const input = dialog.querySelector('input')
  input?.select()
  show(dialog, input?.value.trim() ? undefined : first, false)
}
export const closeSearch = (): void => theDialog()?.close()

// ---- the rest

async function copy(button: HTMLElement, text: () => string | Promise<string>) {
  const label = button.getAttribute('aria-label')
  try {
    await navigator.clipboard.writeText(await text())
  } catch (error) {
    return console.error('Não foi possível copiar', error)
  }
  button.dataset.done = ''
  if (label) button.setAttribute('aria-label', button.dataset.copied ?? label)
  setTimeout(() => {
    delete button.dataset.done
    if (label) button.setAttribute('aria-label', label)
  }, 1500)
}
function codeOf(button: HTMLElement): string {
  const pre = button.closest('figure')?.querySelector('pre')?.cloneNode(true) as HTMLElement | undefined
  // The lines that leave with the change are not to be copied.
  for (const item of pre ? all('.nd-copy-ignore, .diff.remove', pre) : []) {
    if (item.nextSibling?.nodeType === Node.TEXT_NODE) item.nextSibling.remove()
    item.remove()
  }
  return pre?.textContent ?? ''
}
function zoom(button: HTMLElement) {
  const image = button.querySelector('img')
  if (!image) return
  const dialog = document.createElement('dialog')
  dialog.className = 'td-lightbox'
  const big = new Image()
  big.src = button.dataset.tdZoom || image.currentSrc || image.src
  // The largest file that the page has.
  if (!button.dataset.tdZoom && image.srcset) {
    big.srcset = image.srcset
    big.sizes = '100vw'
  }
  big.alt = image.alt
  dialog.append(big)
  dialog.setAttribute('aria-label', image.alt || 'Imagem')
  if (button.dataset.caption) {
    const caption = document.createElement('p')
    caption.textContent = button.dataset.caption
    dialog.append(caption)
  }
  dialog.addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
}
function banners() {
  for (const banner of all('[data-td-banner]')) if (store('localStorage', 'nd-banner-' + banner.id) === 'true') banner.hidden = true
}

function click(event: MouseEvent) {
  const target = event.target instanceof Element ? event.target : undefined
  if (!target) return
  // The lists and the menus that float close with a click out of them, or in one of their links.
  for (const menu of all<HTMLDetailsElement>('details[data-td-close][open]')) if (!menu.contains(target) || target.closest('a')?.closest('details[data-td-close]') === menu) menu.open = false
  const side = document.getElementById('nd-sidebar')
  if (side?.matches(':popover-open') && target.closest('#nd-sidebar a')) side.hidePopover()
  const button = target.closest<HTMLElement>('button')
  const dialog = theDialog()
  if (dialog && target === dialog) dialog.close()
  const result = target.closest<HTMLAnchorElement>('[data-td-search-dialog] [role=option] a')
  if (result && !event.ctrlKey && !event.metaKey && !event.shiftKey) dialog?.close()
  if (!button) return
  const { dataset } = button
  if (dataset.tdSearch !== undefined) openSearch()
  else if (dataset.tdCloseSearch !== undefined) closeSearch()
  else if (dataset.tdTheme !== undefined) setTheme(themeNow().resolvedTheme === 'dark' ? 'light' : 'dark')
  else if (dataset.tdCopy !== undefined) void copy(button, () => codeOf(button))
  else if (dataset.tdCopyUrl) void copy(button, async () => (await fetch(dataset.tdCopyUrl ?? '')).text())
  else if (dataset.tdZoom !== undefined) zoom(button)
  else if (dataset.td === 'tab') press(button)
  else if (dataset.tdHide !== undefined) {
    const banner = button.closest<HTMLElement>('[data-td-banner]')
    if (banner) {
      banner.hidden = true
      store('localStorage', 'nd-banner-' + banner.id, 'true')
    }
  } else if (dataset.tdTag !== undefined && dialog) {
    for (const other of all('[data-td-tag]', dialog)) other.setAttribute('aria-pressed', String(other === button))
    look(dialog)
  }
}
function key(event: KeyboardEvent) {
  const target = event.target instanceof HTMLElement ? event.target : undefined
  const dialog = theDialog()
  const typing = target?.matches('input, textarea, select') || target?.isContentEditable
  const wanted = ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') || (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey)
  if (dialog && dialog.dataset.hotKey === 'true' && wanted) {
    event.preventDefault()
    dialog.open ? dialog.close() : openSearch()
  } else if (dialog?.open && target && dialog.contains(target)) {
    const list = options(dialog)
    const at = list.findIndex((option) => option.getAttribute('aria-selected') === 'true')
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      select(dialog, list.at((at + (event.key === 'ArrowDown' ? 1 : -1)) % list.length))
    } else if (event.key === 'Enter' && target.matches('input') && !event.isComposing) {
      event.preventDefault()
      const link = list[at]?.querySelector('a')
      if (!link) return
      dialog.close()
      if (link.origin === location.origin) void navigate(link.href)
      else location.assign(link.href)
    } else if (event.key === 'Escape') {
      // The field would only lose its text.
      event.preventDefault()
      dialog.close()
    }
  } else if (target?.dataset.td === 'tab') {
    const list = inside(target.closest('[data-td-tabs]') as Element, '[data-td="tab"]')
    const at = list.indexOf(target)
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key]
    const button = next === undefined ? undefined : list.at(next % list.length)
    if (!button) return
    event.preventDefault()
    button.focus()
    press(button)
  } else if (event.key === 'Escape') for (const menu of all<HTMLDetailsElement>('details[data-td-close][open]')) {
    menu.open = false
    menu.querySelector('summary')?.focus()
  }
}
/** One accordion at a time. */
function toggle(event: Event) {
  const item = event.target
  if (!(item instanceof HTMLDetailsElement) || !item.open || item.dataset.td !== 'accordion') return
  const group = item.closest('[data-td-single]')
  for (const other of group ? all<HTMLDetailsElement>('details[data-td="accordion"][open]', group) : []) if (other !== item && other.closest('[data-td-single]') === group && !other.contains(item)) other.open = false
}

let started = false
/** Runs once. The page may come later: the listeners are of the document. */
export function startDocs(): void {
  if (started || typeof document === 'undefined') return
  started = true
  const arrive = () => {
    prepareTabs()
    follow()
    reveal()
    headings()
    banners()
    if (document.querySelector('.td-theme')) startTheme(written())
    if (/Mac|iPhone|iPad/.test(navigator.platform)) for (const hint of all('[data-td-key]')) hint.textContent = '⌘ K'
  }
  document.addEventListener('click', click)
  document.addEventListener('keydown', key)
  document.addEventListener('toggle', toggle, true)
  document.addEventListener('input', (event) => {
    const dialog = theDialog()
    if (dialog && event.target instanceof Element && dialog.contains(event.target)) look(dialog)
  })
  addEventListener('hashchange', reveal)
  document.addEventListener('tessurix:route', () => requestAnimationFrame(arrive))
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrive, { once: true })
  else arrive()
}
