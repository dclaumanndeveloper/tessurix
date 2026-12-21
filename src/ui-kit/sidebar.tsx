import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderSidebar({
  label,
  children,
  defaultOpen = true,
  side = 'left',
  collapsible = 'offcanvas',
  icons,
  persistenceKey,
  onOpenChange,
  shortcut = true,
}: {
  label: string
  children: Child
  defaultOpen?: boolean
  side?: 'left' | 'right'
  collapsible?: 'none' | 'icon' | 'offcanvas'
  icons?: Child
  persistenceKey?: string
  onOpenChange?: (open: boolean) => void
  shortcut?: boolean
}) {
  function setup(root: HTMLElement) {
    const button = root.querySelector('button')!,
      panel = button.nextElementSibling as HTMLElement,
      rail = panel.nextElementSibling as HTMLElement,
      dialog = rail.nextElementSibling as HTMLDialogElement
    const media = matchMedia('(max-width: 48rem)')
    let desktop = defaultOpen
    if (persistenceKey)
      try {
        desktop = JSON.parse(localStorage.getItem(persistenceKey) ?? String(defaultOpen)) === true
      } catch {}
    function draw() {
      const mobile = media.matches && collapsible !== 'none'
      if (mobile) {
        if (panel.parentElement !== dialog) dialog.append(panel)
      } else {
        if (dialog.open) dialog.close()
        if (panel.parentElement !== root) rail.before(panel)
      }
      const open = collapsible === 'none' || (mobile ? dialog.open : desktop)
      panel.hidden = !mobile && !open
      rail.hidden = mobile || open || collapsible !== 'icon'
      button.setAttribute('aria-expanded', String(open))
      if (mobile) button.setAttribute('aria-haspopup', 'dialog')
      else button.removeAttribute('aria-haspopup')
    }
    function toggle() {
      if (collapsible === 'none') return
      if (media.matches) {
        if (dialog.open) {
          dialog.close()
          return
        }
        button.focus()
        dialog.showModal()
      } else {
        desktop = !desktop
        if (persistenceKey)
          try {
            localStorage.setItem(persistenceKey, String(desktop))
          } catch {}
      }
      draw()
      onOpenChange?.(media.matches || desktop)
    }
    function key(e: KeyboardEvent) {
      const target = e.target instanceof Element ? e.target : null
      if (
        !shortcut ||
        e.defaultPrevented ||
        e.altKey ||
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== 'b' ||
        target?.closest('input,textarea,select,[contenteditable]') ||
        !button.getClientRects().length
      )
        return
      const owner=target?.closest('[data-slot="sidebar"]')
      if(owner&&owner!==root)return
      e.preventDefault()
      toggle()
    }
    function close() {
      draw()
      if (media.matches) onOpenChange?.(false)
    }
    draw()
    button.addEventListener('click', toggle)
    document.addEventListener('keydown', key)
    media.addEventListener('change', draw)
    dialog.addEventListener('close', close)
    return () => {
      button.removeEventListener('click', toggle)
      document.removeEventListener('keydown', key)
      media.removeEventListener('change', draw)
      dialog.removeEventListener('close', close)
    }
  }
  return (
    <aside aria-label={label} data-side={side} class="tx-panel tx-stack" ref={setup}>
      <button
        type="button"
        hidden={collapsible === 'none'}
        aria-expanded={defaultOpen}
        class="tx-btn ghost"
      >
        {label}
      </button>
      <div class="tx-stack" hidden={!defaultOpen}>
        {children}
      </div>
      <div hidden>{icons}</div>
      <dialog class="tx-dialog tx-drawer" data-side={side} aria-label={label}>
        <button
          type="button"
          class="tx-btn"
          onClick={(e) => (e.currentTarget as HTMLElement).closest('dialog')!.close()}
        >
          Fechar
        </button>
      </dialog>
    </aside>
  )
}
export const Sidebar = uiComponent('sidebar', renderSidebar)
