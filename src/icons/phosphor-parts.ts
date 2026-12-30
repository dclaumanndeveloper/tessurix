export type IconWeight = 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone'
/** The paths of a weight. A text is the d of one, and [d] is the pale one of duotone. */
export type Paths = string | readonly (string | readonly [d: string])[]
/** One for each weight, in this order: bold, duotone, fill, light, regular and thin. */
export type Weights = readonly Paths[]

/** [d, opacity] of each path. Nothing for a weight that does not exist. */
export function pathsOf(weights: Weights, weight: unknown): (readonly [d: string, opacity?: string])[] {
  const paths = weights[['bold', 'duotone', 'fill', 'light', 'regular', 'thin'].indexOf(weight as string)] ?? []
  return (typeof paths === 'string' ? [paths] : paths).map((path) => (typeof path === 'string' ? [path] : [path[0], '0.2']))
}
