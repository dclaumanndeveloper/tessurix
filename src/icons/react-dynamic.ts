import { createElement, forwardRef, type ReactElement, useEffect, useState } from 'react'
import type { Drawing } from './draw.js'
import { icon, type LucideIcon, type LucideProps } from './react.js'

type Part = { default: Record<string, Drawing> }
export interface DynamicIconProps extends Omit<LucideProps, 'ref'> {
  name: string
  /** While the drawing does not arrive. */
  fallback?: (() => ReactElement | null) | undefined
}
/** names: "house home=house", with the ones of each part. The browser asks only for the parts in use. */
export function dynamicIcons(names: readonly string[], load: readonly (() => Promise<Part>)[]) {
  const places = new Map(names.flatMap((list, at) => list.split(' ').map((item): [string, [string, number]] => {
    const [name, real = name] = item.split('=') as [string, string?]
    return [name, [real, at]]
  })))
  const made = new Map<string, LucideIcon>()
  async function find(name: string): Promise<LucideIcon> {
    const place = places.get(name)
    if (!place) throw Error('Ícone desconhecido: ' + name)
    const [real, at] = place
    const found = made.get(real) ?? icon((await load[at]!()).default[real]!)
    made.set(real, found)
    return found
  }
  const DynamicIcon = forwardRef<SVGSVGElement, DynamicIconProps>(({ name, fallback, ...props }, ref) => {
    const [found, set] = useState<{ view: LucideIcon }>()
    useEffect(() => {
      let here = true
      find(name).then(
        (view) => here && set({ view }),
        (error) => console.error(error),
      )
      return () => {
        here = false
      }
    }, [name])
    return found ? createElement(found.view, { ref, ...props }) : fallback ? createElement(fallback) : null
  })
  const iconNames = [...places.keys()]
  /** For lazy() and dynamic(): dynamicIconImports.house gives a module with the component in default. */
  const dynamicIconImports = Object.fromEntries(iconNames.map((name) => [name, async () => ({ default: await find(name) })]))
  return { DynamicIcon, iconNames, dynamicIconImports }
}
