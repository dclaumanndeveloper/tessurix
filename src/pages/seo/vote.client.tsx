import { h, signal } from '../../runtime.js'
export const hydrateOn = 'interaction'
export default function Vote() {
  const count = signal(0)
  return (
    <button type="button" onClick={() => count.set(count.get() + 1)}>
      + {count.bind(String)}
    </button>
  )
}
