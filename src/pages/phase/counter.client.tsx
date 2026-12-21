import { h, signal } from '../../runtime.js'
export default function Counter({ label, initial }: { label: string; initial: number }) {
  const value = signal(initial)
  return (
    <button class="tx-btn" type="button" onClick={() => value.set(value.get() + 1)}>
      {label} {value.bind(String)}
    </button>
  )
}
