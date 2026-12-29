// Text that writes itself: the component of the react-type-animation package.
import { createElement, type HTMLAttributes, memo, type NamedExoticComponent, type Ref, useEffect, useRef } from 'react'

export type Wrapper = 'p' | 'div' | 'span' | 'strong' | 'a' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'b'
export type SequenceElement = string | number | ((element: HTMLElement | null) => void | Promise<void>)
export type Sequence = SequenceElement[]
export type StringSplitter = (text: string) => ReadonlyArray<string>
/** From 1 to 99. */
export type Speed = number
export type GranularSpeed = { type: 'keyStrokeDelayInMs'; value: number }
export interface TypeAnimationProps extends Pick<HTMLAttributes<HTMLElement>, 'style' | 'aria-label' | 'aria-hidden' | 'role' | 'className'> {
  /** Texts to write, times to wait in milliseconds, and functions to call. */
  sequence: Sequence
  /** Infinity goes on without an end. */
  repeat?: number | undefined
  wrapper?: Wrapper | undefined
  cursor?: boolean | undefined
  splitter?: StringSplitter | undefined
  speed?: Speed | GranularSpeed | undefined
  deletionSpeed?: Speed | GranularSpeed | undefined
  omitDeletionAnimation?: boolean | undefined
  preRenderFirstString?: boolean | undefined
  // biome-ignore lint/suspicious/noExplicitAny: the element is the one of `wrapper`.
  ref?: Ref<any> | undefined
}
const cursorClass = 'index-module_type__E-SaG'
const css = `.${cursorClass}::after{content:'|';animation:index-module_cursor__PQg0P 1.1s infinite step-start}@keyframes index-module_cursor__PQg0P{50%{opacity:0}}`
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
/** Milliseconds for each letter. */
const pace = (speed: Speed | GranularSpeed) => (typeof speed === 'number' ? Math.abs(speed - 100) : speed.type === 'keyStrokeDelayInMs' && typeof speed.value === 'number' ? speed.value : 40)

/** Takes away the letters that are different, and writes the others. */
async function write(node: HTMLElement, text: string, split: StringSplitter, delays: readonly [number, number], jump: boolean, on: () => boolean) {
  const now = [...split(node.textContent || '')]
  const next = [...split(text)]
  let same = 0
  while (same < now.length && now[same] === next[same]) same++
  const steps: string[] = []
  if (!jump) for (let length = now.length; length > same; ) steps.push(now.slice(0, --length).join(''))
  for (let length = same; length < next.length; ) steps.push(next.slice(0, ++length).join(''))
  if (jump && !next.slice(same).length && same < now.length) steps.push(next.join(''))
  for (const step of steps) {
    if (!on()) return
    const less = !step || (node.textContent || '').length > step.length
    requestAnimationFrame(() => {
      if (on()) node.textContent = step
    })
    const delay = delays[less ? 1 : 0]
    await wait(delay * (0.5 + Math.random()))
  }
}

/** It keeps the sequence of its first render: change its `key` to start another one. */
export const TypeAnimation: NamedExoticComponent<TypeAnimationProps> = /* @__PURE__ */ memo(
  ({ sequence, repeat = 0, className, speed = 40, deletionSpeed, omitDeletionAnimation = false, preRenderFirstString = false, wrapper = 'span', splitter = (text) => [...text], cursor = true, style, ref, 'aria-label': label, 'aria-hidden': hidden, role }: TypeAnimationProps) => {
    const node = useRef<HTMLElement>(null)
    useEffect(() => {
      let run = true
      const on = () => run
      const delays = [pace(speed), pace(deletionSpeed || speed)] as const
      const start = async () => {
        // React may take it away and bring it back in the same moment.
        await null
        for (let round = 0; run && round <= repeat; round++) {
          for (const item of sequence) {
            if (!run || !node.current) return
            if (typeof item === 'string') await write(node.current, item, splitter, delays, omitDeletionAnimation, on)
            else if (typeof item === 'number') await wait(item)
            else await (typeof item === 'function' ? item(node.current) : item)
          }
          // Without a time to wait, the page would stop.
          if (!sequence.some((item) => typeof item !== 'function')) await wait(0)
        }
      }
      void start()
      return () => {
        run = false
      }
    }, [])
    const text = preRenderFirstString ? (sequence.find((item) => typeof item === 'string') as string | undefined) || '' : null
    const place = (element: HTMLElement | null) => {
      node.current = element
      if (typeof ref === 'function') ref(element)
      else if (ref) ref.current = element
    }
    return createElement(
      wrapper,
      { 'aria-hidden': hidden, 'aria-label': label, role, style, className: [cursor && cursorClass, className].filter(Boolean).join(' '), ref: label ? undefined : (place as never) },
      ...(cursor ? [createElement('style', { key: 'css', href: 'tx-type-animation', precedence: 'tessurix' }, css)] : []),
      label ? createElement('span', { 'aria-hidden': 'true', ref: place as never }, text) : text,
    )
  },
  () => true,
)
