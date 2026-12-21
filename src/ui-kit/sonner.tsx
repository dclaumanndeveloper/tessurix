import { h, uiComponent, type Child } from '../runtime.js'

type Notice = {
  message: string
  id?: string
  variant?: 'success' | 'error' | 'info' | 'loading'
  description?: string
  duration?: number
  action?: { label: string; run: () => void }
}
export function notify(message: string | Notice) {
  const detail: Notice = typeof message === 'string' ? { message } : message
  const id = detail.id ?? crypto.randomUUID()
  document.dispatchEvent(new CustomEvent('tessurix:toast', { detail: { ...detail, id } }))
  return id
}
export function dismissNotice(id: string) {
  document.dispatchEvent(new CustomEvent('tessurix:dismiss', { detail: id }))
}
export async function notifyPromise<T>(
  task: Promise<T>,
  labels: { loading: string; success: string; error: string },
) {
  const id = notify({ message: labels.loading, variant: 'loading' })
  try {
    const value = await task
    notify({ id, message: labels.success, variant: 'success' })
    return value
  } catch (error) {
    notify({ id, message: labels.error, variant: 'error' })
    throw error
  }
}
function renderSonner({ children, limit = 5 }: { children?: Child; limit?: number }) {
  function setup(el: HTMLElement) {
    const notices = new Map<string, () => void>()
    function push(event: Event) {
      const notice = (event as CustomEvent<Notice>).detail
      if (!notice || typeof notice.message !== 'string' || !notice.id) return
      const id = notice.id
      notices.get(id)?.()
      const item = document.createElement('div')
      item.className = 'tx-panel tx-row'
      item.dataset.variant = notice.variant ?? 'info'
      if (notice.variant === 'error') item.setAttribute('role', 'alert')
      item.textContent = notice.message
      if (notice.description) {
        const body = document.createElement('p')
        body.textContent = notice.description
        item.append(body)
      }
      let timer: ReturnType<typeof setTimeout> | undefined
      function remove() {
        clearTimeout(timer)
        item.remove()
        notices.delete(id)
      }
      function button(text: string, run: () => void) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'tx-btn ghost'
        btn.textContent = text
        btn.onclick = run
        item.append(btn)
      }
      if (notice.action)
        button(notice.action.label, () => {
          notice.action?.run()
          remove()
        })
      button('Dispensar', remove)
      notices.set(id, remove)
      el.append(item)
      if (notice.duration && notice.duration > 0) {
        const cancel = () => clearTimeout(timer)
        const schedule = () => {
          cancel()
          if (!item.matches(':hover,:focus-within'))
            timer = setTimeout(remove, Math.max(5000, notice.duration!))
        }
        item.onpointerenter = cancel
        item.onpointerleave = schedule
        item.addEventListener('focusin', cancel)
        item.addEventListener('focusout', schedule)
        schedule()
      }
      while (notices.size > Math.max(limit, 1)) notices.values().next().value?.()
    }
    const dismiss = (e: Event) => notices.get((e as CustomEvent).detail)?.()
    document.addEventListener('tessurix:toast', push)
    document.addEventListener('tessurix:dismiss', dismiss)
    return () => {
      document.removeEventListener('tessurix:toast', push)
      document.removeEventListener('tessurix:dismiss', dismiss)
      for (const remove of notices.values()) remove()
    }
  }
  return (
    <div class="tx-stack" role="log" aria-label="Notificações" ref={setup}>
      {children}
    </div>
  )
}
export const Sonner = uiComponent('sonner', renderSonner)
