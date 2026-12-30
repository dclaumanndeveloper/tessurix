import type { Part } from './native.js'

/** An element of an icon of Heroicons. A text is a <path> with the usual attributes of the set, and [d] is one without them. */
export type HeroPart = string | readonly [d: string] | Part

export const heroParts = (parts: readonly HeroPart[], line: number | undefined): Part[] =>
  parts.map((part): Part =>
    typeof part === 'string'
      ? ['path', line ? { strokeLinecap: 'round', strokeLinejoin: 'round', d: part } : { fillRule: 'evenodd', d: part, clipRule: 'evenodd' }]
      : part.length === 1
        ? ['path', { d: part[0] }]
        : part,
  )
