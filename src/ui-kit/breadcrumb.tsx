import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderBreadcrumb = ({
  items,
  label = 'Caminho',
}: {
  items: { label: string; href: string }[]
  label?: string
}): HTMLElement => (
  <nav aria-label={label}>
    <ol class="tx-row tx-list">
      {items.map((it, i) => (
        <li>
          {i > 0 && <span aria-hidden="true"> / </span>}
          {i === items.length - 1 ? (
            <span aria-current="page">{it.label}</span>
          ) : (
            <a href={it.href}>{it.label}</a>
          )}
        </li>
      ))}
    </ol>
  </nav>
)

export const Breadcrumb = uiComponent('breadcrumb', renderBreadcrumb)
