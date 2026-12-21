import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'
const renderAvatar = ({
  name,
  src,
  fallback,
  size = 'default',
  badge,
}: {
  name: string
  src?: string
  fallback?: string
  size?: 'sm' | 'default' | 'lg'
  badge?: Child
}) => {
  if (src && (!/^\/(?!\/)/.test(src) || /[\\\s]/.test(src)))
    throw Error('Avatar expects a local image path')
  return (
    <span
      role="img"
      aria-label={name}
      data-size={size}
      class="tx-avatar"
      ref={(el) => {
        if (!src) return
        const img = new Image()
        img.alt = ''
        img.onload = () => {
          el.firstElementChild?.setAttribute('hidden', '')
          el.prepend(img)
        }
        img.src = src
        return () => {
          img.onload = null
        }
      }}
    >
      <span>
        {fallback ??
          name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join('')
            .toUpperCase()}
      </span>
      {badge && <span class="tx-avatar-badge">{badge}</span>}
    </span>
  )
}

export const Avatar = uiComponent('avatar', renderAvatar)
