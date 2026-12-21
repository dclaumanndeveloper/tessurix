import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderTrace({
  title,
  steps,
  open = false,
  busy = false,
}: {
  title: string
  steps: { name: string; detail: Child; status?: 'pending' | 'complete' | 'error'; source?: string }[]
  open?: boolean
  busy?: boolean
}) {
  return (
    <details class="tx-disclosure" open={open}>
      <summary>
        {busy && <span class="tx-spinner" aria-hidden="true" />}
        {title}
      </summary>
      <ol>
        {steps.map((step) => (
          <li>
            <details class="tx-disclosure">
              <summary>
                {step.name}
                {step.status && (
                  <span>
                    {' '}
                    · {{ pending: 'Em andamento', complete: 'Concluído', error: 'Erro' }[step.status]}
                  </span>
                )}
              </summary>
              {step.detail}
              {step.source && <a href={step.source}>Fonte</a>}
            </details>
          </li>
        ))}
      </ol>
    </details>
  )
}
export const Trace = uiComponent('trace', renderTrace)
