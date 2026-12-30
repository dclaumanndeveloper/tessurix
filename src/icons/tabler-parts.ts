import type { Part } from './native.js'

/** An element of an icon of Tabler. A text is the d of a <path>. */
export type TablerPart = string | Part
/** name: 'home'. filled: 1 in the ones that are painted, without a line. */
export type TablerDrawing = readonly [name: string, filled: number, parts: readonly TablerPart[]]

export const tablerParts = (parts: readonly TablerPart[]): Part[] => parts.map((part): Part => (typeof part === 'string' ? ['path', { d: part }] : part))
