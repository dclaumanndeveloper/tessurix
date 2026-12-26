// The classes of Tailwind in an e-mail: they become styles of each element, in the CSS that the mail programs understand.
import { theme as colors } from './email-theme.js'

/** The options of a tailwind.config, such as { theme: { extend: { colors: { brand: '#0af' } } } }. */
export type TailwindConfig = {
  theme?: Record<string, unknown>
  presets?: readonly unknown[]
  plugins?: readonly unknown[]
  prefix?: string
  darkMode?: unknown
  [name: string]: unknown
}
export interface TailwindOptions {
  config?: TailwindConfig | undefined
  /** CSS of the theme: '@theme { --color-brand: #0af }'. */
  theme?: string | undefined
  /** CSS of the utilities of the project: '@utility card { padding: 8px }'. */
  utility?: string | undefined
}
export type StyleValues = Record<string, string | number | boolean | null | undefined>
export interface ResolvedTailwind {
  style: StyleValues
  /** The classes that stay, because a style cannot say hover: or sm:. */
  className: string | undefined
  /** The properties that each class that stays changes. */
  classProperties: Record<string, string[]>
}

interface Declaration {
  name: string
  value: string
  important: boolean
}
interface Rule {
  /** @media (…) or a selector. */
  head: string
  body: (Rule | Declaration)[]
}
const isRule = (item: Rule | Declaration): item is Rule => 'head' in item
/** The rules of a CSS that Tailwind wrote. */
function parseCss(css: string): Rule[] {
  const top: Rule = { head: '', body: [] }
  const open = [top]
  let text = ''
  const say = () => {
    const at = text.indexOf(':')
    const last = open.at(-1) as Rule
    if (at > 0 && !/^\s*@/.test(text)) {
      const value = text.slice(at + 1).trim()
      const important = /\s*!important$/.test(value)
      last.body.push({ name: text.slice(0, at).trim(), value: important ? value.replace(/\s*!important$/, '') : value, important })
    } else if (text.trim()) last.body.push({ head: text.trim(), body: [] })
    text = ''
  }
  let depth = 0
  for (const [part] of css.matchAll(/\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\\.|[{};()]|[^\\"'/{};()]+|\//g)) {
    if (part.startsWith('/*')) continue
    if (part === '(') depth++
    if (part === ')') depth--
    if (depth || !/^[{};]$/.test(part)) text += part
    else if (part === ';') say()
    else if (part === '{') {
      const rule: Rule = { head: text.trim(), body: [] }
      ;(open.at(-1) as Rule).body.push(rule)
      open.push(rule)
      text = ''
    } else {
      say()
      if (open.length > 1) open.pop()
    }
  }
  return top.body.filter(isRule)
}

interface Call {
  name: string
  args: Value[]
}
/** A word, one of , / * or a space, and the calls such as calc(…). */
type Value = string | Call
const isCall = (value: Value | undefined): value is Call => typeof value === 'object'
/** Without the spaces that change nothing. */
function tidy(values: Value[]): Value[] {
  const mark = (value: Value | undefined) => value === undefined || value === ',' || value === '/' || value === '*'
  const out: Value[] = []
  values.forEach((value, i) => {
    if (value !== ' ' || (!mark(out.at(-1)) && out.at(-1) !== ' ' && !mark(values.slice(i).find((next) => next !== ' ')))) out.push(value)
  })
  return out
}
function parseValue(text: string): Value[] {
  const stack: Call[] = [{ name: '', args: [] }]
  for (const [part, name] of text.matchAll(/url\(\s*[^"')\s][^)]*\)|([\w-]*)\(|\)|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\s+|[,/*]|(?:[^\s,/*()"'\\]|\\.)+/g)) {
    const last = stack.at(-1) as Call
    if (name !== undefined) {
      const call = { name, args: [] }
      last.args.push(call)
      stack.push(call)
    } else if (part === ')') {
      last.args = tidy(last.args)
      if (stack.length > 1) stack.pop()
    } else last.args.push(part.trim() ? part : ' ')
  }
  return tidy((stack[0] as Call).args)
}
const print = (values: readonly Value[]): string => values.map((value) => (isCall(value) ? value.name + '(' + print(value.args) + ')' : value)).join('')

/** Puts the values in the place of var(…). What nothing says stays, or gives its place to the text after the comma. */
function fill(values: Value[], find: (name: string) => string | undefined, seen: readonly string[] = []): Value[] {
  return tidy(
    values.flatMap((value) => {
      if (!isCall(value)) return [value]
      if (value.name !== 'var') return [{ name: value.name, args: fill(value.args, find, seen) }]
      const [first] = value.args
      const name = typeof first === 'string' ? first : ''
      const found = seen.includes(name) ? undefined : find(name)
      if (found !== undefined) return fill(parseValue(found), find, [...seen, name])
      if (value.args[1] === ',') return fill(value.args.slice(2), find, seen)
      return [value]
    }),
  )
}

const amount = (value: Value | undefined) => {
  const [, size, unit = ''] = (typeof value === 'string' && /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|[a-z]+)?$/i.exec(value)) || []
  return size === undefined ? undefined : { size: Number(size), unit }
}
/** calc(0.25rem * 4) is 1rem. The mail programs do not know calc(). */
function solve(values: Value[]): Value[] {
  return values.flatMap((value) => {
    if (!isCall(value)) return [value]
    const args = solve(value.args)
    if (value.name !== 'calc') return [{ name: value.name, args }]
    for (let i = 1; i < args.length; i++) {
      const sign = args[i]
      const left = amount(args[i - 1])
      const right = amount(args[i + 1])
      if ((sign !== '*' && sign !== '/') || !left || !right) continue
      const { unit } = left.unit ? left : right
      const same = left.unit === right.unit && left.unit !== ''
      if (left.unit && right.unit && !same) continue
      if (sign === '/' && !left.unit && right.unit) continue
      args.splice(i - 1, 3, String(sign === '*' ? left.size * right.size : right.size === 0 ? 0 : left.size / right.size) + (same && sign === '/' ? '' : unit))
      i -= 1
    }
    return args.length === 1 ? args : [{ name: 'calc', args }]
  })
}

const rgb = (r: number, g: number, b: number, alpha = 1): Call => ({ name: 'rgb', args: [r, g, b].flatMap((value, i) => [...(i ? [','] : []), value.toFixed(0)]).concat(alpha === 1 ? [] : [',', String(alpha)]) })
const numbers = ({ args }: Call) => args.flatMap((value) => amount(value) ?? [])
function oklch(l: number, c: number, h: number, alpha?: number): Call {
  const a = c * Math.cos((h / 180) * Math.PI)
  const b = c * Math.sin((h / 180) * Math.PI)
  const long = (l + 0.3963377773761749 * a + 0.2158037573099136 * b) ** 3
  const middle = (l - 0.1055613458156586 * a - 0.0638541728258133 * b) ** 3
  const short = (l - 0.0894841775298119 * a - 1.2914855480194092 * b) ** 3
  const [red, green, blue] = [
    4.076741636075958 * long - 3.307711539258063 * middle + 0.2309699031821043 * short,
    -1.2684379732850315 * long + 2.609757349287688 * middle - 0.341319376002657 * short,
    -0.0041960761386756 * long - 0.7034186179359362 * middle + 1.7076146940746117 * short,
  ].map((value) => {
    const size = Math.abs(value)
    const light = size > 0.0031308 ? Math.sign(value) * (1.055 * size ** (1 / 2.4) - 0.055) : value * 12.92
    return Math.min(Math.max(255 * light, 0), 255)
  }) as [number, number, number]
  return rgb(red, green, blue, alpha)
}
/** The colors of today in the rgb(1,2,3) of always. */
function paint(values: Value[]): Value[] {
  return values.map((value) => {
    if (!isCall(value)) {
      const hex = /^#(?:([\da-f]{3,4})|([\da-f]{6}|[\da-f]{8}))$/i.exec(value)
      if (!hex) return value
      const long = hex[2] ?? [...(hex[1] ?? '')].map((digit) => digit + digit).join('')
      const [r = 0, g = 0, b = 0, alpha = 255] = (long.match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16))
      return rgb(r, g, b, alpha / 255)
    }
    const args = paint(value.args)
    const call = { name: value.name, args }
    const parts = numbers(call)
    const share = (i: number) => {
      const part = parts[i]
      return part && (part.unit === '%' ? part.size / 100 : part.size)
    }
    if (value.name === 'oklch' && parts.length >= 3) return oklch(share(0) as number, parts[1]?.size as number, parts[2]?.size as number, share(3))
    if (/^rgba?$/.test(value.name) && parts.length >= 3) {
      const [r, g, b] = parts.slice(0, 3).map(({ size, unit }) => (unit === '%' ? (size * 255) / 100 : size)) as [number, number, number]
      return rgb(r, g, b, share(3))
    }
    const color = args.find(isCall)
    if (color?.name !== 'rgb') return call
    const [r, g, b, alpha] = numbers(color).map(({ size }) => size) as [number, number, number, number | undefined]
    // color-mix(in oklab, color 50%, transparent)
    const at = args.indexOf(color)
    const mixed = amount(args[at + 2])
    if (value.name === 'color-mix' && args.at(-1) === 'transparent' && mixed?.unit === '%') return rgb(r, g, b, ((alpha ?? 1) * mixed.size) / 100)
    // oklab(from color l a b / 50%)
    if (value.name === 'oklab' && /^from (.+) l a b\/[\d.]+%$/.test(print(args))) return rgb(r, g, b, (share(parts.length - 1) as number))
    return call
  })
}

const sides: Record<string, [string, string]> = {
  'padding-inline': ['padding-left', 'padding-right'],
  'padding-block': ['padding-top', 'padding-bottom'],
  'margin-inline': ['margin-left', 'margin-right'],
  'margin-block': ['margin-top', 'margin-bottom'],
}
/** The declarations as every mail program reads them. */
function plain(declaration: Declaration, find: (name: string) => string | undefined): Declaration[] {
  const { name, important } = declaration
  const filled = fill(parseValue(declaration.value), find)
  const round = /^border-(?:[a-z]+-){0,2}radius$/.test(name) && /^calc\(infinity\*1px\)$/i.test(print(filled))
  const values = round ? ['9999px'] : paint(solve(filled))
  const pair = sides[name]
  if (!pair) return [{ name, value: print(values), important }]
  const two = values.filter((value) => value !== ' ')
  const [start, end] = two.length === 2 ? two.map((value) => print([value])) : [print(values), print(values)]
  return [
    { name: pair[1], value: end as string, important },
    { name: pair[0], value: start as string, important },
  ]
}

const digits = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const marks: Record<string, string> = { '+': 'plus', '%': 'pc', '!': 'imprtnt', '>': 'gt', '<': 'lt', '=': 'eq', '[': '', ']': '', '(': '', ')': '' }
/** Gmail does not accept sm:p-4 as the name of a class. */
const nameOf = (name: string) => name.replace(/[+%!><=[\]()]/g, (mark) => marks[mark] ?? '').replace(/^\d/, (digit) => digits[Number(digit)] ?? '').replace(/[^\w-]/g, '_')
const unescaped = (name: string) => name.replace(/\\(?:([\da-f]{1,6})\s?|(.))/gi, (_all, code: string | undefined, mark: string | undefined) => (code ? String.fromCodePoint(Number.parseInt(code, 16)) : (mark ?? '')))
const className = /\.((?:[\w-]|\\[\da-f]{1,6}\s?|\\.|[^\0-\x7f])+)/gi

interface Late {
  around: string[]
  selector: string
  declarations: Declaration[]
}
/** Rules inside of rules become rules with everything that was around them. */
function flat(rule: Rule, selector: string, around: string[]): Late[] {
  const out: Late[] = []
  let declarations: Declaration[] = []
  const say = () => {
    if (declarations.length) out.push({ around, selector, declarations })
    declarations = []
  }
  for (const item of rule.body) {
    if (!isRule(item)) {
      declarations.push(item)
      continue
    }
    say()
    if (item.head.startsWith('@')) out.push(...flat(item, selector, [...around, item.head]))
    else out.push(...flat(item, item.head.replaceAll('&', selector), around))
  }
  say()
  return out
}
/** Two @media one inside the other are one with "and", when that means the same. */
function joined(heads: string[]): string[] {
  const out: string[] = []
  for (const head of heads) {
    const inner = /^@media\s+(.+)$/i.exec(head)?.[1]
    const outer = /^@media\s+(.+)$/i.exec(out.at(-1) ?? '')?.[1]
    const simple = (text: string | undefined): text is string => !!text && !/,|\b(not|or)\b/i.test(text)
    const kind = (text: string) => /^\s*(only\s+)?[a-z]/i.test(text)
    if (simple(inner) && simple(outer) && !(kind(inner) && kind(outer))) out[out.length - 1] = '@media ' + (kind(inner) ? inner + ' and ' + outer : outer + ' and ' + inner)
    else out.push(head)
  }
  return out
}
/** (width >= 40rem) is min-width: 40rem, which Gmail and Outlook understand. */
const older = (head: string) =>
  head
    .replace(/\(\s*(width|height)\s*([<>])=?\s*([^()<>]+?)\s*\)/g, (_all, name: string, sign: string, size: string) => '(' + (sign === '>' ? 'min-' : 'max-') + name + ':' + size + ')')
    .replace(/\s*([:,])\s*/g, '$1')
    .replace(/\(\s+|\s+\)/g, (part) => part.trim())

interface Compiler {
  build(candidates: string[]): string
}
type Loaded = { path: string; base: string }
type Compile = (css: string, options: { loadModule: (path: string, base: string) => Promise<Loaded & { module: unknown }>; loadStylesheet: (path: string, base: string) => Promise<Loaded & { content: string }>; polyfills: number }) => Promise<Compiler>
/** Only the projects that use <Tailwind> need the package. */
async function tailwind(): Promise<Compile> {
  // biome-ignore lint/suspicious/noTsIgnore: the package is there only in some projects.
  // @ts-ignore
  const { compile } = await import('tailwindcss')
  return compile as unknown as Compile
}
interface Rules {
  now: Declaration[]
  late: Late[]
}
/** The styles of the classes that this configuration has. */
export interface Styler {
  /** Every class of the e-mail, before asking for its styles. */
  add(classes: readonly string[]): void
  /** The styles of an element, and the classes that stay in it. */
  resolve(classes: string): ResolvedTailwind
  /** The CSS of the classes that stayed, for the head of the e-mail. */
  css(classes: readonly string[]): string
}
const camel = (name: string) => (name.startsWith('--') ? name : name.replace(/^-ms-/, 'ms-').replace(/-(\w)/g, (_all, letter: string) => letter.toUpperCase()))
function styler(compiler: Compiler): Styler {
  const known = new Set<string>()
  const initial = new Map<string, string>()
  const shared = new Map<string, string>()
  const rules = new Map<string, Rules>()
  let ready = new Map<string, ResolvedTailwind>()
  /** What an at-rule holds counts, except in @layer properties, which is for old browsers. */
  function read(list: (Rule | Declaration)[], around: string[]): void {
    for (const rule of list) {
      if (!isRule(rule)) continue
      const { head, body } = rule
      if (/^@property\s/.test(head)) {
        const value = body.find((item): item is Declaration => !isRule(item) && item.name === 'initial-value')?.value
        if (value !== undefined) initial.set(head.slice(9).trim(), value)
      } else if (/^@layer\s+properties\b/.test(head) || /^@(keyframes|font-face)\b/.test(head)) continue
      else if (head.startsWith('@')) read(body, /^@(media|supports)\b/i.test(head) ? [...around, head] : around)
      else if (/(^|,)\s*:(root|host)\b/.test(head)) for (const item of body) !isRule(item) && shared.set(item.name, item.value)
      else keep(rule, around)
    }
  }
  function keep(rule: Rule, around: string[]): void {
    const names = [...rule.head.matchAll(className)].map(([, name = '']) => unescaped(name))
    const pseudo = /(^|[^\\]):/.test(rule.head)
    const now = pseudo || around.length ? [] : rule.body.filter((item): item is Declaration => !isRule(item))
    const late = flat({ head: '', body: now.length ? rule.body.filter(isRule) : rule.body }, rule.head, around)
    for (const name of new Set(names)) {
      if (!known.has(name)) continue
      const found = rules.get(name) ?? { now: [], late: [] }
      rules.set(name, found)
      found.now.push(...now)
      found.late.push(...late)
    }
  }
  return {
    add(classes) {
      const fresh = classes.filter((name) => name && !known.has(name))
      if (!fresh.length) return
      for (const name of fresh) known.add(name)
      rules.clear()
      ready = new Map()
      read(parseCss(compiler.build([...known])), [])
    },
    resolve(classes) {
      const found = ready.get(classes)
      if (found) return found
      const names = classes.trim().split(/\s+/)
      const mine = names.flatMap((name) => rules.get(name)?.now ?? [])
      const local = new Map(mine.filter(({ name }) => name.startsWith('--')).map(({ name, value }) => [name, value]))
      const style: StyleValues = {}
      for (const declaration of mine) {
        if (declaration.name.startsWith('--')) continue
        for (const { name, value, important } of plain(declaration, (name) => {
          const said = local.get(name)
          return (said === 'initial' ? undefined : said) ?? shared.get(name) ?? initial.get(name)
        }))
          style[camel(name)] = value + (important ? '!important' : '')
      }
      const classProperties: Record<string, string[]> = Object.create(null)
      const stay = names.flatMap((name) => {
        const rule = rules.get(name)
        if (!rule?.late.length) return rule ? [] : [name]
        classProperties[nameOf(name)] = rule.late.flatMap(({ declarations }) => declarations.map((item) => item.name))
        return [nameOf(name)]
      })
      const made = { style, className: stay.length ? stay.join(' ') : undefined, classProperties }
      ready.set(classes, made)
      return made
    },
    css(classes) {
      const asked = new Set(classes)
      let text = ''
      const said = new Set<Late>()
      for (const [name, { late }] of rules) {
        if (!asked.has(name)) continue
        for (const part of late) {
          if (said.has(part)) continue
          said.add(part)
          const { around, selector, declarations } = part
          const local = new Map(declarations.filter((item) => item.name.startsWith('--')).map((item) => [item.name, item.value]))
          const body = declarations
            .filter((item) => !item.name.startsWith('--tw-'))
            .flatMap((item) => plain(item, (name) => local.get(name) ?? shared.get(name) ?? initial.get(name)))
            .map((item) => item.name + ':' + item.value + '!important')
          if (!body.length) continue
          const heads = joined(around).map(older)
          const place = selector.replace(className, (_all, name: string) => '.' + nameOf(unescaped(name))).replace(/\s*([,>~])\s*/g, '$1')
          // Outlook.com stops reading at two closing braces together.
          text += heads.map((head) => head + '{').join('') + place + '{' + body.join(';') + '}' + ' }'.repeat(heads.length)
        }
      }
      return text
    },
  }
}

const stylers = new Map<string, Promise<Styler>>()
/** The same options give the same styles, so what one e-mail compiled serves the next ones. */
export function tailwindStyles({ config = {}, theme, utility }: TailwindOptions = {}): Promise<Styler> {
  const key = JSON.stringify([config, theme, utility], (_key, value) => (typeof value === 'function' ? String(value) : value))
  const found = stylers.get(key)
  if (found) return found
  const made = tailwind().then(async (compile) => {
    const sheets: Record<string, string> = { 'tailwindcss/theme.css': colors, 'tailwindcss/utilities.css': '@tailwind utilities;', 'email/theme.css': theme ?? '', 'email/utilities.css': utility ?? '' }
    const lines = [
      '@layer theme, base, components, utilities;',
      '@import "tailwindcss/theme.css" layer(theme);',
      '@import "tailwindcss/utilities.css" layer(utilities);',
      theme && '@import "email/theme.css" layer(theme);',
      utility && '@import "email/utilities.css" layer(utilities);',
      '@config "email";',
    ]
    return styler(
      await compile(lines.filter(Boolean).join('\n'), {
        loadModule: async (path, base) => ({ path, base, module: config }),
        loadStylesheet: async (path, base) => {
          const content = sheets[path]
          if (content === undefined) throw Error('The theme of an e-mail can only import tailwindcss: ' + path)
          return { path, base, content }
        },
        // Without the copies for old browsers: the values become plain here.
        polyfills: 0,
      }),
    )
  })
  stylers.set(key, made)
  // A wrong theme is not kept.
  made.catch(() => stylers.delete(key))
  return made
}

const steps = (names: string, sizes: string) => {
  const values = sizes.split(' ')
  return Object.fromEntries(names.split(' ').map((name, i) => [name, values[i] + 'px']))
}
const scale = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96]
const lines: [string, number, string][] = [['xs', 12, '16px'], ['sm', 14, '20px'], ['base', 16, '24px'], ['lg', 18, '28px'], ['xl', 20, '28px'], ['2xl', 24, '32px'], ['3xl', 30, '36px'], ['4xl', 36, '36px'], ['5xl', 48, '1'], ['6xl', 60, '1'], ['7xl', 72, '1'], ['8xl', 96, '1'], ['9xl', 144, '1']]
/** Sizes in pixels: some mail programs do not know rem. */
export const pixelBasedPreset: TailwindConfig = {
  theme: {
    extend: {
      fontSize: Object.fromEntries(lines.map(([name, size, lineHeight]) => [name, [size + 'px', { lineHeight }]])),
      spacing: { DEFAULT: '4px', px: '1px', ...Object.fromEntries(scale.map((step) => [step, step ? step * 4 + 'px' : '0'])) },
      borderRadius: steps('DEFAULT xs sm md lg xl 2xl 3xl 4xl', '4 2 4 6 8 12 16 24 32'),
      maxWidth: steps('3xs 2xs xs sm md lg xl 2xl 3xl 4xl 5xl 6xl 7xl', '256 288 320 384 448 512 576 672 768 896 1024 1152 1280'),
    },
  },
}
