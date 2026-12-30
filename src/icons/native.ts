// What the icons without React share, of any set.
import { type Attrs, type Binding, type Child, h, isBinding, type Primitive } from '../runtime.js'

export type Text = string | number | Binding
type Bound<T> = { [K in keyof T]: T[K] | Binding | undefined }
/** The attributes of the <svg>, also with the names that React gives them. */
export interface SvgProps extends Omit<Attrs, 'size' | 'color' | 'class' | 'children' | 'title'>, Partial<Bound<Record<'strokeLinecap' | 'strokeLinejoin' | 'strokeDasharray' | 'strokeDashoffset' | 'strokeMiterlimit' | 'strokeOpacity' | 'strokeWidth' | 'fillOpacity' | 'fillRule' | 'clipRule' | 'vectorEffect', string | number>>> {
  class?: string | Binding | undefined
  className?: string | Binding | undefined
}
/** An element inside the icon, such as ['circle', { cx: 12, cy: 12, r: 10 }]. */
export type Part = readonly [tag: string, attributes: Readonly<Record<string, string | number>>]

/** The same as run(…values), again each time that one of them changes. */
export function joined(values: unknown[], run: (...values: unknown[]) => Primitive): Primitive | Binding {
  if (!values.some(isBinding)) return run(...values)
  return {
    subscribe(render) {
      const now = [...values]
      let ready = false
      const stops = values.map((value, at) =>
        isBinding(value)
          ? value.subscribe((next) => {
              now[at] = next
              if (ready) render(run(...now))
            })
          : undefined,
      )
      ready = true
      render(run(...now))
      return () => {
        for (const stop of stops) stop?.()
      }
    },
  }
}
/** strokeWidth -> stroke-width */
export const attribute = (name: string) => (/^(stroke|fill|clip)[A-Z]|^vectorEffect$/.test(name) ? name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()) : name)
/** The attributes as the page writes them. */
export const native = (props: Readonly<Record<string, unknown>>): Attrs => Object.fromEntries(Object.entries(props).map(([name, value]) => [attribute(name), value])) as Attrs
export const elements = (parts: readonly Part[]): Child[] => parts.map(([tag, attrs]) => h(tag, native(attrs)))
