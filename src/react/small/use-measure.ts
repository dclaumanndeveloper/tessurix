// The place and the size of an element, now and when they change: the hook of the react-use-measure package.
import { useCallback, useEffect, useRef, useState } from 'react'

export interface RectReadOnly {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly left: number
  [key: string]: number
}
export interface Options {
  /** In milliseconds. */
  debounce?: number | { scroll: number; resize: number } | undefined
  /** Also when something around it scrolls. */
  scroll?: boolean | undefined
  // biome-ignore lint/suspicious/noExplicitAny: any class like ResizeObserver.
  polyfill?: (new (run: (entries: any[], observer: any) => void) => any) | undefined
  /** Without the transforms of the page. */
  offsetSize?: boolean | undefined
}
const sides = ['x', 'y', 'width', 'height', 'top', 'right', 'bottom', 'left'] as const
const none: RectReadOnly = /* @__PURE__ */ Object.freeze({ x: 0, y: 0, width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0 })

export function useMeasure({ debounce = 0, scroll = false, polyfill, offsetSize = false }: Options = {}): [(element: HTMLElement | SVGElement | null) => void, RectReadOnly, () => void] {
  const [bounds, setBounds] = useState(none)
  const [element, setElement] = useState<HTMLElement | SVGElement | null>(null)
  const now = useRef<HTMLElement | SVGElement | null>(null)
  const late = typeof debounce === 'number' ? { scroll: debounce, resize: debounce } : debounce
  const refresh = useCallback(() => {
    const node = now.current
    if (!node) return
    const rect = node.getBoundingClientRect()
    const next = Object.fromEntries(sides.map((side) => [side, rect[side]])) as Record<string, number>
    if (offsetSize && node instanceof HTMLElement) {
      next.width = node.offsetWidth
      next.height = node.offsetHeight
    }
    setBounds((before) => (sides.every((side) => before[side] === next[side]) ? before : (Object.freeze(next) as RectReadOnly)))
  }, [offsetSize])
  // The last element stays when React takes it away, as its size does.
  const ref = useCallback((node: HTMLElement | SVGElement | null) => {
    if (!node) return
    now.current = node
    setElement(node)
  }, [])
  const { scroll: afterScroll, resize: afterResize } = late
  useEffect(() => {
    if (!element) return
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const wait = (ms: number) => {
      let timer: ReturnType<typeof setTimeout> | undefined
      return () => {
        if (!ms) return refresh()
        if (timer) {
          clearTimeout(timer)
          timers.delete(timer)
        }
        timer = setTimeout(refresh, ms)
        timers.add(timer)
      }
    }
    const resized = wait(afterResize)
    const end = new AbortController()
    const { signal } = end
    const watch = new ((polyfill ?? ResizeObserver) as typeof ResizeObserver)(resized)
    watch.observe(element)
    window.addEventListener('resize', resized, { signal })
    window.screen.orientation?.addEventListener?.('change', resized, { signal })
    // In the capture phase, the window sees the scroll of all of them.
    if (scroll) window.addEventListener('scroll', wait(afterScroll), { capture: true, passive: true, signal })
    return () => {
      end.abort()
      watch.disconnect()
      for (const timer of timers) clearTimeout(timer)
    }
  }, [element, refresh, scroll, polyfill, afterScroll, afterResize])
  return [ref, bounds, refresh]
}
export { useMeasure as default }
