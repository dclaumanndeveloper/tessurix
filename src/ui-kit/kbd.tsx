import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderKbd({ children, keys }: { children?: Child; keys?: string[] }) {
  return keys ? (
    <span class="tx-row">
      {keys.map((key, i) => [i > 0 && <span>+</span>, <kbd class="tx-kbd">{key}</kbd>])}
    </span>
  ) : (
    <kbd class="tx-kbd">{children}</kbd>
  )
}
export const Kbd = uiComponent('kbd', renderKbd)
