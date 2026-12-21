import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderAttachment({
  label,
  maxBytes,
  onFiles,
  media,
  metadata,
  progress,
  actions,
  error: uploadError,
  ...props
}: Attrs & {
  label: string
  maxBytes?: number
  onFiles?: (files: File[]) => void
  media?: Child
  metadata?: string
  progress?: number
  actions?: Child
  error?: string
}) {
  return (
    <div class="tx-stack">
      {media}
      {metadata && <span>{metadata}</span>}
      <label class="tx-field">
        {label}
        <input
          {...props}
          type="file"
          class="tx-input"
          onChange={(e) => {
            const input = e.currentTarget as HTMLInputElement
            const files = Array.from(input.files ?? [])
            const error =
              maxBytes && files.some((file) => file.size > maxBytes)
                ? 'Arquivo acima do limite permitido'
                : ''
            input.setCustomValidity(error)
            input.setAttribute('aria-invalid', String(!!error))
            input.closest('[data-slot=attachment]')!.querySelector('[data-files]')!.textContent =
              error || files.map((f) => f.name + ' (' + Math.ceil(f.size / 1024) + ' KiB)').join(', ')
            if (!error) onFiles?.(files)
            props.onChange?.(e)
          }}
        />
      </label>
      <output data-files="" />
      {progress != null && <progress value={progress} max={100} aria-label={'Envio de ' + label} />}
      {uploadError && <span role="alert">{uploadError}</span>}
      <button
        type="button"
        class="tx-btn outline"
        onClick={(e) => {
          const input = (e.currentTarget as HTMLElement).parentElement!.querySelector<HTMLInputElement>(
            'input[type=file]',
          )!
          input.value = ''
          input.dispatchEvent(new Event('change', { bubbles: true }))
        }}
        disabled={props.disabled}
      >
        Remover arquivos
      </button>
      {actions}
    </div>
  )
}
export const Attachment = uiComponent('attachment', renderAttachment)
