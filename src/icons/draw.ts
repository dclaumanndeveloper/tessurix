// What an icon needs in both versions. The drawings are in lucide.json, from the lucide project. See LICENSE-lucide.txt.

/** An element inside the icon, such as ['circle', { cx: 12, cy: 12, r: 10 }]. */
export type LucideIconNode = readonly [tag: string, attributes: Readonly<Record<string, unknown>>, children?: readonly LucideIconNode[]]
export type IconNode = readonly LucideIconNode[]
/** The names of the icon, which become classes, and its parts. A text is the d of a <path>. */
export type Drawing = readonly [names: string, ...parts: (string | LucideIconNode)[]]
/** An icon of another set, with the shape that lucide uses. */
export interface LucideIconData {
  name?: string | undefined
  node: IconNode
  aliases?: readonly string[] | undefined
  size?: number | undefined
  width?: number | undefined
  height?: number | undefined
}
export interface Look<Text = string | number> {
  size?: Text | undefined
  color?: string | undefined
  strokeWidth?: Text | undefined
  /** The line keeps its width when size changes. */
  absoluteStrokeWidth?: boolean | undefined
  /** The line keeps its width when anything changes the size, such as CSS. */
  nonScalingStroke?: boolean | undefined
  className?: string | undefined
}
export type Icon = Drawing | LucideIconData

const kebab = (name: string) => (/^[a-z\d]+(-[a-z\d]+)*$/.test(name) ? name : (name.match(/\d+[xX]\d+|[A-Z]?[a-z]+|[A-Z]|\d+/g) ?? []).join('-').toLowerCase())
export const isDrawing = (icon: Icon): icon is Drawing => Array.isArray(icon)
/** createLucideIcon('Casa', [['path', { d }]]) and createLucideIcon({ name, node }) */
export const iconFrom = (icon: string | LucideIconData, node: IconNode = [], aliases: readonly string[] = []): LucideIconData =>
  typeof icon === 'string' ? { name: kebab(icon), node, aliases, size: 24 } : icon
export const nameOf = (icon: Icon): string => (isDrawing(icon) ? icon[0].split(' ')[0]! : (icon.name ?? '')).replace(/(^|-)(\w)/g, (_, __, letter: string) => letter.toUpperCase())
export const partsOf = (icon: Icon): IconNode => (isDrawing(icon) ? icon.slice(1).map((part) => (typeof part === 'string' ? ['path', { d: part }] : (part as LucideIconNode))) : icon.node)
export const boxOf = (icon: Icon): string => (isDrawing(icon) ? '0 0 24 24' : `0 0 ${icon.size ?? icon.width ?? 24} ${icon.size ?? icon.height ?? 24}`)
/** The width of the line, in the units of the drawing. */
export function lineOf(icon: Icon, width: unknown, line: unknown, absolute: boolean | undefined): string | number {
  const scaled = absolute ? (Number(line) * (isDrawing(icon) ? 24 : (icon.size ?? icon.width ?? 24))) / Number(width) : Number.NaN
  return Number.isFinite(scaled) ? scaled : (line as string | number)
}
export function classOf(icon: Icon, ...more: unknown[]): string {
  const names = isDrawing(icon) ? icon[0].split(' ') : [icon.name, ...(icon.aliases ?? [])].filter((name) => name?.trim())
  const all = ['lucide', ...names.map((name) => 'lucide-' + name), ...more.flatMap((text) => (typeof text === 'string' ? text.split(/\s+/) : []))]
  return [...new Set(all)].filter(Boolean).join(' ')
}
/** Without a name for screen readers, the icon is only an ornament. */
export function isNamed(props: object): boolean {
  return Object.entries(props).some(([name, value]) => (name.startsWith('aria-') || name === 'role' || name === 'title') && value != null)
}
