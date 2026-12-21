import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
import { menuTree, type MenuItem } from './dropdown-menu.js'
export const Menubar = uiComponent(
  'menubar',
  ({ label, items }: { label: string; items: MenuItem[] }) => (
    <div
      class="tx-row"
      role="menubar"
      aria-label={label}
      ref={(el) => {
        const outside = (e: Event) => {
          if (el.contains(e.target as Node)) return
          el.querySelectorAll<HTMLElement>('[role=menu]').forEach((x) => (x.hidden = true))
          el.querySelectorAll('[aria-expanded]').forEach((x) => x.setAttribute('aria-expanded', 'false'))
        }
        document.addEventListener('focusin', outside)
        document.addEventListener('pointerdown', outside)
        return () => {
          document.removeEventListener('focusin', outside)
          document.removeEventListener('pointerdown', outside)
        }
      }}
    >
      {menuTree(items, true)}
    </div>
  ),
)
