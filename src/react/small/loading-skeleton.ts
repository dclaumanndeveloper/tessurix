// The gray lines of what is still loading: the names of the react-loading-skeleton package. The styles are in skeleton.css.
import { type Context, type CSSProperties, createContext, createElement, Fragment, type FunctionComponent, type PropsWithChildren, type ReactElement, useContext } from 'react'

export interface SkeletonStyleProps {
  baseColor?: string | undefined
  highlightColor?: string | undefined
  width?: string | number | undefined
  height?: string | number | undefined
  borderRadius?: string | number | undefined
  inline?: boolean | undefined
  /** In seconds. */
  duration?: number | undefined
  direction?: 'ltr' | 'rtl' | undefined
  enableAnimation?: boolean | undefined
  customHighlightBackground?: string | undefined
}
export interface SkeletonProps extends SkeletonStyleProps {
  /** With 3.5, the last line has half of the width. */
  count?: number | undefined
  wrapper?: FunctionComponent<PropsWithChildren<unknown>> | undefined
  className?: string | undefined
  containerClassName?: string | undefined
  containerTestId?: string | undefined
  circle?: boolean | undefined
  style?: CSSProperties | undefined
}
export type SkeletonThemeProps = PropsWithChildren<SkeletonStyleProps>
const Theme: Context<SkeletonStyleProps> = /* @__PURE__ */ createContext<SkeletonStyleProps>({})

const isSize = (value: unknown) => typeof value === 'string' || typeof value === 'number'
function styleOf({ baseColor, highlightColor, width, height, borderRadius, circle, direction, duration, enableAnimation = true, customHighlightBackground }: SkeletonStyleProps & { circle: boolean }): CSSProperties {
  return {
    ...(direction === 'rtl' && { '--animation-direction': 'reverse' }),
    ...(typeof duration === 'number' && { '--animation-duration': duration + 's' }),
    ...(!enableAnimation && { '--pseudo-element-display': 'none' }),
    ...(isSize(width) && { width }),
    ...(isSize(height) && { height }),
    ...(isSize(borderRadius) && { borderRadius }),
    ...(circle && { borderRadius: '50%' }),
    ...(baseColor !== undefined && { '--base-color': baseColor }),
    ...(highlightColor !== undefined && { '--highlight-color': highlightColor }),
    ...(typeof customHighlightBackground === 'string' && { '--custom-highlight-background': customHighlightBackground }),
  } as CSSProperties
}
export function Skeleton({ count = 1, wrapper, className, containerClassName, containerTestId, circle = false, style, ...own }: SkeletonProps): ReactElement {
  const given = Object.fromEntries(Object.entries(own).filter(([, value]) => value !== undefined)) as SkeletonStyleProps
  const options = { ...useContext(Theme), ...given, circle }
  const all: CSSProperties = { ...style, ...styleOf(options) }
  const lines = Array.from({ length: Math.ceil(count) }, (_, key) => {
    const part = Math.min(1, count - key)
    const width = all.width ?? '100%'
    const line = createElement('span', { key, className: 'react-loading-skeleton' + (className ? ' ' + className : ''), style: part < 1 ? { ...all, width: typeof width === 'number' ? width * part : `calc(${width} * ${part})` } : all }, '\u200c')
    // Without the <br>, the lines with a width would go side by side.
    return options.inline ? line : createElement(Fragment, { key }, line, createElement('br'))
  })
  return createElement(
    'span',
    { className: containerClassName, 'data-testid': containerTestId, 'aria-live': 'polite', 'aria-busy': options.enableAnimation ?? true },
    wrapper ? lines.map((line, key) => createElement(wrapper, { key }, line)) : lines,
  )
}
export { Skeleton as default }
export const SkeletonTheme = ({ children, ...options }: SkeletonThemeProps): ReactElement => createElement(Theme.Provider, { value: options }, children)
