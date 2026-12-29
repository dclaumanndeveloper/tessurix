// '5 minutes ago', also in elements that change with the time. The names of the timeago.js package.
import { en_US, zh_CN } from './timeago-languages.js'

export type LocaleFunc = (diff: number, idx: number, totalSec?: number) => [string, string]
export type LocaleMap = Record<string, LocaleFunc>
export type TDate = Date | string | number
export type TimerPool = Record<number, number>
export type Opts = {
  readonly relativeDate?: TDate
  readonly minInterval?: number
}
/** Seconds, minutes, hours, days, weeks and months: how many of one make the next one. */
const steps = [60, 60, 24, 7, 365 / 7 / 12, 12]
const languages: LocaleMap = { en_us: en_US, zh_cn: zh_CN }

export function register(locale: string, func: LocaleFunc): void {
  languages[locale.toLowerCase()] = func
}
const languageOf = (locale?: string) => languages[(locale || 'en_us').toLowerCase()] ?? (languages.en_us as LocaleFunc)

function toDate(input?: TDate): Date {
  if (input instanceof Date) return input
  const text = String(input ?? '')
  if (!Number.isNaN(Number(input)) || /^\d+$/.test(text)) return new Date(Number.parseInt(text, 10))
  // The old way of writing it, that all the browsers read in the time of the place.
  let zone = ''
  const date = text
    .trim()
    .replace(/([+-]\d\d):?(\d\d)$/, (_, hours, minutes) => {
      zone = ` ${hours}${minutes}`
      return ''
    })
    .replace(/\.\d+/, '')
    .replaceAll('-', '/')
    .replace(/(\d)T(\d)/, '$1 $2')
    .replace('Z', ' UTC')
  return new Date(date + zone)
}
const secondsFrom = (date?: TDate, now?: TDate) => (Number(now ? toDate(now) : new Date()) - Number(toDate(date))) / 1000

function write(seconds: number, language: LocaleFunc): string {
  const total = Math.abs(seconds)
  let left = total
  let unit = 0
  while (left >= (steps[unit] as number)) left /= steps[unit++] as number
  left = Math.floor(left)
  // Each unit has two texts: for one and for more. Below 10 seconds it is now.
  const many = left > (unit ? 1 : 9) ? 1 : 0
  return language(left, unit * 2 + many, total)[seconds < 0 ? 1 : 0].replace('%s', String(left))
}
export function format(date: TDate, locale?: string, opts?: Opts): string {
  return write(secondsFrom(date, opts?.relativeDate), languageOf(locale))
}

/** The seconds until the text changes. */
function nextChange(seconds: number): number {
  const total = Math.abs(seconds)
  let left = total
  let size = 1
  for (const step of steps) {
    if (left < step) break
    left /= step
    size *= step
  }
  return Math.ceil(size - (total % size))
}
const attribute = 'timeago-id'
const timers = /* @__PURE__ */ new Set<number>()
const timerOf = (node: HTMLElement) => Number.parseInt(node.getAttribute(attribute) || '0', 10)
const stop = (timer: number) => {
  clearTimeout(timer)
  timers.delete(timer)
}
function run(node: HTMLElement, date: string, language: LocaleFunc, opts: Opts): void {
  stop(timerOf(node))
  const seconds = secondsFrom(date, opts.relativeDate)
  node.textContent = write(seconds, language)
  const time = Math.min(Math.max(nextChange(seconds), opts.minInterval || 1) * 1000, 0x7fffffff)
  const timer = setTimeout(() => run(node, date, language, opts), time) as unknown as number
  timers.add(timer)
  node.setAttribute(attribute, String(timer))
}
/** Without an element, all of them stop. */
export function cancel(node?: HTMLElement): void {
  if (node) stop(timerOf(node))
  else for (const timer of timers) stop(timer)
}
/** Each element has the date in its datetime attribute. */
export function render(nodes: HTMLElement | HTMLElement[] | NodeList, locale?: string, opts?: Opts): HTMLElement[] {
  const list = (nodes instanceof NodeList ? Array.from(nodes) : Array.isArray(nodes) ? nodes : [nodes]) as HTMLElement[]
  for (const node of list) run(node, node.getAttribute('datetime') || '', languageOf(locale), opts ?? {})
  return list
}
