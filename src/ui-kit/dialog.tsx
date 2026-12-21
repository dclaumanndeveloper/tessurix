import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderDialog = ({
  trigger,
  title,
  children,
  onConfirm,
  side = 'right',
  description,
  onOpenChange,
  open,
  disabled = false,
}: {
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
      class="tx-dialog"
    >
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

export const Dialog = uiComponent('dialog', renderDialog)

export function bindDialog(
  node: HTMLElement,
  open: import('../runtime.js').Binding | undefined,
  request?: (v: boolean) => void,
) {
  if (!open) return
  const panel = node as HTMLDialogElement
  let disposed = false
  const cancel = (e: Event) => {
    e.preventDefault()
    request?.(false)
  }
  panel.addEventListener('cancel', cancel)
  const release = open.subscribe((value) =>
    queueMicrotask(() => {
      if (disposed || !panel.isConnected) return
      if (value === true && !panel.open) panel.showModal()
      if (value !== true && panel.open) panel.close()
    }),
  )
  return () => {
    disposed = true
    release()
    panel.removeEventListener('cancel', cancel)
  }
}
