import './theme.mjs'
const container = document.getElementById('tessurix')
let dispose,
  pending,
  version = 0,
  overlay
const hints = new Map()
function hint(link) {
  if (
    !link ||
    navigator.connection?.saveData ||
    navigator.connection?.effectiveType?.includes('2g') ||
    document.cookie
  )
    return
  const url = new URL(link.href)
  if (
    url.username ||
    url.password ||
    url.origin !== location.origin ||
    url.search ||
    url.hash ||
    url.href === location.href ||
    hints.has(url.href) ||
    hints.size >= 8
  )
    return
  const promise = fetch(url, {
    credentials: 'omit',
    redirect: 'error',
    headers: { 'X-Tessurix-Prefetch': '1' },
  })
    .then(async (r) => {
      if (
        r.status !== 200 ||
        !r.headers.get('cache-control')?.includes('public') ||
        !r.headers.get('content-type')?.startsWith('text/html')
      )
        return
      const seconds = Number(/s-maxage=(\d+)/.exec(r.headers.get('cache-control'))?.[1])
      if (!seconds) return
      return {
        expires: performance.now() + seconds * 1000,
        response: new Response(await r.text(), { headers: r.headers }),
      }
    })
    .catch(() => undefined)
  hints.set(url.href, promise)
  setTimeout(() => {
    if (hints.get(url.href) === promise) hints.delete(url.href)
  }, 5000)
}
for (const name of ['pointerover', 'focusin', 'touchstart'])
  document.addEventListener(name, (e) => hint(e.target.closest?.('a[data-prefetch=intent]')), {
    passive: true,
  })
const observer =
  typeof IntersectionObserver === 'function' &&
  new IntersectionObserver((entries) => {
    for (const entry of entries)
      if (entry.isIntersecting) {
        observer.unobserve(entry.target)
        hint(entry.target)
      }
  })
function visibleLinks() {
  if (!observer) return
  observer.disconnect()
  for (const link of container.querySelectorAll('a[data-prefetch=visible]')) observer.observe(link)
}
visibleLinks()
async function hydrateIslands(page) {
  let active = true
  const stops = [
    () => {
      active = false
    },
  ]
  try {
    for (const el of page.querySelectorAll('[data-island]')) {
      const id = el.dataset.island
      if (!/^[a-f0-9]{24}$/.test(id) || el.parentElement?.closest('[data-island]'))
        throw Error('Invalid client boundary')
      let task,
        ready = false
      const start = () =>
        (task ??= import('/_tessurix/' + id + '.js').then((mod) => {
          if (active) {
            stops.push(mod.start(el))
            ready = true
          }
        }))
      const wake = () => start().catch((err) => console.error('Hydration failed', err))
      const click = async (event) => {
        if (ready) return
        event.preventDefault()
        event.stopImmediatePropagation()
        await wake()
        if (active && ready && event.target.isConnected) event.target.click?.()
      }
      const mode = el.dataset.hydrate
      if (!['visible', 'idle', 'interaction'].includes(mode)) {
        await start()
        continue
      }
      el.addEventListener('click', click, true)
      el.addEventListener('focusin', wake)
      stops.push(() => {
        el.removeEventListener('click', click, true)
        el.removeEventListener('focusin', wake)
      })
      if (mode === 'visible' && typeof IntersectionObserver === 'function') {
        const io = new IntersectionObserver((entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io.disconnect()
            wake()
          }
        })
        io.observe(el)
        stops.push(() => io.disconnect())
      } else if (mode !== 'interaction') {
        const handle = window.requestIdleCallback
          ? requestIdleCallback(wake, { timeout: 2000 })
          : setTimeout(wake, 100)
        stops.push(() => (window.cancelIdleCallback ? cancelIdleCallback(handle) : clearTimeout(handle)))
      }
    }
    return () => stops.splice(0).forEach((stop) => stop())
  } catch (error) {
    stops.forEach((stop) => stop())
    throw error
  }
}
function dismiss() {
  if (!overlay) return
  const { dialog, release, trigger } = overlay
  overlay = undefined
  release?.()
  dialog.close()
  dialog.remove()
  trigger?.focus()
}
function intercept(next, doc, url, release, pop) {
  const dialog = document.createElement('dialog')
  dialog.className = 'tx-dialog'
  dialog.setAttribute('aria-label', doc.title)
  const close = document.createElement('button')
  close.type = 'button'
  close.textContent = 'Fechar'
  close.onclick = () => history.back()
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    history.back()
  })
  dialog.append(close, ...next.childNodes)
  const from = location.href
  overlay = { dialog, from, release, trigger: document.activeElement }
  if (!pop) history.pushState({ from }, '', url)
  document.body.append(dialog)
  dialog.showModal()
}
async function activate(root, url) {
  const page = root.querySelector('[data-page]')
  const src = page.dataset.page
  page.querySelector('[data-tx-loading]')?.remove()
  if (!src) return hydrateIslands(page)
  if (!/^\/_tessurix\/[a-f0-9]{24}\.js$/.test(src)) throw Error('Invalid page bundle')
  return (await import(src)).start(page, url)
}
function swap(next) {
  let old = container
  while (
    old.firstElementChild?.dataset.layout &&
    old.firstElementChild.dataset.layout === next.firstElementChild?.dataset.layout
  ) {
    old = old.querySelector('[data-outlet]')
    next = next.querySelector('[data-outlet]')
  }
  old.replaceChildren(...next.childNodes)
}
async function navigate(url, pop = false, provided) {
  pending?.abort()
  pending = new AbortController()
  const seq = ++version
  if (overlay) {
    const restore = overlay.from === url.href
    dismiss()
    if (restore) {
      if (!pop) history.replaceState({}, '', url)
      return
    }
  }
  try {
    const hintResponse = !provided && !document.cookie ? hints.get(url.href) : undefined
    hints.clear()
    const saved = await hintResponse
    if (seq !== version) return
    const response =
      provided ??
      (saved?.expires > performance.now() ? saved.response : undefined) ??
      (await fetch(url, { signal: pending.signal, redirect: 'error' }))
    if (!response.ok || !response.headers.get('content-type')?.startsWith('text/html')) throw Error()
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html')
    const next = doc.getElementById('tessurix')
    if (!next || seq !== version) throw Error()
    const cleanup = await activate(next, url)
    if (seq !== version) {
      cleanup?.()
      return
    }
    if (next.querySelector('[data-page]')?.dataset.intercept === location.pathname) {
      intercept(next, doc, url, cleanup, pop)
      return
    }
    if (!pop) {
      history.replaceState({ y: scrollY }, '')
      history.pushState({ y: 0 }, '', url)
    }
    dispose?.()
    dispose = cleanup
    swap(next)
    visibleLinks()
    document.documentElement.lang = doc.documentElement.lang
    document.documentElement.dir = doc.documentElement.dir
    document.head.querySelectorAll('[data-tx-head]').forEach((el) => el.remove())
    document.head.append(...doc.head.querySelectorAll('[data-tx-head]'))
    document.title = doc.title
    const link = 'link[rel=stylesheet]:not([data-tx-head])'
    const style = doc.querySelector(link)
    if (style && !document.querySelector(link)) document.head.append(style)
    if (!style) document.querySelector(link)?.remove()
    const heading = container.querySelector('h1')
    heading?.setAttribute('tabindex', '-1')
    heading?.focus({ preventScroll: true })
    scrollTo(0, pop ? (history.state?.y ?? 0) : 0)
    if (url.hash) document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView()
    performance.mark('tessurix:navigation')
  } catch {
    if (seq === version) location.assign(url)
  }
}
dispose = await activate(container, new URL(location.href))
history.scrollRestoration = 'manual'
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href]')
  if (
    !link ||
    event.defaultPrevented ||
    event.button ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    link.target ||
    link.hasAttribute('download')
  )
    return
  const url = new URL(link.href)
  if (
    url.origin !== location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    (url.pathname === location.pathname && url.search === location.search && url.hash)
  )
    return
  event.preventDefault()
  navigate(url)
})
document.addEventListener('submit', async (event) => {
  const form = event.target
  if (
    event.defaultPrevented ||
    !(form instanceof HTMLFormElement) ||
    !form.hasAttribute('data-enhance') ||
    form.method !== 'post' ||
    form.target ||
    !/^\/_actions\/[\w-]+$/.test(form.getAttribute('action') ?? '')
  )
    return
  const data = new FormData(form, event.submitter)
  if ([...data.values()].some((v) => typeof v !== 'string')) return
  event.preventDefault()
  if (form.getAttribute('aria-busy') === 'true') return
  const start = version
  form.setAttribute('aria-busy', 'true')
  const status = form.querySelector('[role=status]')
  if (status) status.textContent = 'Enviando…'
  try {
    const res = await fetch(form.action, {
      method: 'POST',
      body: new URLSearchParams(data),
      mode: 'same-origin',
    })
    if (!form.isConnected || version !== start) return
    if (!res.ok || !res.redirected || !res.headers.get('content-type')?.startsWith('text/html'))
      throw Error('Submission failed')
    await navigate(new URL(res.url), false, res)
  } catch {
    if (status) status.textContent = 'Não foi possível enviar. Confira os dados.'
    form.dispatchEvent(new CustomEvent('tessurix:form-error', { bubbles: true }))
  } finally {
    form.removeAttribute('aria-busy')
  }
})
window.addEventListener('popstate', () => navigate(new URL(location.href), true))
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) {
    version++
    pending?.abort()
    dismiss()
    dispose?.()
  }
})
performance.mark('tessurix:boot')

if (__TX_DEV__) {
  let version = __TX_DEV__,
    busy = false
  setInterval(async () => {
    if (busy || document.hidden) return
    busy = true
    try {
      const res = await fetch('/_tessurix/dev', { cache: 'no-store' })
      if (!res.ok) return
      const { id, cssOnly } = await res.json()
      if (version === id) return
      const style = document.querySelector('link[rel=stylesheet]')
      if (style) {
        const next = style.cloneNode()
        next.href = '/style.css?v=' + encodeURIComponent(id)
        next.onload = () => style.remove()
        next.onerror = () => next.remove()
        document.head.append(next)
      }
      if (cssOnly !== version) {
        const y = scrollY
        await navigate(new URL(location.href), true)
        scrollTo(0, y)
      }
      version = id
      window.dispatchEvent(new CustomEvent('tessurix:hot', { detail: id }))
    } catch {
    } finally {
      busy = false
    }
  }, 600)
}
