import { bindDialog } from './dialog.js'
import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderAlertDialog = ({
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
      role="alertdialog"
      aria-label={title}
      class="tx-dialog tx-alertdialog"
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
          Cancelar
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

export const AlertDialog = uiComponent('alert-dialog', renderAlertDialog)
