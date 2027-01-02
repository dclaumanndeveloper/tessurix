import { uiComponent } from '../runtime.js'
import { h, type Child } from '../runtime.js'
const renderAccordion = ({
  items,
  name,
  multiple = !name,
  defaultOpen = [],
  onChange,
}: {
  items: { title: string; content: Child; disabled?: boolean }[]
  name?: string
  multiple?: boolean
  defaultOpen?: number[]
  onChange?: (open: number[]) => void
}) => {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: delegates keyboard navigation across native details/summary children
    <div
      class="tx-stack"
      ref={(el) => {
        const entries = Array.from(el.children) as HTMLDetailsElement[]
        const change = (event: Event) => {
          const current = event.target as HTMLDetailsElement
          if (!entries.includes(current)) return
          if (!multiple && current.open)
            entries.forEach((d) => {
              if (d !== current) d.open = false
            })
          onChange?.(entries.flatMap((d, i) => (d.open ? [i] : [])))
        }
        el.addEventListener('toggle', change, true)
        return () => el.removeEventListener('toggle', change, true)
      }}
      onKeyDown={(event) => {
        if ((event.target as HTMLElement).localName !== 'summary') return
        const keys = ['ArrowUp', 'ArrowDown', 'Home', 'End']
        if (!keys.includes(event.key)) return
        const nodes = Array.from(
          (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
            ':scope > details > summary:not([aria-disabled=true])',
          ),
        )
        const pos = nodes.indexOf(event.target as HTMLElement)
        event.preventDefault()
        nodes[
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? nodes.length - 1
              : (pos + (event.key === 'ArrowUp' ? -1 : 1) + nodes.length) % nodes.length
        ]?.focus()
      }}
    >
      {items.map((it, i) => (
        <details
          name={multiple ? undefined : name}
          class="tx-disclosure"
          open={multiple ? defaultOpen.includes(i) : defaultOpen[0] === i}
        >
          {/* biome-ignore lint/a11y/noStaticElementInteractions: prevents toggling disabled summary */}
          <summary
            tabindex={it.disabled ? -1 : 0}
            aria-disabled={it.disabled}
            onClick={(e) => {
              if (it.disabled) e.preventDefault()
            }}
          >
            {it.title}
          </summary>
          <div>{it.content}</div>
        </details>
      ))}
    </div>
  )
}

export const Accordion = uiComponent('accordion', renderAccordion)
