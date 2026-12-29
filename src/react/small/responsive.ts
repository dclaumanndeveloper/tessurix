// What to show in each size of screen: the component and the hook of the react-responsive package.
import { type Context as ContextOf, createContext, type ReactNode, useContext, useEffect, useRef, useSyncExternalStore } from 'react'

type Length = string | number
export interface MediaQueryTypes {
  all?: boolean
  grid?: boolean
  aural?: boolean
  braille?: boolean
  handheld?: boolean
  print?: boolean
  projection?: boolean
  screen?: boolean
  tty?: boolean
  tv?: boolean
  embossed?: boolean
}
export type MediaQueryType = keyof MediaQueryTypes
export interface MediaQueryMatchers {
  aspectRatio?: string
  deviceAspectRatio?: string
  height?: Length
  deviceHeight?: Length
  width?: Length
  deviceWidth?: Length
  color?: boolean
  colorIndex?: boolean
  monochrome?: boolean
  resolution?: Length
  orientation?: 'portrait' | 'landscape'
  scan?: 'progressive' | 'interlace'
  type?: string
}
type Range<K extends string, T> = { [Name in `min${K}` | `max${K}`]?: T }
export type MediaQueryFeatures = Omit<MediaQueryMatchers, 'type'> & Range<'AspectRatio' | 'DeviceAspectRatio', string> & Range<'Height' | 'DeviceHeight' | 'Width' | 'DeviceWidth' | 'Resolution', Length> & Range<'Color' | 'ColorIndex' | 'Monochrome', number>
export type MediaQueryAllQueryable = MediaQueryFeatures & MediaQueryTypes
export type MediaQuerySettings = Partial<MediaQueryAllQueryable & { query?: string }>
type Device = Partial<Omit<MediaQueryMatchers, 'color' | 'colorIndex' | 'monochrome'> & Record<'color' | 'colorIndex' | 'monochrome' | 'grid', boolean | number>>
export interface MediaQueryProps extends MediaQuerySettings {
  /** The screen to think of, instead of the one that is there. */
  device?: Device
  children?: ReactNode | ((matches: boolean) => ReactNode)
  onChange?: (matches: boolean) => void
}
// biome-ignore lint/suspicious/noExplicitAny: with undefined, there is no device.
export const Context: ContextOf<Device | undefined | any> = /* @__PURE__ */ createContext<Device | undefined>(undefined)

const ranges = (name: string) => [`min${name}`, `max${name}`]
/** In the order of the text of the query. */
const names = 'all,grid,aural,braille,handheld,print,projection,screen,tty,tv,embossed'
  .split(',')
  .concat('AspectRatio,DeviceAspectRatio,Height,DeviceHeight,Width,DeviceWidth,Color,ColorIndex,Monochrome,Resolution'.split(',').flatMap(ranges))
  .concat('orientation,scan,aspectRatio,deviceAspectRatio,height,deviceHeight,width,deviceWidth,color,colorIndex,monochrome,resolution'.split(','))
const hyphens = (name: string) => name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())
export function toQuery(settings: Partial<MediaQueryAllQueryable>): string {
  return names
    .flatMap((name) => {
      const value = (settings as Record<string, unknown>)[name]
      if (value == null) return []
      const key = hyphens(name)
      return value === true ? key : value === false ? 'not ' + key : `(${key}: ${typeof value === 'number' ? value + 'px' : value})`
    })
    .join(' and ')
}

// ---------- Without a screen ----------
const scales: Record<string, number> = { em: 16, rem: 16, cm: 96 / 2.54, mm: 9.6 / 2.54, in: 96, pt: 96 / 72, pc: 16, dpcm: 2.54, dppx: 96, x: 96 }
const sizeOf = (value: unknown) => Number.parseFloat(String(value)) * (scales[/[a-z]*$/.exec(String(value))?.[0] ?? ''] ?? 1)
const ratioOf = (value: unknown) => {
  const [a, b = 1] = String(value).split('/').map(Number) as [number, number?]
  return a / b
}
/** Does this device match the query? */
export function matchDevice(query: string, device: Device): boolean {
  const values = Object.fromEntries(Object.entries(device).map(([name, value]) => [hyphens(name), value]))
  return query.split(',').some((part) => {
    const [, word, type = 'all'] = /^\s*(?:(only|not)\s+)?([^\s()]+)?/i.exec(part) ?? []
    const not = word?.toLowerCase() === 'not'
    const sameType = type.toLowerCase() === 'all' || type.toLowerCase() === values.type
    const all = [...part.matchAll(/\(\s*(?:(min|max)-)?([^\s:)]+)\s*(?::\s*([^)]+?))?\s*\)/gi)].every(([, end, name = '', wanted = '']) => {
      const feature = name.toLowerCase()
      const own = values[feature]
      if (!own) return false
      if (/^(orientation|scan)$/.test(feature)) return String(own).toLowerCase() === wanted.toLowerCase()
      const flag = /^(grid|color|color-index|monochrome)$/.test(feature)
      const read = flag ? Number : /ratio$/.test(feature) ? ratioOf : sizeOf
      const [a, b] = [read(own), flag ? Number.parseInt(wanted, 10) || 1 : read(wanted)]
      return end === 'min' ? a >= b : end === 'max' ? a <= b : a === b
    })
    return (sameType && all) !== not
  })
}

const queries = /* @__PURE__ */ new Map<string, MediaQueryList>()
function listOf(query: string): MediaQueryList {
  let list = queries.get(query)
  if (!list) queries.set(query, (list = window.matchMedia(query)))
  return list
}
/** The server, which has no screen, answers false, unless there is a device. */
export function useMediaQuery(settings: MediaQuerySettings, device?: Device, onChange?: (matches: boolean) => void): boolean {
  const around = useContext(Context) as Device | undefined
  const query = settings.query || toQuery(settings)
  if (!query) throw new Error('Invalid or missing MediaQuery!')
  const own = device ?? around
  const still = own ? matchDevice(query, own) : undefined
  const matches = useSyncExternalStore(
    (tell) => {
      if (own) return () => {}
      const list = listOf(query)
      list.addEventListener('change', tell)
      return () => list.removeEventListener('change', tell)
    },
    () => still ?? listOf(query).matches,
    () => still ?? matchDevice(query, {}),
  )
  const before = useRef(matches)
  useEffect(() => {
    if (before.current !== matches) onChange?.(matches)
    before.current = matches
  }, [matches])
  return matches
}
export function MediaQuery({ children, device, onChange, ...settings }: MediaQueryProps): ReactNode {
  const matches = useMediaQuery(settings, device, onChange)
  return typeof children === 'function' ? children(matches) : matches ? children : null
}
export { MediaQuery as default }
