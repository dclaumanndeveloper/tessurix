// One input for each sign of a code: the component of the react-otp-input package.
import { type ChangeEvent, type ClipboardEvent, type CSSProperties, createElement, type FocusEvent, Fragment, type InputEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactElement, type ReactNode, type RefCallback, useEffect, useRef, useState } from 'react'

export type AllowedInputTypes = 'password' | 'text' | 'number' | 'tel'
export type InputProps = Required<Pick<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onFocus' | 'onBlur' | 'onKeyDown' | 'onPaste' | 'aria-label' | 'autoComplete' | 'style' | 'inputMode' | 'onInput'>> & {
  ref: RefCallback<HTMLInputElement>
  placeholder: string | undefined
  className: string | undefined
  type: AllowedInputTypes
}
export interface OTPInputProps {
  value?: string | undefined
  numInputs?: number | undefined
  onChange: (otp: string) => void
  onPaste?: ((event: ClipboardEvent<HTMLDivElement>) => void) | undefined
  renderInput: (inputProps: InputProps, index: number) => ReactNode
  shouldAutoFocus?: boolean | undefined
  /** One sign for each input. */
  placeholder?: string | undefined
  renderSeparator?: ((index: number) => ReactNode) | ReactNode
  containerStyle?: CSSProperties | string | undefined
  inputStyle?: CSSProperties | string | undefined
  inputType?: AllowedInputTypes | undefined
  skipDefaultStyles?: boolean | undefined
}
const split = (style: CSSProperties | string | undefined) => (typeof style === 'string' ? { className: style, style: undefined } : { className: undefined, style: style ?? undefined })

export function OTPInput({ value = '', numInputs = 4, onChange, onPaste, renderInput, shouldAutoFocus = false, inputType = 'text', renderSeparator, placeholder, containerStyle, inputStyle, skipDefaultStyles = false }: OTPInputProps): ReactElement {
  const [active, setActive] = useState(0)
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const code = () => (value ? String(value).split('') : [])
  const digits = inputType === 'number' || inputType === 'tel'
  const fits = (text: string) => text.trim().length === 1 && !(digits && Number.isNaN(Number(text)))
  useEffect(() => {
    inputs.current.length = Math.min(inputs.current.length, numInputs)
  }, [numInputs])
  useEffect(() => {
    if (shouldAutoFocus) inputs.current[0]?.focus()
  }, [shouldAutoFocus])

  const go = (index: number) => {
    const to = Math.max(Math.min(numInputs - 1, index), 0)
    const input = inputs.current[to]
    if (!input) return
    input.focus()
    input.select()
    setActive(to)
  }
  const put = (sign: string | undefined) => {
    const next: (string | undefined)[] = code()
    next[active] = sign
    onChange(next.join(''))
  }
  const events = {
    onChange({ target }: ChangeEvent<HTMLInputElement>) {
      if (!fits(target.value)) return
      put(target.value[0])
      go(active + 1)
    },
    onInput(event: InputEvent<HTMLInputElement>) {
      const target = event.currentTarget
      const text = target.value
      if (fits(text)) return
      // The phone writes the whole code in one of them.
      if (text.length === numInputs && text.split('').every(fits)) {
        onChange(text)
        go(numInputs - 1)
      }
      const native = event.nativeEvent as globalThis.InputEvent
      if (native.data === null && native.inputType === 'deleteContentBackward') {
        event.preventDefault()
        put(undefined)
        go(active - 1)
      }
      target.value = ''
    },
    onBlur: () => setActive(active - 1),
    onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
      const { code: key } = event
      const back = key === 'Backspace' || event.key === 'Backspace'
      // The same sign makes no change event.
      const step = back || key === 'ArrowLeft' ? -1 : key === 'ArrowRight' || (key !== 'Delete' && event.key === code()[active]) ? 1 : 0
      if (!step && !/^(Delete|Space|Spacebar|ArrowUp|ArrowDown)$/.test(key)) return
      event.preventDefault()
      if (back || key === 'Delete') put(undefined)
      if (step) go(active + step)
    },
    onPaste(event: ClipboardEvent<HTMLInputElement>) {
      event.preventDefault()
      const signs = event.clipboardData.getData('text/plain').slice(0, numInputs - active).split('')
      if (digits && signs.some((sign) => Number.isNaN(Number(sign)))) return
      const next = code()
      signs.forEach((sign, index) => {
        next[active + index] = sign
      })
      go(active + signs.length)
      onChange(next.join(''))
    },
  }
  const hint = placeholder?.length === numInputs ? placeholder : undefined
  if (placeholder && !hint) console.error('Length of the placeholder should be equal to the number of inputs.')
  const box = split(containerStyle)
  const own = split(inputStyle)
  return createElement(
    'div',
    { style: { display: 'flex', alignItems: 'center', ...box.style }, className: box.className, onPaste },
    ...Array.from({ length: numInputs }, (_, index) =>
      createElement(
        Fragment,
        { key: index },
        renderInput(
          {
            value: code()[index] ?? '',
            placeholder: hint?.[index],
            ref: (element) => {
              inputs.current[index] = element
            },
            ...events,
            onFocus(event: FocusEvent<HTMLInputElement>) {
              setActive(index)
              event.target.select()
            },
            autoComplete: 'off',
            'aria-label': `Please enter OTP character ${index + 1}`,
            style: { ...(!skipDefaultStyles && { width: '1em', textAlign: 'center' }), ...own.style },
            className: own.className,
            type: inputType,
            inputMode: digits ? 'numeric' : 'text',
          },
          index,
        ),
        index < numInputs - 1 && (typeof renderSeparator === 'function' ? renderSeparator(index) : renderSeparator),
      ),
    ),
  )
}
export { OTPInput as default }
