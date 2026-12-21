import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderCodeBlock({
  code,
  language = 'Texto',
  filename,
  lines = false,
  highlight = [],
  wrap = false,
}: {
  code: string
  language?: string
  filename?: string
  lines?: boolean
  highlight?: number[]
  wrap?: boolean
}) {
  return (
    <div class="tx-stack">
      <div class="tx-row">
        <span>{filename ?? language}</span>
        <button
          class="tx-btn outline"
          type="button"
          onClick={async (e) => {
            const btn = e.currentTarget as HTMLElement
            try {
              await navigator.clipboard.writeText(code)
              btn.textContent = 'Copiado'
            } catch {
              btn.textContent = 'Cópia indisponível'
            }
          }}
          aria-live="polite"
        >
          Copiar
        </button>
      </div>
      <pre tabindex={0} data-wrap={wrap}>
        <code data-language={language}>
          {code.split('\n').map((line, i) => (
            <span class="tx-code-line" data-highlighted={highlight.includes(i + 1)}>
              {lines && (
                <span aria-hidden="true" class="text-subtle">
                  {i + 1}{' '}
                </span>
              )}
              {line || ' '}
            </span>
          ))}
        </code>
      </pre>
    </div>
  )
}
export const CodeBlock = uiComponent('code-block', renderCodeBlock)
