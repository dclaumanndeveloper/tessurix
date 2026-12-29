// A number that counts until its value: the component and the hook of the react-countup package.
import { type ComponentPropsWithoutRef, type CSSProperties, createElement, type ReactNode, type RefObject, useEffect, useRef } from 'react'
import { CountUp as Counter, type CountUpOptions } from '../../small/countup.js'
import { useEventCallback } from '../helpers.js'

type Act = () => void
export type UpdateFn = (end: string | number) => void
export type GetCountUpFn = (recreate?: boolean) => Counter
export interface CountUpApi {
  start: Act
  pauseResume: Act
  reset: Act
  update: UpdateFn
  getCountUp: GetCountUpFn
}
export interface CommonProps extends CountUpOptions {
  end: number
  start?: number | undefined
  decimals?: number | undefined
  startOnMount?: boolean | undefined
  /** In seconds. */
  delay?: number | null | undefined
}
type Acts<K extends keyof CountUpApi> = (api: Pick<CountUpApi, K>) => void
export interface CallbackProps {
  onEnd?: Acts<'pauseResume' | 'reset' | 'start' | 'update'> | undefined
  onStart?: Acts<'pauseResume' | 'reset' | 'update'> | undefined
  onPauseResume?: Acts<'reset' | 'start' | 'update'> | undefined
  onReset?: Acts<'pauseResume' | 'start' | 'update'> | undefined
  onUpdate?: Acts<'pauseResume' | 'reset' | 'start'> | undefined
}
export interface RenderCounterProps extends CountUpApi {
  countUpRef: RefObject<HTMLElement | null>
}
export interface UseCountUpProps extends CommonProps, CallbackProps {
  ref: string | RefObject<HTMLElement | null>
  enableReinitialize?: boolean | undefined
}
export interface CountUpProps extends CommonProps, CallbackProps {
  className?: string | undefined
  /** Counts again at each change. */
  redraw?: boolean | undefined
  children?: ((props: RenderCounterProps) => ReactNode) | undefined
  style?: CSSProperties | undefined
  /** A new end starts from the value of now, and not from the first one. */
  preserveValue?: boolean | undefined
  containerProps?: ComponentPropsWithoutRef<'span'> | undefined
}

/** The options of the counter, with its names. */
function optionsOf({ start = 0, decimals = 0, decimal, separator, prefix, suffix, duration, useEasing, useGrouping, useIndianSeparators, easingFn, formattingFn, numerals, enableScrollSpy, scrollSpyDelay, scrollSpyOnce, plugin }: CommonProps): CountUpOptions {
  const all = { startVal: start, decimalPlaces: decimals, decimal, separator, prefix, suffix, duration, useEasing, useGrouping, useIndianSeparators, easingFn, formattingFn, numerals, enableScrollSpy, scrollSpyDelay, scrollSpyOnce, plugin }
  return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined))
}
/** What makes it count again. */
const looks = ({ start, suffix, prefix, duration, separator, decimals, decimal, formattingFn }: CommonProps) => [start, suffix, prefix, duration, separator, decimals, decimal, formattingFn]

export function useCountUp(props: UseCountUpProps): CountUpApi {
  const { ref, startOnMount = true, enableReinitialize = true, delay } = props
  const counter = useRef<Counter>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const ready = useRef(false)
  const getCountUp = useEventCallback((recreate?: boolean): Counter => {
    if (!counter.current || recreate) counter.current = new Counter(typeof ref === 'string' ? ref : ref.current, props.end, optionsOf(props))
    return counter.current
  })
  const begin = useEventCallback(() => {
    const run = () => getCountUp(true).start(() => props.onEnd?.({ pauseResume, reset, start, update }))
    if (delay && delay > 0) timer.current = setTimeout(run, delay * 1000)
    else run()
    props.onStart?.({ pauseResume, reset, update })
  })
  const pauseResume = useEventCallback(() => {
    getCountUp().pauseResume()
    props.onPauseResume?.({ reset, start, update })
  })
  const reset = useEventCallback(() => {
    if (!getCountUp().el) return
    clearTimeout(timer.current)
    getCountUp().reset()
    props.onReset?.({ pauseResume, start, update })
  })
  const update = useEventCallback((end: string | number) => {
    getCountUp().update(end)
    props.onUpdate?.({ pauseResume, reset, start })
  })
  const start = useEventCallback(() => {
    reset()
    begin()
  })
  const mount = useEventCallback(() => {
    if (ready.current && !enableReinitialize) return
    const again = ready.current
    ready.current = true
    if (!startOnMount) return
    if (again) reset()
    begin()
  })
  useEffect(mount, [enableReinitialize, delay, ...looks(props)])
  useEffect(() => reset, [reset])
  return { start, pauseResume, reset, update, getCountUp }
}

export function CountUp(props: CountUpProps): ReactNode {
  const { className, redraw, containerProps, children, style, preserveValue, end, ...rest } = props
  const element = useRef<HTMLElement>(null)
  const ready = useRef(false)
  const { start, reset, update, pauseResume, getCountUp } = useCountUp({ ...rest, end, ref: element, startOnMount: typeof children !== 'function' || props.delay === 0, enableReinitialize: false })
  useEffect(() => {
    if (typeof children === 'function' && !(element.current instanceof Element)) console.error('Couldn\'t find attached element to hook the CountUp instance into! Try to attach "containerRef" from the render prop to a an Element, eg. <span ref={containerRef} />.')
    else getCountUp()
  }, [])
  const change = useEventCallback(() => {
    if (!ready.current) return
    if (!preserveValue) reset()
    update(end)
  })
  useEffect(change, [end])
  useEffect(() => {
    if (ready.current) start()
  }, [start, redraw, ...(redraw ? [props, ...Array(8).fill(0)] : [className, ...looks(props)])])
  useEffect(() => {
    ready.current = true
  }, [])
  if (typeof children === 'function') return children({ countUpRef: element, start, reset, update, pauseResume, getCountUp })
  return createElement('span', { className, ref: element, style, ...containerProps }, props.start === undefined ? '' : new Counter(null, end, optionsOf(props)).formattingFn(props.start))
}
export { CountUp as default }
