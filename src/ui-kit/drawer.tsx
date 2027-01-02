import { bindDialog } from './dialog.js'
import { uiComponent } from '../runtime.js'
import { h, type Child } from '../runtime.js'

const renderDrawer = ({
  trigger,
  snapPoints = [35, 65, 95],
  initialSnap = 1,
  title,
  children,
  onConfirm,
  side = 'bottom',
  description,
  onOpenChange,
  open,
  disabled = false,
}: {
  snapPoints?: number[]
  initialSnap?: number
  open?: import('../runtime.js').Binding
  trigger: string
  title: string
  children: Child
  onConfirm?: () => void
  side?: 'left' | 'right' | 'top' | 'bottom'
  description?: string
  onOpenChange?: (open: boolean) => void
  disabled?: boolean
}): HTMLElement => (
  <div class="tx-overlay">
    <button
      class="tx-btn outline"
      type="button"
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={(e) => {
        if (!open) ((e.currentTarget as HTMLElement).nextElementSibling as HTMLDialogElement).showModal()
        onOpenChange?.(true)
      }}
    >
      {trigger}
    </button>
    <dialog
      data-side={side}
      ref={(el) => bindDialog(el, open, onOpenChange)}
      onClose={() => {
        if (!open) onOpenChange?.(false)
      }}
      aria-description={description}
      aria-label={title}
      class="tx-dialog tx-drawer"
    >
      {/* biome-ignore lint/a11y/useFocusableInteractive: tabindex={0} is lowercase in Tessurix JSX */}
      <span
        tabindex={0}
        role="slider"
        class="tx-grip"
        aria-label="Tamanho da gaveta"
        aria-orientation={side === 'top' || side === 'bottom' ? 'vertical' : 'horizontal'}
        aria-valuemin={snapPoints[0]}
        aria-valuemax={snapPoints.at(-1)}
        aria-valuenow={snapPoints[initialSnap] ?? snapPoints[0]}
        ref={(el) => {
          if (
            !snapPoints.length ||
            snapPoints.some((p, i) => !(p > 0 && p <= 100) || (i && p <= snapPoints[i - 1]!))
          )
            throw Error('Invalid drawer stops')
          const panel = el.closest('dialog')!,
            vertical = side === 'top' || side === 'bottom'
          let index = Math.max(0, Math.min(initialSnap, snapPoints.length - 1))
          function set(i: number) {
            index = Math.max(0, Math.min(i, snapPoints.length - 1))
            const v = snapPoints[index]!
            panel.style[vertical ? 'height' : 'width'] = v + (vertical ? 'dvh' : 'vw')
            el.setAttribute('aria-valuenow', String(v))
            el.setAttribute('aria-valuetext', v + '%')
          }
          set(index)
          const key = (e: KeyboardEvent) => {
            const keys: Record<string, number> = {
              ArrowUp: index + 1,
              ArrowRight: index + 1,
              ArrowLeft: index - 1,
              ArrowDown: index - 1,
              Home: 0,
              End: snapPoints.length - 1,
            }
            if (Object.hasOwn(keys, e.key)) {
              e.preventDefault()
              set(keys[e.key]!)
            }
          }
          const drag = (e: PointerEvent) => {
            if (!el.hasPointerCapture(e.pointerId)) return
            const n = 100 * (vertical ? e.clientY / innerHeight : e.clientX / innerWidth)
            const pos = side === 'bottom' || side === 'right' ? 100 - n : n
            if (e.type === 'pointerup' && pos < snapPoints[0]! / 2) {
              if (open) onOpenChange?.(false)
              else panel.close()
              return
            }
            set(
              snapPoints.reduce(
                (best, v, i) => (Math.abs(pos - v) < Math.abs(pos - snapPoints[best]!) ? i : best),
                0,
              ),
            )
          }
          el.addEventListener('keydown', key)
          el.addEventListener('pointermove', drag)
          el.addEventListener('pointerup', drag)
          return () => {
            el.removeEventListener('keydown', key)
            el.removeEventListener('pointermove', drag)
            el.removeEventListener('pointerup', drag)
          }
        }}
        onPointerDown={(e) => (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}
      >
        ⠿
      </span>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {children}
      <div class="tx-row">
        <button
          class="tx-btn outline"
          type="button"
          onClick={(e) =>
            open ? onOpenChange?.(false) : (e.currentTarget as HTMLElement).closest('dialog')?.close()
          }
        >
          Fechar
        </button>
        {onConfirm && (
          <button
            class="tx-btn"
            type="button"
            onClick={(e) => {
              if (open) onOpenChange?.(false)
              else (e.currentTarget as HTMLElement).closest('dialog')?.close()
              onConfirm()
            }}
          >
            Confirmar
          </button>
        )}
      </div>
    </dialog>
  </div>
)

export const Drawer = uiComponent('drawer', renderDrawer)
