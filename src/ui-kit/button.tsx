import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'
type Props = Omit<Attrs, 'loading'> & {
  variant?: 'default' | 'primary' | 'secondary' | 'destructive' | 'outline' | 'ghost' | 'danger' | 'link'
  size?: 'default' | 'xs' | 'sm' | 'lg' | 'icon' | 'icon-xs' | 'icon-sm' | 'icon-lg'
  asChild?: (attrs: Attrs) => HTMLElement
  loading?: boolean
}
const renderButton = ({
  variant = 'primary',
  size = 'default',
  loading = false,
  asChild,
  class: cls = '',
  type = 'button',
  ...props
}: Props) => {
  if (asChild) {
    if (loading || props.disabled) throw Error('Use a native button for disabled or loading state')
    return asChild({ ...props, class: 'tx-btn ' + variant + ' ' + cls, 'data-size': size })
  }
  return (
    <button
      {...props}
      type={type}
      class={'tx-btn ' + variant + ' ' + cls}
      data-size={size}
      aria-busy={loading}
      disabled={loading || props.disabled}
    >
      {loading && <span class="tx-spinner" aria-hidden="true" />}
      {props.children}
    </button>
  )
}

export const Button = uiComponent('button', renderButton)
