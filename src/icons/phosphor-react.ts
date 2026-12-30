// The icons of Phosphor for React, with the names and the HTML of @phosphor-icons/react.
import { type ComponentPropsWithoutRef, type Context, createContext, createElement, type ForwardRefExoticComponent, forwardRef, Fragment, type ReactElement, type ReactNode, type Ref, type RefAttributes, useContext } from 'react'
import { type IconWeight, pathsOf, type Weights } from './phosphor-parts.js'

export type { IconWeight } from './phosphor-parts.js'
export interface IconProps extends ComponentPropsWithoutRef<'svg'>, RefAttributes<SVGSVGElement> {
  /** Becomes a <title> inside the icon. */
  alt?: string | undefined
  color?: string | undefined
  /** 1em when nothing says another one, which is the size of the text. */
  size?: string | number | undefined
  weight?: IconWeight | undefined
  /** Turns the drawing to the other side, for the languages that are read from the right. */
  mirrored?: boolean | undefined
}
export type Icon = ForwardRefExoticComponent<IconProps>
export interface IconBaseProps extends IconProps {
  weights: Map<IconWeight, ReactElement>
}

/** The look of the icons inside <IconContext.Provider value={{ size: 20 }}>. A property of an icon wins. */
export const IconContext: Context<IconProps> = /* @__PURE__ */ createContext<IconProps>({ color: 'currentColor', size: '1em', weight: 'regular', mirrored: false })

type Props = Omit<IconProps, 'ref'>
type Draw = (weight: IconWeight) => ReactNode
function draw({ color: usualColor = 'currentColor', size: usualSize, weight: usualWeight = 'regular', mirrored: turned = false, ...more }: IconProps, { alt, color, size, weight, mirrored, children, ...rest }: Props, ref: Ref<SVGSVGElement>, inside: Draw): ReactElement {
  const wide = size ?? usualSize
  return createElement(
    'svg',
    { ref, xmlns: 'http://www.w3.org/2000/svg', width: wide, height: wide, fill: color ?? usualColor, viewBox: '0 0 256 256', transform: mirrored || turned ? 'scale(-1, 1)' : undefined, ...more, ...rest },
    alt ? createElement('title', null, alt) : null,
    children,
    inside(weight ?? usualWeight),
  )
}
const plain: IconProps = { size: '1em' }
const drawing = (weights: Weights): Draw => (weight) => createElement(Fragment, null, ...pathsOf(weights, weight).map(([d, opacity]) => createElement('path', { d, opacity })))
/** An icon of yours, with the weights that it has: <IconBase {...props} weights={new Map([['regular', <path d="…" />]])} />. */
export const IconBase: ForwardRefExoticComponent<Omit<IconBaseProps, 'ref'> & RefAttributes<SVGSVGElement>> = /* @__PURE__ */ forwardRef(({ weights, ...props }, ref) => draw(useContext(IconContext), props, ref, (weight) => weights.get(weight)))
/** The same, without the look of IconContext. */
export const SSRBase: typeof IconBase = /* @__PURE__ */ forwardRef(({ weights, ...props }, ref) => draw(plain, props, ref, (weight) => weights.get(weight)))

/** name: 'House', for the tools of React. */
export function icon(weights: Weights, name: string): Icon {
  const View: Icon = forwardRef((props, ref) => draw(useContext(IconContext), props, ref, drawing(weights)))
  View.displayName = name + 'Icon'
  return View
}
export function ssrIcon(weights: Weights, name: string): Icon {
  const View: Icon = forwardRef((props, ref) => draw(plain, props, ref, drawing(weights)))
  View.displayName = name + 'Icon'
  return View
}
