import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderTabs = ({
  id,
  label,
  items,
  orientation = 'horizontal',
  activation = 'automatic',
  initial = 0,
  onValueChange,
}: {
  id: string
  label: string
  items: { label: string; content: Child; disabled?: boolean }[]
  orientation?: 'vertical' | 'horizontal'
  activation?: 'automatic' | 'manual'
  initial?: number
  onValueChange?: (index: number) => void
}): HTMLElement => {
  const start =
    items[initial] && !items[initial]?.disabled ? initial : items.findIndex((i) => !i.disabled)
  function select(tab: HTMLElement) {
    const list = tab.parentElement!
    for (const node of Array.from(
      list.querySelectorAll<HTMLButtonElement>('button:enabled'),
    ) as HTMLElement[]) {
      const active = node === tab
      node.tabIndex = active ? 0 : -1
      node.setAttribute('aria-selected', String(active))
      document.getElementById(node.getAttribute('aria-controls')!)!.hidden = !active
    }
    tab.focus()
    onValueChange?.(Array.from(list.children).indexOf(tab))
  }
  return (
    <div class="tx-stack">
      <div
        class={orientation === 'vertical' ? 'tx-stack' : 'tx-row'}
        aria-orientation={orientation}
        role="tablist"
        aria-label={label}
        onKeyDown={(e) => {
          const list = e.currentTarget as HTMLElement
          const tabs = Array.from(
            list.querySelectorAll<HTMLButtonElement>('button:enabled'),
          ) as HTMLElement[]
          const i = tabs.indexOf(e.target as HTMLElement)
          const dir = getComputedStyle(list).direction === 'rtl' ? -1 : 1
          const d =
            orientation === 'vertical'
              ? e.key === 'ArrowDown'
                ? 1
                : e.key === 'ArrowUp'
                  ? -1
                  : 0
              : e.key === 'ArrowRight'
                ? dir
                : e.key === 'ArrowLeft'
                  ? -dir
                  : 0
          if (d || e.key === 'Home' || e.key === 'End') {
            e.preventDefault()
            const target =
              tabs[
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? tabs.length - 1
                    : (i + d + tabs.length) % tabs.length
              ]!
            if (activation === 'automatic') select(target)
            else target.focus()
          }
        }}
      >
        {items.map((it, i) => (
          <button
            class="tx-btn ghost"
            type="button"
            id={id + '-t' + i}
            role="tab"
            disabled={it.disabled}
            tabindex={i === start ? 0 : -1}
            aria-selected={i === start}
            aria-controls={id + '-p' + i}
            onClick={(e) => select(e.currentTarget as HTMLElement)}
          >
            {it.label}
          </button>
        ))}
      </div>
      {items.map((it, i) => (
        <div
          role="tabpanel"
          tabindex={0}
          id={id + '-p' + i}
          aria-labelledby={id + '-t' + i}
          hidden={i !== start}
        >
          {it.content}
        </div>
      ))}
    </div>
  )
}

export const Tabs = uiComponent('tabs', renderTabs)
