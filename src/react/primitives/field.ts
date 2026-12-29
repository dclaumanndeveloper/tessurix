// A button that acts as a field: inside a form, a hidden input sends its value and its events.
import { type ComponentPropsWithRef, createElement, type MouseEvent, type ReactElement, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { attribute, flush, on, type Props, useHydrated, useLast, useRefs } from './base.js'

export type Checked = boolean | 'indeterminate'
export const stateOf = (checked: Checked) => (checked === 'indeterminate' ? checked : checked ? 'checked' : 'unchecked')

/** Runs when the form is reset, unless somebody prevented it on the way up. */
export function onReset(form: HTMLFormElement, run: () => void): () => void {
  let drop = () => {}
  const start = (event: Event) => {
    drop()
    const last = event.composedPath().at(-1)
    const end = () => {
      drop()
      if (!event.defaultPrevented) run()
    }
    // With stopPropagation(), the event does not get there.
    const timer = setTimeout(end)
    last?.addEventListener('reset', end)
    drop = () => {
      clearTimeout(timer)
      last?.removeEventListener('reset', end)
    }
  }
  form.addEventListener('reset', start)
  return () => {
    form.removeEventListener('reset', start)
    drop()
  }
}
function fieldsets(element: Element | null): HTMLFieldSetElement[] {
  const found: HTMLFieldSetElement[] = []
  for (let set = element?.closest('fieldset'); set; set = set.parentElement?.closest('fieldset')) {
    // The fields of its own legend keep working.
    if (![...set.children].find((child) => child.tagName === 'LEGEND')?.contains(element)) found.push(set)
  }
  return found
}
/** If a <fieldset disabled> is around. */
export function useFieldset(element: Element | null): boolean {
  const watch = useCallback(
    (notify: () => void) => {
      const observer = new MutationObserver(notify)
      for (const set of fieldsets(element)) observer.observe(set, { attributes: true, attributeFilter: ['disabled'] })
      return () => observer.disconnect()
    },
    [element],
  )
  return useSyncExternalStore(watch, () => fieldsets(element).some((set) => set.disabled), () => false)
}
export function useSize(element: HTMLElement | null): { width: number; height: number } | undefined {
  const [size, setSize] = useState<{ width: number; height: number }>()
  useLayoutEffect(() => {
    if (!element) return
    setSize({ width: element.offsetWidth, height: element.offsetHeight })
    let frame = 0
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.borderBoxSize[0]
      cancelAnimationFrame(frame)
      if (box) frame = requestAnimationFrame(() => setSize((last) => (last?.width === box.inlineSize && last.height === box.blockSize ? last : { width: box.inlineSize, height: box.blockSize })))
    })
    observer.observe(element, { box: 'border-box' })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [element])
  return size
}
interface Click {
  /** What the click asked for. */
  asked: Checked
  stopped: boolean
}
export interface FieldOptions {
  checked: Checked
  /** The value after form.reset(). */
  initial: Checked
  disabled?: boolean | undefined
  required?: boolean | undefined
  name?: string | undefined
  form?: string | undefined
  value?: string | number | readonly string[] | undefined
}
export interface Field extends FieldOptions {
  disabled: boolean
  button: HTMLButtonElement | null
  setButton: (button: HTMLButtonElement | null) => void
  input: HTMLInputElement | null
  setInput: (input: HTMLInputElement | null) => void
  click: Click | null
  setClick: (click: Click) => void
  inForm: boolean
}
export function useField({ value = 'on', disabled, form, ...options }: FieldOptions): Field {
  const [button, setButton] = useState<HTMLButtonElement | null>(null)
  const [input, setInput] = useState<HTMLInputElement | null>(null)
  const [click, setClick] = useState<Click | null>(null)
  const off = useFieldset(button)
  const hydrated = useHydrated()
  // Before the JavaScript arrives, the form is unknown, and the field already has to be in it.
  const inForm = button ? !!form || !!button.closest('form') : !hydrated
  return { ...options, value, form, disabled: !!disabled || off, button, setButton, input, setInput, click, setClick, inForm }
}
/** The props of the button. press: what a click asks for, or nothing when it changes nothing. */
export function useFieldButton(field: Field, role: string, press: () => { asked: Checked; run: () => void } | undefined, own: Props): Props {
  const { checked, disabled } = field
  const ref = useRefs(own.ref, field.setButton)
  return {
    type: 'button',
    role,
    'aria-checked': checked === 'indeterminate' ? 'mixed' : checked,
    'data-state': stateOf(checked),
    'data-disabled': attribute(disabled),
    disabled,
    value: field.value,
    ...own,
    ref,
    onClick: on<MouseEvent>(own.onClick, (event) => {
      const stopped = event.isPropagationStopped()
      const change = press()
      if (change) {
        field.setClick({ asked: change.asked, stopped })
        change.run()
      }
      // The click of the input goes up in its place.
      if (field.input && field.inForm && !stopped) event.stopPropagation()
    }),
  }
}
/** Goes back to the first value with the form. */
export function useReset({ button, input, form }: Field, run: () => void): void {
  const reset = useLast(run)
  useEffect(() => {
    const owner = (form && button?.ownerDocument.getElementById(form)) || input?.form || button?.form
    if (owner instanceof HTMLFormElement) return onReset(owner, reset)
  }, [button, input, form, reset])
}
/** The browser changes the field after the event, and the page may have another value. */
export function useAfterReset(input: HTMLInputElement | HTMLSelectElement | null, form: string | undefined, sync: () => void): void {
  useEffect(() => {
    const owner = input?.form
    if (!owner) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = onReset(owner, () => {
      queueMicrotask(sync)
      clearTimeout(timer)
      timer = setTimeout(() => {
        timer = undefined
        sync()
      })
    })
    const submit = () => {
      if (!timer) return
      flush(() => {})
      sync()
    }
    owner.addEventListener('submit', submit, true)
    return () => {
      stop()
      clearTimeout(timer)
      owner.removeEventListener('submit', submit, true)
    }
  }, [input, form, sync])
}
export type FieldInputProps = Omit<ComponentPropsWithRef<'input'>, 'checked'>
/** The hidden input. onChange of the form and the validation of the browser come from it. */
export function FieldInput({ field, type, ref, onClick, style, ...props }: FieldInputProps & { field: Field; type: 'checkbox' | 'radio' }): ReactElement {
  const { input, checked, click, form } = field
  const size = useSize(field.button)
  const quiet = useRef(false)
  const before = useRef(checked)
  const seen = useRef(click)
  const waiting = useRef<Click | null>(null)
  useEffect(() => {
    if (!input) return
    const changed = before.current !== checked
    before.current = checked
    const fresh = click !== seen.current
    seen.current = click
    // The setter of the browser. The one of the element belongs to React, which would not see the change.
    const mark = () => {
      input.indeterminate = checked === 'indeterminate'
      Object.getOwnPropertyDescriptor((input.ownerDocument.defaultView ?? window).HTMLInputElement.prototype, 'checked')?.set?.call(input, checked === true)
    }
    const send = (bubbles: boolean) => input.dispatchEvent(new Event('click', { bubbles }))
    if (fresh && click) {
      // The page can accept the change later.
      waiting.current = changed ? null : click
      if (changed) mark()
      send(!click.stopped)
    } else if (changed) {
      const last = waiting.current
      waiting.current = null
      quiet.current = true
      mark()
      send(!(last?.asked === checked && last.stopped))
      quiet.current = false
    }
  }, [input, checked, click])

  const sync = useLast(() => {
    if (input) input.checked = checked === true
  })
  useAfterReset(input, form, sync)
  return createElement('input', {
    type,
    'aria-hidden': true,
    defaultChecked: (input ? field.initial : checked) === true,
    required: field.required,
    disabled: field.disabled,
    name: field.name,
    value: field.value,
    form,
    ...props,
    tabIndex: -1,
    ref: useRefs(ref, field.setInput),
    onClick: on<MouseEvent<HTMLInputElement>>(onClick, (event) => {
      if (quiet.current) event.stopPropagation()
    }),
    // Over the button, so the message of the validation points to it.
    style: { ...style, ...size, position: 'absolute', pointerEvents: 'none', opacity: 0, margin: 0, transform: 'translateX(-100%)' },
  })
}
/** Where form.reset() goes back to: the default, or the first value that the page gave. */
export function useFirst<T>(given: T | undefined, initial: T): T {
  const [first] = useState(given)
  return given === undefined || first === undefined ? initial : first
}
