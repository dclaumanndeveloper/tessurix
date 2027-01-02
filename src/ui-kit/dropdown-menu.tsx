import { h, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
export type MenuItem = {
  label: string
  run?: () => void
  disabled?: boolean
  shortcut?: string
  checked?: boolean
  group?: string
  items?: MenuItem[]
  kind?: 'separator' | 'label'
  onCheckedChange?: (value: boolean) => void
  keepOpen?: boolean
}
export type MenuProps = { id: string; label: string; items: MenuItem[] }
function nodes(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLButtonElement>(':scope > button:enabled'))
}
function collapse(root: HTMLElement) {
  for (const child of root.querySelectorAll<HTMLElement>('[role=menu]')) child.hidden = true
  for (const btn of root.querySelectorAll('[aria-expanded]')) btn.setAttribute('aria-expanded', 'false')
}
export function menuTree(items: MenuItem[], bar = false, prefix = 'tx-menu'): Child {
  return items.map((it, i) => {
    if (it.kind === 'separator') return <hr class="border-t" />
    if (it.kind === 'label') return <strong role="presentation">{it.label}</strong>
    const sub = it.items
    const subId = sub ? `${prefix}-${i}` : undefined
    function open(btn: HTMLElement, last = false) {
      collapse(btn.parentElement!)
      if (!sub) return
      const panel = btn.nextElementSibling as HTMLElement
      panel.hidden = false
      btn.setAttribute('aria-expanded', 'true')
      nodes(panel)
        .at(last ? -1 : 0)
        ?.focus()
    }
    return [
      // biome-ignore lint/a11y/useAriaPropsSupportedByRole: dynamic role is menuitemcheckbox/menuitemradio when checked/group is set
      <button
        type="button"
        class="tx-btn ghost"
        disabled={it.disabled}
        tabindex={bar && items.findIndex((x) => !x.kind && !x.disabled) === i ? 0 : -1}
        role={it.group ? 'menuitemradio' : it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
        data-radio={it.group}
        aria-checked={it.group ? !!it.checked : it.checked}
        aria-haspopup={sub ? 'menu' : undefined}
        aria-expanded={sub ? false : undefined}
        aria-controls={subId}
        onFocus={(e) => {
          const b = e.currentTarget as HTMLElement
          if (bar) for (const x of nodes(b.parentElement!)) x.tabIndex = x === b ? 0 : -1
        }}
        onClick={(e) => {
          const b = e.currentTarget as HTMLElement
          if (sub) {
            if (b.getAttribute('aria-expanded') === 'true') collapse(b.parentElement!)
            else open(b)
            return
          }
          if (it.group || it.checked !== undefined) {
            const checked = !!it.group || b.getAttribute('aria-checked') !== 'true'
            if (it.group)
              for (const peer of b.parentElement!.querySelectorAll<HTMLElement>(':scope > [data-radio]'))
                if (peer.dataset.radio === it.group) peer.setAttribute('aria-checked', 'false')
            b.setAttribute('aria-checked', String(checked))
            it.onCheckedChange?.(checked)
          }
          if (!it.keepOpen) closeTree(b)
          it.run?.()
        }}
        onKeyDown={(e) => {
          const b = e.currentTarget as HTMLButtonElement,
            root = b.parentElement!,
            rtl = getComputedStyle(b).direction === 'rtl'
          const next = rtl ? 'ArrowLeft' : 'ArrowRight',
            prev = rtl ? 'ArrowRight' : 'ArrowLeft'
          const list = nodes(root),
            index = list.indexOf(b)
          if (sub && (bar ? ['ArrowDown', 'ArrowUp'].includes(e.key) : e.key === next))
            open(b, e.key === 'ArrowUp')
          else if (e.key === 'Escape' || (!bar && e.key === prev)) {
            if (root.hasAttribute('popover') || bar) closeTree(b)
            else {
              const owner = root.previousElementSibling as HTMLElement
              collapse(owner.parentElement!)
              owner.focus()
            }
          } else if (e.key === 'Tab') {
            closeTree(b)
            return
          } else {
            const delta =
              e.key === (bar ? next : 'ArrowDown') ? 1 : e.key === (bar ? prev : 'ArrowUp') ? -1 : 0
            const target =
              e.key === 'Home'
                ? list[0]
                : e.key === 'End'
                  ? list.at(-1)
                  : delta
                    ? list[(index + delta + list.length) % list.length]
                    : e.key.length === 1 && e.key !== ' '
                      ? [...list.slice(index + 1), ...list.slice(0, index)].find((x) =>
                          x.textContent?.toLowerCase().startsWith(e.key.toLowerCase()),
                        )
                      : undefined
            if (!target) return
            collapse(root)
            target.focus()
          }
          e.preventDefault()
          e.stopPropagation()
        }}
      >
        {it.label}
        {it.shortcut && <kbd>{it.shortcut}</kbd>}
        {sub && <span aria-hidden="true">›</span>}
      </button>,
      sub && (
        <div hidden role="menu" id={subId} class="tx-panel tx-stack" aria-label={it.label}>
          {menuTree(sub, false, subId)}
        </div>
      ),
    ]
  })
}
function closeTree(btn: HTMLElement) {
  const root = btn.closest<HTMLElement>('[popover],[role=menubar]')!
  collapse(root)
  if (root.hasAttribute('popover')) {
    root.hidePopover()
    ;(root.previousElementSibling as HTMLElement).focus()
  } else root.querySelector<HTMLElement>(':scope > [tabindex="0"]')?.focus()
}
export function menuView({ id, label, items }: MenuProps, context = false) {
  let skipClick = false
  function show(trigger: HTMLElement, last = false) {
    const panel = trigger.nextElementSibling as HTMLElement
    panel.showPopover()
    nodes(panel)
      .at(last ? -1 : 0)
      ?.focus()
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: handles contextmenu trigger delegation
    <div
      class="tx-anchor"
      onContextMenu={(e) => {
        if (context) {
          e.preventDefault()
          show((e.currentTarget as HTMLElement).firstElementChild as HTMLElement)
        }
      }}
    >
      <button
        type="button"
        class="tx-btn outline"
        aria-haspopup="menu"
        aria-expanded="false"
        aria-controls={id}
        onPointerDown={(e) => {
          const panel = (e.currentTarget as HTMLElement).nextElementSibling as HTMLElement
          skipClick = panel.matches(':popover-open')
        }}
        onClick={(e) => {
          const btn = e.currentTarget as HTMLElement
          const panel = btn.nextElementSibling as HTMLElement
          if (skipClick) {
            skipClick = false
            return
          }
          if (panel.matches(':popover-open')) {
            collapse(panel)
            panel.hidePopover()
            return
          }
          show(btn)
        }}
        onKeyDown={(e) => {
          skipClick = false
          if (
            ['ArrowDown', 'ArrowUp'].includes(e.key) ||
            (context && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')))
          ) {
            e.preventDefault()
            show(e.currentTarget as HTMLElement, e.key === 'ArrowUp')
          }
        }}
      >
        {label}
      </button>
      <div
        popover="auto"
        role="menu"
        id={id}
        aria-label={label}
        class="tx-panel tx-float"
        ref={(el) => {
          const sync = () => {
            const active = el.matches(':popover-open')
            el.previousElementSibling?.setAttribute('aria-expanded', String(active))
            if (!active) collapse(el)
          }
          el.addEventListener('toggle', sync)
          return () => el.removeEventListener('toggle', sync)
        }}
      >
        {menuTree(items, false, id)}
      </div>
    </div>
  )
}
export const DropdownMenu = uiComponent('dropdown-menu', (props: MenuProps) => menuView(props))
