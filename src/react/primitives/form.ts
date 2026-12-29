import { type ChangeEvent, createElement, type FocusEvent, type FormEvent, Fragment, type FunctionComponent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { el, type Of, on, part, type Part, parts, type Props, useId, useLast, useRefs } from './base.js'
import { onReset } from './field.js'
import { Label, type LabelProps } from './label.js'

type Match = (value: string, data: FormData) => boolean | Promise<boolean>
type Validity = Partial<Record<keyof ValidityState, boolean>>
/** What is known of the field with one name. */
interface Known {
  validity?: Validity | undefined
  errors?: Record<string, boolean> | undefined
  matchers?: { id: string; match: Match }[] | undefined
  messages?: string[] | undefined
}
interface State {
  fields: Record<string, Known>
  change: (name: string, next: (now: Known) => Known) => void
}
const [provide, useForm] = /* @__PURE__ */ parts<State>('Form')
const [provideField, useField] = /* @__PURE__ */ parts<{ id: string; name: string; serverInvalid: boolean } | null>('Form')

const INVALID = 'This value is not valid'
const messages: Partial<Record<keyof ValidityState, string>> = {
  badInput: INVALID,
  patternMismatch: 'This value does not match the required pattern',
  rangeOverflow: 'This value is too large',
  rangeUnderflow: 'This value is too small',
  stepMismatch: 'This value does not match the required step',
  tooLong: 'This value is too long',
  tooShort: 'This value is too short',
  typeMismatch: 'This value does not match the required type',
  valueMissing: 'This value is missing',
}
const copy = (validity: ValidityState): Validity => {
  const all: Validity = {}
  for (const key in validity) all[key as keyof ValidityState] = validity[key as keyof ValidityState]
  return all
}
/** An error that the browser finds by itself. */
const native = (validity: Validity) => Object.entries(validity).some(([key, is]) => is && key !== 'valid' && key !== 'customError')
const firstInvalid = (form: HTMLFormElement) => [...form.elements].find((one) => 'validity' in one && (!(one as HTMLInputElement).validity.valid || one.getAttribute('aria-invalid') === 'true')) as HTMLElement | undefined
const marks = (validity: Validity | undefined, serverInvalid = false) => ({ 'data-valid': (validity?.valid && !serverInvalid) || undefined, 'data-invalid': validity?.valid === false || serverInvalid || undefined })
/** Its own name, or the one of the field around. */
function named<T>(part: string, prop: string, value: T | undefined | null | ''): T {
  if (!value) throw Error(`\`${part}\` must be used within \`FormField\` or specify the \`${prop}\` prop`)
  return value
}

export interface FormProps extends Of<'form'> {
  /** The errors of the server belong to what was sent before. */
  onClearServerErrors?(): void
}
export const Form: Part<FormProps> = /* @__PURE__ */ part('Form', ({ onClearServerErrors, ...props }) => {
  const [fields, setFields] = useState<State['fields']>({})
  const [change] = useState(() => (name: string, next: (now: Known) => Known) => setFields((now) => ({ ...now, [name]: next(now[name] ?? {}) })))
  const clear = () => onClearServerErrors?.()
  return provide(
    { fields, change },
    provideField(
      null,
      el('form', {
        ...props,
        // The messages are ours, and not the ones of the browser.
        onInvalid: on(props.onInvalid, (event: FormEvent<HTMLFormElement>) => {
          const first = firstInvalid(event.currentTarget)
          if (first === event.target) first?.focus()
          event.preventDefault()
        }),
        onSubmit: on(props.onSubmit, clear, true),
        onReset: on(props.onReset, clear),
      }),
    ),
  )
})
export interface FormFieldProps extends Of<'div'> {
  name: string
  serverInvalid?: boolean | undefined
}
export const FormField: Part<FormFieldProps> = /* @__PURE__ */ part('FormField', ({ name, serverInvalid = false, ...props }) =>
  provideField({ id: useId(), name, serverInvalid }, el('div', { ...marks(useForm('FormField').fields[name]?.validity, serverInvalid), ...props })),
)
export interface FormLabelProps extends LabelProps {
  name?: string | undefined
}
export const FormLabel: Part<FormLabelProps> = /* @__PURE__ */ part('FormLabel', ({ name: given, ...props }) => {
  const { fields } = useForm('FormLabel')
  const field = useField('FormLabel')
  const name = named('FormLabel', 'name', given ?? field?.name)
  const htmlFor = named('FormLabel', 'htmlFor', props.htmlFor || field?.id)
  return createElement(Label, { ...marks(fields[name]?.validity, field?.serverInvalid), ...props, htmlFor })
})
const none: NonNullable<Known['matchers']> = []
export type FormControlProps = Of<'input'>
export const FormControl: Part<FormControlProps> = /* @__PURE__ */ part('FormControl', ({ name: given, id: ownId, 'aria-describedby': describedBy, ...props }) => {
  const { fields, change } = useForm('FormControl')
  const field = useField('FormControl')
  const name = named('FormControl', 'name', given || field?.name)
  const id = named('FormControl', 'id', ownId || field?.id)
  const { validity, matchers = none, messages: ids } = fields[name] ?? {}
  const serverInvalid = field?.serverInvalid ?? false
  const node = useRef<HTMLInputElement>(null)
  /** Typed, and the change event of the browser has not come: it does not come after a value of the page. */
  const typed = useRef(false)
  const times = useRef(0)
  const checked = useRef<string>(null)
  const check = useLast(async (control: HTMLInputElement) => {
    typed.current = false
    const time = ++times.current
    const { value } = control
    checked.current = value
    const tell = (errors: Record<string, boolean>) => {
      control.setCustomValidity(Object.values(errors).some(Boolean) ? INVALID : '')
      const next = copy(control.validity)
      change(name, (now) => ({ ...now, validity: { ...now.validity, ...next }, errors: { ...now.errors, ...errors } }))
    }
    const next = copy(control.validity)
    if (native(next)) {
      return change(name, (now) => ({ ...now, validity: { ...now.validity, ...next } }))
    }
    const data = control.form ? new FormData(control.form) : new FormData()
    const errors: Record<string, boolean> = {}
    const waiting: (() => Promise<readonly [string, boolean]>)[] = []
    for (const { id, match } of matchers) {
      const wait = async (answer: boolean | Promise<boolean>) => [id, await answer] as const
      // With an error already, its request is not needed.
      if (match.constructor.name === 'AsyncFunction') waiting.push(() => wait(match(value, data)))
      else {
        const answer = match(value, data)
        if (typeof answer === 'object') waiting.push(() => wait(answer))
        else errors[id] = answer
      }
    }
    tell(errors)
    if (!waiting.length || Object.values(errors).some(Boolean)) return
    const answers = await Promise.all(waiting.map((run) => run()))
    if (time === times.current && control.value === value) tell(Object.fromEntries(answers))
  })
  const clear = useLast((type: string) => {
    typed.current = type === 'input'
    if (!node.current) return
    node.current.setCustomValidity('')
    change(name, (now) => ({ ...now, validity: undefined, errors: {} }))
  })
  useEffect(() => {
    const control = node.current
    if (!control) return
    // onChange of React is the input event. This one comes when the person leaves the field.
    const changed = () => check(control)
    control.addEventListener('change', changed)
    const stop =
      control.form &&
      onReset(control.form, () => {
        times.current++
        clear('reset')
      })
    return () => {
      times.current++
      control.removeEventListener('change', changed)
      stop?.()
    }
  }, [check, clear])
  useEffect(() => {
    const form = serverInvalid && node.current?.closest('form')
    if (form && firstInvalid(form) === node.current) node.current?.focus()
  }, [serverInvalid])
  return el('input', {
    ...marks(validity, serverInvalid),
    'aria-invalid': serverInvalid || undefined,
    'aria-describedby': [describedBy, ...(ids ?? [])].filter(Boolean).join(' ') || undefined,
    // Without the message of the browser.
    title: '',
    ...props,
    ref: useRefs(props.ref, node),
    id,
    name,
    onInvalid: on(props.onInvalid, (event: FormEvent<HTMLInputElement>) => void check(event.currentTarget)),
    onChange: on(props.onChange, (event: ChangeEvent<HTMLInputElement>) => {
      if (event.currentTarget.value !== checked.current) times.current++
      clear(event.nativeEvent.type)
    }),
    onBlur: on(props.onBlur, (event: FocusEvent<HTMLInputElement>) => void (typed.current && check(event.currentTarget))),
  })
})

// ---------- Messages ----------
const Text = ({ id: given, name, ...props }: Props) => {
  const { change } = useForm('FormMessage')
  const auto = useId()
  const id: string = given ?? auto
  useEffect(() => {
    const without = ({ messages = [], ...now }: Known) => ({ ...now, messages: messages.filter((one) => one !== id) })
    change(name, (now) => ({ ...now, messages: [...without(now).messages, id] }))
    return () => change(name, without)
  }, [change, name, id])
  return el('span', { id, ...props })
}
const Custom = ({ match, forceMatch, name, id: given, ...props }: Props) => {
  const { fields, change } = useForm('FormMessage')
  const auto = useId()
  const id: string = given ?? auto
  const matcher = useMemo(() => ({ id, match }), [id, match])
  useEffect(() => {
    change(name, (now) => ({ ...now, matchers: [...(now.matchers ?? none), matcher] }))
    return () => change(name, (now) => ({ ...now, matchers: now.matchers?.filter((one) => one.id !== id) }))
  }, [change, name, id, matcher])
  const { validity, errors } = fields[name] ?? {}
  return forceMatch || (validity && !native(validity) && errors?.[id]) ? createElement(Text, { id, ...props, name, children: props.children ?? INVALID }) : null
}
export interface FormMessageProps extends Of<'span'> {
  /** The error of the browser, or a function that finds another one. Without it, it is always there. */
  match?: Exclude<keyof ValidityState, 'customError'> | Match | undefined
  forceMatch?: boolean | undefined
  name?: string | undefined
}
export const FormMessage: Part<FormMessageProps> = /* @__PURE__ */ part('FormMessage', ({ match, name: given, ...props }) => {
  const { fields } = useForm('FormMessage')
  const name = named('FormMessage', 'name', given ?? useField('FormMessage')?.name)
  if (typeof match === 'function') return createElement(Custom, { match, ...props, name })
  const { forceMatch, ...rest } = props
  if (match === undefined) return createElement(Text, { ...rest, name, children: props.children || INVALID })
  return forceMatch || fields[name]?.validity?.[match] ? createElement(Text, { ...rest, name, children: props.children ?? messages[match] }) : null
})
export interface FormValidityStateProps {
  children(validity: ValidityState | undefined): ReactNode
  name?: string | undefined
}
export const FormValidityState: FunctionComponent<FormValidityStateProps> = /* @__PURE__ */ part('FormValidityState', ({ name: given, children }) => {
  const { fields } = useForm('FormValidityState')
  const name = named('FormValidityState', 'name', given ?? useField('FormValidityState')?.name)
  return createElement(Fragment, null, children(fields[name]?.validity as ValidityState | undefined))
})
export type FormSubmitProps = Of<'button'>
export const FormSubmit: Part<FormSubmitProps> = /* @__PURE__ */ part('FormSubmit', (props) => el('button', { type: 'submit', ...props }))
export { Form as Root, FormControl as Control, FormField as Field, FormLabel as Label, FormMessage as Message, FormSubmit as Submit, FormValidityState as ValidityState }
