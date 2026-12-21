import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderTypography({
  as = 'p',
  children,
  tone = 'default',
}: {
  as?:
    | 'h1'
    | 'h2'
    | 'h3'
    | 'h4'
    | 'h5'
    | 'h6'
    | 'p'
    | 'small'
    | 'strong'
    | 'blockquote'
    | 'code'
    | 'pre'
    | 'ul'
    | 'ol'
  children: Child
  tone?: 'default' | 'muted' | 'lead' | 'accent'
}) {
  return h(as, { class: 'tx-type', 'data-tone': tone }, children)
}
export const Typography = uiComponent('typography', renderTypography)
