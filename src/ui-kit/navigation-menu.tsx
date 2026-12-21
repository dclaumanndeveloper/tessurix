import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderNavigationMenu({
  label,
  items,
  orientation = 'horizontal',
}: {
  label: string
  items: {
    label: string
    href: string
    current?: boolean
    children?: { label: string; href: string }[]
  }[]
  orientation?: 'horizontal' | 'vertical'
}) {
  return (
    <nav
      class={orientation === 'horizontal' ? 'tx-row' : 'tx-stack'}
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          const node = (e.target as HTMLElement).closest('details')
          if (node) {
            node.open = false
            node.querySelector('summary')?.focus()
          }
        }
      }}
    >
      {items.map((item) =>
        item.children?.length ? (
          <details class="tx-disclosure">
            <summary>{item.label}</summary>
            <div class="tx-stack">
              <a href={item.href}>{item.label}</a>
              {item.children.map((child) => (
                <a href={child.href}>{child.label}</a>
              ))}
            </div>
          </details>
        ) : (
          <a href={item.href} aria-current={item.current ? 'page' : undefined}>
            {item.label}
          </a>
        ),
      )}
    </nav>
  )
}
export const NavigationMenu = uiComponent('navigation-menu', renderNavigationMenu)
