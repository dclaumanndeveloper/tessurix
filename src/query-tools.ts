// The queries of the page, for whoever writes the program: what each one has, and how to change it.
import type { Query, QueryClient } from './query.js'

// biome-ignore lint/suspicious/noExplicitAny: a cache has values of many types
type Any = any
export type ToolsPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
export interface QueryToolsOptions {
  /** Default: false. */
  open?: boolean | undefined
  /** Where the button is. Default: bottom-right. */
  position?: ToolsPosition | undefined
  /** Draws only the list, always open, inside this element. */
  inside?: HTMLElement | undefined
  onClose?: (() => void) | undefined
}
const words = {
  pt: { title: 'Consultas', none: 'Nenhuma consulta', close: 'Fechar', refetch: 'Buscar', invalidate: 'Invalidar', reset: 'Reiniciar', remove: 'Remover', fetching: 'buscando', paused: 'em pausa', stale: 'antiga', fresh: 'nova', inactive: 'sem uso', error: 'erro', pending: 'esperando', uses: 'componentes', at: 'atualizada às' },
  en: { title: 'Queries', none: 'No queries', close: 'Close', refetch: 'Refetch', invalidate: 'Invalidate', reset: 'Reset', remove: 'Remove', fetching: 'fetching', paused: 'paused', stale: 'stale', fresh: 'fresh', inactive: 'inactive', error: 'error', pending: 'pending', uses: 'components', at: 'updated at' },
}
type Word = keyof (typeof words)['en']
const colors: Partial<Record<Word, string>> = { fetching: '#06c', paused: '#80a', stale: '#950', fresh: '#070', inactive: '#555', error: '#c00', pending: '#555' }
const stateOf = (query: Query<Any, Any>): Word => {
  const { fetchStatus, status } = query.state
  if (fetchStatus !== 'idle') return fetchStatus
  if (status !== 'success') return status
  return !query.getObserversCount() ? 'inactive' : query.isStale() ? 'stale' : 'fresh'
}
function element(tag: string, style: Partial<CSSStyleDeclaration>, text = ''): HTMLElement {
  const made = document.createElement(tag)
  Object.assign(made.style, style)
  made.textContent = text
  return made
}
const button = (text: string, press: () => void, style: Partial<CSSStyleDeclaration> = {}) => {
  const made = element('button', { font: 'inherit', color: 'inherit', background: 'none', border: '1px solid #888', borderRadius: '6px', padding: '4px 8px', cursor: 'pointer', ...style }, text)
  made.setAttribute('type', 'button')
  made.addEventListener('click', press)
  return made
}
const written = (value: unknown): string => {
  try {
    return JSON.stringify(value, (_name, part) => (typeof part === 'bigint' ? part + 'n' : part), 2) ?? String(value)
  } catch {
    return String(value)
  }
}
/** Draws the button and the list. Returns the function that takes them away. */
export function showQueryTools(client: QueryClient, { open = false, position = 'bottom-right', inside, onClose }: QueryToolsOptions = {}): () => void {
  const text = words[document.documentElement.lang.startsWith('pt') ? 'pt' : 'en']
  const [side, edge] = position.split('-') as ['top' | 'bottom', 'left' | 'right']
  const box = element('div', { colorScheme: 'light', color: '#111', font: '13px/1.4 system-ui,sans-serif', ...(inside ? { height: '100%' } : { position: 'fixed', zIndex: '99999', [side]: '12px', [edge]: '12px' }) })
  box.dataset.txQueries = ''
  let chosen: string | undefined
  let shown = !!inside || open
  let waits = false
  const draw = () => {
    waits = false
    const cache = client.getQueryCache()
    const all = cache.getAll()
    if (!shown) {
      const toggle = button(`${text.title} ${all.length}`, () => put(true), { background: '#fff', borderRadius: '99px' })
      toggle.setAttribute('aria-expanded', 'false')
      box.replaceChildren(toggle)
      return
    }
    const panel = element('section', { background: '#fff', border: '1px solid #888', borderRadius: '10px', padding: '10px', overflow: 'auto', boxSizing: 'border-box', ...(inside ? { height: '100%' } : { width: 'min(460px,calc(100vw - 24px))', maxHeight: '60vh' }) })
    panel.setAttribute('aria-label', text.title)
    const head = element('header', { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' })
    head.append(element('strong', {}, `${text.title} ${all.length}`))
    if (!inside || onClose) head.append(button(text.close, () => (inside ? onClose?.() : put(false))))
    panel.append(head)
    if (!all.length) panel.append(element('p', { margin: '0' }, text.none))
    const list = element('ul', { listStyle: 'none', margin: '0', padding: '0' })
    for (const query of all) {
      const item = element('li', { borderTop: '1px solid #ddd' })
      const state = stateOf(query)
      const row = button('', () => {
        chosen = chosen === query.queryHash ? undefined : query.queryHash
        draw()
      }, { display: 'flex', gap: '8px', width: '100%', border: '0', textAlign: 'left', borderRadius: '0' })
      row.setAttribute('aria-expanded', String(chosen === query.queryHash))
      row.append(element('b', { color: colors[state] ?? '#111', flex: '0 0 5.5em' }, text[state]), element('code', { overflowWrap: 'anywhere' }, query.queryHash))
      item.append(row)
      if (chosen === query.queryHash) {
        const { data, error, dataUpdatedAt } = query.state
        const actions = element('div', { display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '4px 8px' })
        const only = { queryKey: query.queryKey, exact: true }
        actions.append(
          button(text.refetch, () => void query.fetch().catch(() => {})),
          button(text.invalidate, () => void client.invalidateQueries(only)),
          button(text.reset, () => void client.resetQueries(only)),
          button(text.remove, () => client.removeQueries(only)),
        )
        const about = [`${query.getObserversCount()} ${text.uses}`, dataUpdatedAt && `${text.at} ${new Date(dataUpdatedAt).toLocaleTimeString()}`].filter(Boolean).join(', ')
        item.append(actions, element('p', { margin: '4px 8px' }, about), element('pre', { margin: '0 8px 8px', padding: '8px', background: '#f4f4f4', overflow: 'auto', maxHeight: '30vh' }, error ? String(error) : written(data)))
      }
      list.append(item)
    }
    panel.append(list)
    const { scrollTop = 0 } = box.firstElementChild ?? {}
    // The keyboard stays where it was.
    const place = [...box.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement)
    box.replaceChildren(panel)
    panel.scrollTop = scrollTop
    if (place >= 0) [...box.querySelectorAll('button')][place]?.focus()
  }
  const put = (now: boolean) => {
    shown = now
    draw()
    box.querySelector('button')?.focus()
  }
  draw()
  ;(inside ?? document.body).append(box)
  const stop = client.getQueryCache().subscribe(() => {
    if (waits) return
    waits = true
    setTimeout(() => box.isConnected && draw(), 50)
  })
  return () => {
    stop()
    box.remove()
  }
}
