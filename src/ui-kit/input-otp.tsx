import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'
const renderInputOTP = ({
  label,
  length = 6,
  groups = [length],
  masked = false,
  alphanumeric = false,
  onComplete,
  ...props
}: Attrs & {
  label: string
  groups?: number[]
  masked?: boolean
  length?: number
  alphanumeric?: boolean
  onComplete?: (value: string) => void
}) => {
  if (!Number.isSafeInteger(length) || length < 1 || length > 64) throw Error('Invalid OTP length')
  if (groups.some((n) => !Number.isInteger(n) || n < 1) || groups.reduce((a, b) => a + b, 0) !== length)
    throw Error('Invalid OTP groups')
  function setup(el: HTMLElement) {
    const input = el.querySelector('input')!,
      slots = el.querySelectorAll<HTMLElement>('[data-digit]')
    function sync() {
      const from = input.selectionStart ?? 0,
        to = input.selectionEnd ?? from
      slots.forEach((slot, i) => {
        slot.textContent = input.value[i] ? (masked ? '•' : input.value[i]!) : ''
        slot.toggleAttribute(
          'data-active',
          document.activeElement === input &&
            i >= Math.min(from, length - 1) &&
            i <= Math.max(from, to - 1),
        )
      })
    }
    const reset = () => queueMicrotask(sync)
    input.form?.addEventListener('reset', reset)
    document.addEventListener('selectionchange', sync)
    for (const event of ['focus', 'blur', 'input']) input.addEventListener(event, sync)
    sync()
    return () => {
      input.form?.removeEventListener('reset', reset)
      document.removeEventListener('selectionchange', sync)
      for (const event of ['focus', 'blur', 'input']) input.removeEventListener(event, sync)
    }
  }
  return (
    <label class="tx-field">
      {label}
      <span class="tx-digits" ref={setup}>
        <span aria-hidden="true">
          {groups.map((n) => (
            <span>
              {Array.from({ length: n }, () => (
                <span data-digit="" />
              ))}
            </span>
          ))}
        </span>
        <input
          {...props}
          type={masked ? 'password' : 'text'}
          class="tx-input tx-otp"
          inputmode={alphanumeric ? 'text' : 'numeric'}
          autocomplete="one-time-code"
          pattern={(alphanumeric ? '[A-Za-z0-9]' : '[0-9]') + '{' + length + '}'}
          onInput={(e) => {
            const input = e.currentTarget as HTMLInputElement
            const clean = (s: string) =>
              s.replace(alphanumeric ? /[^a-zA-Z0-9]/g : /\D/g, '').slice(0, length)
            const cursor = clean(input.value.slice(0, input.selectionStart ?? input.value.length)).length
            input.value = clean(input.value)
            input.setSelectionRange(cursor, cursor)
            props.onInput?.(e)
            if (input.value.length === length) onComplete?.(input.value)
          }}
        />
      </span>
    </label>
  )
}

export const InputOTP = uiComponent('input-otp', renderInputOTP)
