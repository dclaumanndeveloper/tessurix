import { h, type Attrs, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
function renderQuestionnaire({
  title,
  questions,
  onComplete,
  onAnswers,
}: {
  title: string
  questions: {
    label: string
    options?: string[]
    description?: string
    multiple?: boolean
    freeform?: boolean
    skippable?: boolean
  }[]
  onComplete: (answers: string[]) => void
  onAnswers?: (answers: string[][]) => void
}) {
  if (!questions.length) throw Error('Questionnaire needs questions')
  let index = 0
  const answers: string[][] = questions.map(() => [])
  function step(form: HTMLFormElement, delta: number, skip = false) {
    const sets = Array.from(form.querySelectorAll('fieldset'))
    const current = sets[index]!
    const error = form.querySelector<HTMLElement>('[role=alert]')!
    error.textContent = ''
    if (delta > 0) {
      const values = skip
        ? []
        : new FormData(form)
            .getAll('q' + index)
            .map((s) => String(s).trim())
            .filter(Boolean)
      if (!values.length && !skip) {
        error.textContent = 'Responda para continuar.'
        current.querySelector('input')?.focus()
        return
      }
      answers[index] = values
      if (index === questions.length - 1) {
        onAnswers?.(answers.map((a) => a.slice()))
        onComplete(answers.map((a) => a.join(', ')))
        return
      }
    }
    index += delta
    sets.forEach((set, i) => {
      set.disabled = i !== index
      set.hidden = i !== index
    })
    form.querySelector('output')!.textContent = 'Pergunta ' + (index + 1) + ' de ' + questions.length
    form.querySelector<HTMLButtonElement>('[data-back]')!.disabled = index === 0
    form.querySelector<HTMLButtonElement>('[data-skip]')!.hidden = !questions[index]?.skippable
    form.querySelector('[type=submit]')!.textContent =
      index === questions.length - 1 ? 'Enviar' : 'Continuar'
    sets[index]!.querySelector('input')?.focus()
  }
  return (
    <form
      aria-label={title}
      onSubmit={(e) => {
        e.preventDefault()
        step(e.currentTarget as HTMLFormElement, 1)
      }}
    >
      <output>Pergunta 1 de {questions.length}</output>
      {questions.map((q, i) => (
        <fieldset hidden={i !== 0} disabled={i !== 0}>
          <legend>{q.label}</legend>
          {q.description && <p>{q.description}</p>}
          {q.options?.map((o) => (
            <label class="tx-row">
              <input type={q.multiple ? 'checkbox' : 'radio'} name={'q' + i} value={o} />
              {o}
            </label>
          ))}
          {(q.freeform || !q.options?.length) && (
            <label>
              Resposta livre
              <input class="tx-input" name={'q' + i} type="text" />
            </label>
          )}
        </fieldset>
      ))}
      <span role="alert" />
      <div class="tx-row">
        {questions.length > 1 && (
          <button
            class="tx-btn outline"
            type="button"
            data-back=""
            disabled
            onClick={(e) => step((e.currentTarget as HTMLButtonElement).form!, -1)}
          >
            Voltar
          </button>
        )}
        <button
          type="button"
          data-skip=""
          class="tx-btn ghost"
          hidden={!questions[0]?.skippable}
          onClick={(e) => step((e.currentTarget as HTMLButtonElement).form!, 1, true)}
        >
          Pular
        </button>
        <button type="submit" class="tx-btn">
          {questions.length === 1 ? 'Enviar' : 'Continuar'}
        </button>
      </div>
    </form>
  )
}
export const Questionnaire = uiComponent('questionnaire', renderQuestionnaire)
