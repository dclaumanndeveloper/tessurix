import { createContext, createElement, type ForwardRefExoticComponent, forwardRef, type ReactElement, type ReactNode, type Ref, type RefAttributes, type SVGProps, useContext, useMemo } from 'react'
import { boxOf, classOf, type Drawing, type Icon as AnyIcon, iconFrom, type IconNode, isNamed, lineOf, type Look, type LucideIconData, nameOf, partsOf } from './draw.js'

export type { IconNode, LucideIconData, LucideIconNode } from './draw.js'
export type SVGAttributes = Partial<SVGProps<SVGSVGElement>>
export interface LucideProps extends RefAttributes<SVGSVGElement>, Omit<SVGAttributes, 'ref'> {
  /** 24 when nothing says another one. */
  size?: string | number | undefined
  /** The line keeps its width when size changes. */
  absoluteStrokeWidth?: boolean | undefined
  /** The line keeps its width when anything changes the size, such as CSS. */
  nonScalingStroke?: boolean | undefined
}
export type LucideIcon = ForwardRefExoticComponent<Omit<LucideProps, 'ref'> & RefAttributes<SVGSVGElement>>
export interface LucideProviderProps extends Look {
  children?: ReactNode
}

const Usual = /* @__PURE__ */ createContext<Look>({})
export const useLucideContext = (): Look => useContext(Usual)
/** The look of the icons inside it. A property of an icon wins. */
export function LucideProvider({ children, size, color, strokeWidth, absoluteStrokeWidth, nonScalingStroke, className }: LucideProviderProps): ReactElement {
  const value = useMemo(() => ({ size, color, strokeWidth, absoluteStrokeWidth, nonScalingStroke, className }), [size, color, strokeWidth, absoluteStrokeWidth, nonScalingStroke, className])
  return createElement(Usual.Provider, { value }, children)
}

function useDrawn(icon: AnyIcon, { color, size, width, height, strokeWidth, absoluteStrokeWidth, nonScalingStroke, className, children, ...rest }: Omit<LucideProps, 'ref'>, ref: Ref<SVGSVGElement>): ReactElement {
  const look = useContext(Usual)
  const wide = width ?? size ?? look.size ?? 24
  const still = nonScalingStroke ?? look.nonScalingStroke ? { vectorEffect: 'non-scaling-stroke' } : undefined
  const parts = (nodes: IconNode): ReactElement[] => nodes.map(([tag, attrs, inner], key) => createElement(tag, { key, ...still, ...attrs }, ...parts(inner ?? [])))
  return createElement(
    'svg',
    {
      ref,
      xmlns: 'http://www.w3.org/2000/svg',
      width: wide,
      height: height ?? size ?? look.size ?? 24,
      viewBox: boxOf(icon),
      fill: 'none',
      stroke: (color ?? look.color) || 'currentColor',
      strokeWidth: lineOf(icon, wide, strokeWidth ?? look.strokeWidth ?? 2, absoluteStrokeWidth ?? look.absoluteStrokeWidth),
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      className: classOf(icon, look.className, className),
      ...(isNamed(rest) ? {} : { 'aria-hidden': 'true' }),
      ...rest,
    },
    parts(partsOf(icon)),
    children,
  )
}
function component(data: AnyIcon): LucideIcon {
  const View: LucideIcon = forwardRef((props, ref) => useDrawn(data, props, ref))
  View.displayName = nameOf(data)
  return View
}
/** A component from one of the drawings of this package. */
export const icon = (drawing: Drawing): LucideIcon => component(drawing)
/** An icon of yours, or of another set: createLucideIcon('Casa', [['path', { d: 'M3 9h18' }]]). */
export const createLucideIcon = (name: string | LucideIconData, node?: IconNode, aliases?: readonly string[]): LucideIcon => component(iconFrom(name, node, aliases))
/** Draws an icon without a component of its own: <Icon iconNode={bacon} />. */
export const Icon = /* @__PURE__ */ forwardRef<SVGSVGElement, Omit<LucideProps, 'ref'> & { iconNode?: IconNode; icon?: LucideIconData }>(({ iconNode = [], icon = { node: iconNode }, ...props }, ref) => useDrawn(icon, props, ref))
