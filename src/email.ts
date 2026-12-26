/**
 * E-mails in TSX: the elements that the mail programs accept, the classes of Tailwind as styles, Markdown, and the HTML and the
 * text to send. The names are the ones of React Email.
 */
import { markdown } from './email-markdown.js'
import { type ResolvedTailwind, type StyleValues, type TailwindConfig, tailwindStyles } from './email-styles.js'
import { type PlainTextOptions, toPlainText } from './email-text.js'
import { type Child, type h, type Style, styleText } from './runtime.js'

export { pixelBasedPreset, type ResolvedTailwind, type StyleValues, type TailwindConfig, type TailwindOptions, tailwindStyles } from './email-styles.js'
export { type FormatOptions, type Formatter, type PlainTextOptions, plainTextSelectors, type SelectorDefinition, toPlainText } from './email-text.js'

// biome-ignore lint/suspicious/noExplicitAny: each element has its own attributes.
type Props = Record<string, any>
/** Makes an element, as createElement does. Without a tag, only what is inside. */
export type Make<T> = (tag: string | undefined, props: Props, ...children: unknown[]) => T

const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)
/** 10, '10px', '1em' and '5%' in pixels. */
function pixels(value: unknown): number | undefined {
  if (typeof value !== 'string') return number(value)
  const [, size, unit] = /^\s*([\d.]+)(px|pt|em|rem|%)\s*$/.exec(value) ?? []
  if (!size) return /^\s*[+-]?(0+(\.0+)?|\.0+)\s*$/.test(value) ? 0 : undefined
  return Number.parseFloat(size) * (unit === 'pt' ? 4 / 3 : unit === 'px' ? 1 : unit === '%' ? 6 : 16)
}
/** The four sides of '10px 20px'. */
function sidesOf(value: unknown): unknown[] {
  if (typeof value === 'number') return [value, value, value, value]
  const parts = typeof value === 'string' ? (value.trim().match(/(?:[^\s()]|\((?:[^()]|\([^()]*\))*\))+/g) ?? []) : []
  const [top, right = top, bottom = top, left = right] = parts
  return parts.length > 4 ? [] : [top, right, bottom, left]
}
const directions = ['Top', 'Right', 'Bottom', 'Left']
/** padding and paddingTop, in the order that they were written. */
function around(name: 'padding' | 'margin', style: StyleValues): unknown[] {
  let sides: unknown[] = []
  for (const [key, value] of Object.entries(style)) {
    if (key === name) sides = sidesOf(value)
    const at = directions.findIndex((side) => key === name + side)
    if (at >= 0) sides[at] = value
  }
  return sides
}
/** The Outlook of Windows ignores the padding of a link: spaces of at most five times the width take its place. */
function spaces(width: number): [number, number] {
  const count = Math.max(0, Math.ceil(width / 10))
  return width ? [width / count / 2, count] : [0, 0]
}
const points = (size: number | undefined) => size && (size * 3) / 4
const length = /^auto$|^-?(\d+(\.\d*)?|\.\d+)(px|em|rem|%|vh|vw|vmin|vmax|svh|svw|lvh|lvw|dvh|dvw|in|cm|mm|pt|pc|q|ex|ch|cap|ic|lh|rlh|vi|vb|cqw|cqh|cqi|cqb|cqmin|cqmax)?$/
/** m, mx, my, mt, mr, mb and ml of a title. */
function margins(props: Props): StyleValues {
  const style: StyleValues = {}
  for (const [name, sides] of Object.entries({ m: [''], mx: ['Left', 'Right'], my: ['Top', 'Bottom'], mt: ['Top'], mr: ['Right'], mb: ['Bottom'], ml: ['Left'] })) {
    if (props[name] === undefined) continue
    const parts = String(props[name]).trim().split(/\s+/)
    if (parts.length > (name === 'm' ? 4 : 1) || !parts.every((part) => length.test(part))) continue
    for (const side of sides) style['margin' + side] = parts.map((part) => (/\d\.?$/.test(part) ? part + 'px' : part)).join(' ')
  }
  return style
}
const outside = /^(margin|padding)(Top|Bottom|Right|Left|Inline|Block|BlockStart|BlockEnd|InlineStart|InlineEnd)?$/
const table = { border: 0, cellPadding: '0', cellSpacing: '0', role: 'presentation' }
const blanks = '\u00a0\u200c\u200b\u200d\ufeff'
const longest = 200
/** The padding goes to the cell, where every mail program reads it. */
function divided(style: StyleValues = {}): [StyleValues, StyleValues] {
  const entries = Object.entries(style)
  return [Object.fromEntries(entries.filter(([name]) => !name.startsWith('padding'))), Object.fromEntries(entries.filter(([name]) => name.startsWith('padding')))]
}
/** The classes that only change the padding go with it. */
export function dividedClasses(props: Props, { style, className, classProperties }: ResolvedTailwind): Props {
  const names = className?.split(' ') ?? []
  const inner = (name: string) => !!classProperties[name]?.length && !!classProperties[name]?.every((property) => property.startsWith('padding'))
  const text = (list: string[]) => list.filter(Boolean).join(' ') || undefined
  return { ...props, style, className: text(names.filter((name) => !inner(name))), tdClassName: text([props.tdClassName ?? '', ...names.filter(inner)]) }
}
const styleOfMarkdown: Record<string, StyleValues> = (() => {
  const title = (fontSize: string) => ({ fontWeight: '500', paddingTop: 20, fontSize })
  const code = { color: '#212529', fontSize: '87.5%', display: 'inline', background: ' #f8f8f8', fontFamily: 'SFMono-Regular,Menlo,Monaco,Consolas,monospace' }
  return {
    h1: title('2.5rem'), h2: title('2rem'), h3: title('1.75rem'), h4: title('1.5rem'), h5: title('1.25rem'), h6: title('1rem'),
    blockQuote: { background: '#f9f9f9', borderLeft: '10px solid #ccc', margin: '1.5em 10px', padding: '1em 10px' },
    bold: { fontWeight: 'bold' },
    italic: { fontStyle: 'italic' },
    link: { color: '#007bff', textDecoration: 'underline', backgroundColor: 'transparent' },
    codeBlock: { ...code, display: 'block', paddingTop: 10, paddingRight: 10, paddingLeft: 10, paddingBottom: 1, marginBottom: 20, wordWrap: 'break-word' },
    codeInline: { ...code, wordWrap: 'break-word' },
  }
})()
export type MarkdownElement = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'blockQuote' | 'bold' | 'italic' | 'link' | 'codeBlock' | 'codeInline' | 'p' | 'li' | 'ul' | 'ol' | 'image' | 'br' | 'hr' | 'table' | 'thead' | 'tbody' | 'th' | 'td' | 'tr' | 'strikethrough'
export type FallbackFont = 'Arial' | 'Helvetica' | 'Verdana' | 'Georgia' | 'Times New Roman' | 'serif' | 'sans-serif' | 'monospace' | 'cursive' | 'fantasy'
export interface FontProps {
  /** One font. The others go in fallbackFontFamily. */
  fontFamily: string
  fallbackFontFamily: FallbackFont | FallbackFont[]
  webFont?: { url: string; format: 'woff' | 'woff2' | 'truetype' | 'opentype' | 'embedded-opentype' | 'svg' } | undefined
  fontStyle?: string | undefined
  fontWeight?: string | number | undefined
}

/** The elements, for the signals of Tessurix and for React. */
export function emailElements<T>(make: Make<T>) {
  const raw = (html: string) => make('span', { dangerouslySetInnerHTML: { __html: html } })
  const mso = (html: string) => raw('<!--[if mso]>' + html + '<![endif]-->')
  const box = (style: Props, cell: Props, children: unknown) => make('tbody', {}, make('tr', style, make('td', cell, children)))
  const renderWhiteSpace = (text: string) => (text.length >= longest ? null : make('div', {}, blanks.repeat(longest - text.length)))
  return {
    renderWhiteSpace,
    Html: ({ children, lang = 'en', dir = 'ltr', ...props }: Props) => make('html', { ...props, dir, lang }, children),
    Head: ({ children, ...props }: Props) => make('head', props, make('meta', { content: 'text/html; charset=UTF-8', httpEquiv: 'Content-Type' }), make('meta', { name: 'x-apple-disable-message-reformatting' }), children),
    Font: ({ fontFamily, fallbackFontFamily, webFont, fontStyle = 'normal', fontWeight = 400 }: FontProps) => {
      const others = [fallbackFontFamily].flat()
      const src = webFont ? `src: url(${webFont.url}) format('${webFont.format}');` : ''
      return make('style', {
        dangerouslySetInnerHTML: {
          __html: `
    @font-face {
      font-family: '${fontFamily}';
      font-style: ${fontStyle};
      font-weight: ${fontWeight};
      mso-font-alt: '${others[0]}';
      ${src}
    }

    * {
      font-family: '${fontFamily}', ${others.join(', ')};
    }
  `,
        },
      })
    },
    Body: ({ children, style, ...props }: Props) => {
      const { dir = 'ltr', lang = 'en' } = props
      const own: StyleValues = { background: style?.background, backgroundColor: style?.backgroundColor }
      for (const [name, value] of Object.entries(style ?? {})) if (outside.test(name) && value !== undefined) own[name] = 0
      const { border, cellPadding, cellSpacing, role } = table
      return make('body', { ...props, dir, lang, style: own }, make('table', { border, width: '100%', cellPadding, cellSpacing, role, align: 'center' }, box({}, { dir, lang, style }, children)))
    },
    Container: ({ children, style, tdClassName, ...props }: Props) => {
      const [own, cell] = divided(style)
      return make('table', { align: 'center', width: '100%', ...props, ...table, style: { maxWidth: '37.5em', ...own } }, box({ style: { width: '100%' } }, { className: tdClassName, style: cell }, children))
    },
    Section: ({ children, style, tdClassName, ...props }: Props) => {
      const [own, cell] = divided(style)
      return make('table', { align: 'center', width: '100%', ...table, ...props, style: own }, box({}, { className: tdClassName, style: cell }, children))
    },
    Row: ({ children, style, ...props }: Props) => make('table', { align: 'center', width: '100%', ...table, ...props, style }, make('tbody', { style: { width: '100%' } }, make('tr', { style: { width: '100%' } }, children))),
    Column: ({ children, style, ...props }: Props) => make('td', { ...props, 'data-id': '__react-email-column', style }, children),
    Text: ({ children, style = {}, ...props }: Props) => {
      const [top, right, bottom, left] = around('margin', { ...(style.marginTop === undefined && { marginTop: '16px' }), ...(style.marginBottom === undefined && { marginBottom: '16px' }), ...style })
      return make('p', { ...props, style: { fontSize: '14px', lineHeight: '24px', ...style, marginTop: top, marginRight: right, marginBottom: bottom, marginLeft: left } }, children)
    },
    Heading: ({ as = 'h1', children, style, m, mx, my, mt, mr, mb, ml, ...props }: Props) => make(as, { ...props, style: { ...margins({ m, mx, my, mt, mr, mb, ml }), ...style } }, children),
    Link: ({ target = '_blank', children, style, ...props }: Props) => make('a', { ...props, style: { color: '#067df7', textDecorationLine: 'none', ...style }, target }, children),
    Img: ({ alt, src, width, height, style, ...props }: Props) => make('img', { ...props, alt: alt ?? '', height, src, style: { display: 'block', outline: 'none', border: 'none', textDecoration: 'none', ...style }, width }),
    Hr: ({ style, ...props }: Props) => make('hr', { ...props, style: { width: '100%', border: 'none', ...(style?.borderColor === undefined && { borderColor: 'transparent' }), borderTop: '1px solid #eaeaea', ...style } }),
    CodeInline: ({ children, ...props }: Props) => make('code', props, children),
    Button: ({ children, style = {}, target = '_blank', ...props }: Props) => {
      const [top, right, bottom, left] = around('padding', style).map(pixels) as (number | undefined)[]
      const sides = Object.fromEntries([top, right, bottom, left].flatMap((size, i) => (size === undefined ? [] : [['padding' + directions[i], size]])))
      const [before, countBefore] = spaces(left ?? 0)
      const [after, countAfter] = spaces(right ?? 0)
      return make(
        'a',
        { ...props, style: { lineHeight: '100%', textDecoration: 'none', display: 'inline-block', maxWidth: '100%', msoPaddingAlt: '0px', ...style, ...sides }, target },
        mso(`<i style="mso-font-width:${before * 100}%;mso-text-raise:${points((top ?? 0) + (bottom ?? 0))}px" hidden>${'&#8202;'.repeat(countBefore)}</i>`),
        make('span', { style: { maxWidth: '100%', display: 'inline-block', lineHeight: '120%', msoPaddingAlt: '0px', msoTextRaise: points(bottom) } }, children),
        mso(`<i style="mso-font-width:${after * 100}%" hidden>${'&#8202;'.repeat(countAfter)}&#8203;</i>`),
      )
    },
    Preview: ({ children = '', useTitleTag = true, style, ...props }: Props) => {
      const text = [children].flat(9).join('').slice(0, longest)
      const hidden = { ...style, display: 'none', overflow: 'hidden', lineHeight: '1px', opacity: 0, maxHeight: 0, maxWidth: 0 }
      return make(undefined, {}, useTitleTag ? make('title', {}, text) : null, make('div', { ...props, style: hidden, 'data-skip-in-text': true }, text, renderWhiteSpace(text)))
    },
    Markdown: ({ children, markdownContainerStyles, markdownCustomStyles, ...props }: Props) => {
      const all: Record<string, StyleValues> = { ...styleOfMarkdown, ...markdownCustomStyles }
      const style = (name: string) => {
        const text = styleText(all[name]).replaceAll('"', "'")
        return text && ' style="' + text + '"'
      }
      return make('div', { ...props, dangerouslySetInnerHTML: { __html: markdown([children].flat(9).join(''), style) }, 'data-id': 'react-email-markdown', style: markdownContainerStyles })
    },
  }
}

const doctype = '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">'
export interface RenderOptions {
  /** One element in each line, to read. */
  pretty?: boolean | undefined
  /** The text of the e-mail in place of the HTML. */
  plainText?: boolean | undefined
  htmlToTextOptions?: PlainTextOptions | undefined
}
/** What render() gives for an HTML. */
export function finished(html: string, { pretty: lines, plainText, htmlToTextOptions }: RenderOptions = {}): string {
  if (plainText) return toPlainText(html, htmlToTextOptions)
  const document = doctype + html.replace(/<!DOCTYPE.*?>/, '')
  return lines ? pretty(document) : document
}
const line = /^(html|head|body|title|meta|link|style|table|thead|tbody|tfoot|tr|td|th|div|p|h[1-6]|ul|ol|li|section|article|header|footer|main|nav|aside|form|center|blockquote|pre|hr)$/
const alone = /^(meta|link|hr|img|br|input|col|wbr)$/
/** One element in each line, without spaces where they would show. */
export function pretty(html: string): string {
  const lines: string[] = []
  let depth = 0
  let text = ''
  /** The element that has only text since it began. */
  let short = false
  const put = (part: string) => lines.push('  '.repeat(depth) + part)
  const flush = () => {
    if (text.trim()) put(text.trim())
    text = ''
  }
  for (const [part, closing, open] of html.matchAll(/<!--[\s\S]*?-->|<![^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+|</g)) {
    const name = (closing ?? open ?? '').toLowerCase()
    if (part.startsWith('<!') && !part.startsWith('<!--')) {
      flush()
      put(part)
    } else if (!line.test(name)) text += part
    else if (closing) {
      depth = Math.max(0, depth - 1)
      if (short) lines[lines.length - 1] += (/^(pre|style)$/.test(name) ? text : text.trim()) + part
      else {
        depth++
        flush()
        depth--
        put(part)
      }
      text = ''
      short = false
    } else {
      flush()
      put(part)
      short = !alone.test(name)
      if (short) depth++
    }
  }
  flush()
  return lines.join('\n') + '\n'
}

const marker = Symbol.for('tessurix.element')
type View = (props: Props) => Element
/** An element of the renderer of the server, or one of this module, which also has html, head and the others of a document. */
interface Element {
  tag?: string | undefined
  attrs: Props
  items: unknown[]
  fragment?: boolean
  /** The component that made it, to make it again with the styles of its classes. */
  made?: { view: View; props: Props; resolve: typeof dividedClasses | undefined }
}
const own: Make<Element> = (tag, attrs, ...items) => ({ [marker]: true, tag, attrs, items, fragment: tag === undefined })
const isElement = (value: unknown): value is Element => typeof value === 'object' && value !== null && marker in value
const binding = (value: unknown): value is { get(): unknown } => typeof (value as { subscribe?: unknown } | null)?.subscribe === 'function'
const read = (value: unknown) => (binding(value) ? value.get() : value)
/** 'color: red' as { color: 'red' }. */
function objectOf(style: unknown): StyleValues | undefined {
  const value = read(style)
  if (typeof value !== 'string') return value as StyleValues | undefined
  const parts = value.match(/(?:[^;"'(]|"[^"]*"|'[^']*'|\([^)]*\))+/g) ?? []
  return Object.fromEntries(
    parts.flatMap((part) => {
      const at = part.indexOf(':')
      const name = part.slice(0, at).trim()
      return at > 0 ? [[name.startsWith('--') ? name : name.replace(/-(\w)/g, (_all, letter: string) => letter.toUpperCase()), part.slice(at + 1).trim()]] : []
    }),
  )
}
const component =
  (view: View, resolve?: typeof dividedClasses): View =>
  ({ class: name, ...rest }) => {
    const props = { ...rest, ...(name === undefined ? {} : { className: read(name) }), ...(rest.style === undefined ? {} : { style: objectOf(rest.style) }) }
    return { ...view(props), made: { view, props, resolve } }
  }

type Tags = h.JSX.IntrinsicElements
type Of<Tag extends keyof Tags, More = object> = Omit<Tags[Tag], 'style' | 'children' | keyof More> & { style?: Style | undefined; className?: string | undefined; children?: Child } & More
type Component<P> = (props: P) => HTMLElement
const elements = emailElements(own)
const made = <P>(view: View, resolve?: typeof dividedClasses) => component(view, resolve) as unknown as Component<P>
export type HtmlProps = { lang?: string; dir?: string; class?: string; className?: string; style?: Style; children?: Child; [name: `data-${string}` | `xmlns${string}`]: string | undefined }
export const Html = made<HtmlProps>(elements.Html)
/** Goes with <Html>. The styles of sm: and hover: are written in it. */
export const Head = made<{ children?: Child }>(elements.Head)
/** Inside <Head>. */
export const Font = elements.Font as unknown as Component<FontProps>
export type BodyProps = Omit<HtmlProps, `xmlns${string}`>
export const Body = made<BodyProps>(elements.Body)
export type ContainerProps = Of<'table', { tdClassName?: string | undefined }>
/** The width of the e-mail: at most 37.5em, in the middle. */
export const Container = made<ContainerProps>(elements.Container, dividedClasses)
export type SectionProps = ContainerProps
export const Section = made<SectionProps>(elements.Section, dividedClasses)
export type RowProps = Of<'table'>
export const Row = made<RowProps>(elements.Row)
export type ColumnProps = Of<'td', { align?: string; valign?: string; width?: string | number }>
export const Column = made<ColumnProps>(elements.Column)
export type TextProps = Of<'p'>
export const Text = made<TextProps>(elements.Text)
type Space = string | number | undefined
export type HeadingProps = Of<'h1', { as?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'; m?: Space; mx?: Space; my?: Space; mt?: Space; mr?: Space; mb?: Space; ml?: Space }>
export const Heading = made<HeadingProps>(elements.Heading)
export type LinkProps = Of<'a'>
export const Link = made<LinkProps>(elements.Link)
export type ButtonProps = Of<'a'>
/** A link with the padding of a button, in the Outlook too. */
export const Button = made<ButtonProps>(elements.Button)
export type ImgProps = Of<'img'>
/** The address has to be complete, with https://. */
export const Img = made<ImgProps>(elements.Img)
export type HrProps = Of<'hr'>
export const Hr = made<HrProps>(elements.Hr)
export type CodeInlineProps = Of<'code'>
export const CodeInline = made<CodeInlineProps>(elements.CodeInline)
export type PreviewProps = Of<'div', { children: string | string[]; useTitleTag?: boolean }>
/** The text that shows beside the subject, before the e-mail is open. */
export const Preview = made<PreviewProps>(elements.Preview)
export type MarkdownProps = Of<'div', { children: string | string[]; markdownCustomStyles?: { [name in MarkdownElement]?: StyleValues }; markdownContainerStyles?: StyleValues }>
export const Markdown = made<MarkdownProps>(elements.Markdown)
export const renderWhiteSpace = elements.renderWhiteSpace as unknown as (text: string) => HTMLElement | null
/** CSS inside <Head>. Prefer the style of each element: not every mail program reads it. */
export const StyleSheet = (({ children }: Props) => own('style', { dangerouslySetInnerHTML: { __html: [children].flat(9).join('') } })) as unknown as Component<{ children: string | string[] }>
/** HTML as it is, such as the conditional comments of the Outlook. */
export const Raw = (({ html }: { html: string }) => ({ ...own(undefined, {}), raw: html })) as unknown as Component<{ html: string }>

/** Waits for the async components. */
async function settled(value: unknown): Promise<unknown> {
  const node = await value
  if (Array.isArray(node)) return Promise.all(node.map(settled))
  if (isElement(node) && Array.isArray(node.items)) node.items = await Promise.all(node.items.map(settled))
  return node
}
function* every(value: unknown): Generator<Element> {
  if (Array.isArray(value)) for (const item of value) yield* every(item)
  if (!isElement(value)) return
  yield value
  yield* every(value.items)
}
const namesOf = ({ attrs, made }: Element): string | undefined => read(made ? made.props.className : (attrs?.class ?? attrs?.className)) as string | undefined
export interface TailwindProps {
  children?: Child
  config?: TailwindConfig
  /** CSS of the theme: '@theme { --color-brand: #0af }'. */
  theme?: string
  /** CSS of the utilities of the project: '@utility card { padding: 8px }'. */
  utility?: string
}
/** The classes inside of it become the style of each element. <Head> goes inside of it. */
export const Tailwind = (async ({ children, ...options }: TailwindProps) => {
  const [styles, tree] = await Promise.all([tailwindStyles(options), settled(children)])
  const classes = [...every(tree)].flatMap((node) => namesOf(node)?.trim().split(/\s+/) ?? [])
  styles.add(classes)
  const css = styles.css(classes)
  let written = !css
  const paint = async (value: unknown): Promise<void> => {
    if (Array.isArray(value)) for (const item of value) await paint(item)
    if (!isElement(value)) return
    const names = namesOf(value)
    if (names) {
      const resolved = styles.resolve(names)
      const { made } = value
      if (made) {
        const { view, props, resolve } = made
        const whole = { ...resolved, style: { ...resolved.style, ...props.style } }
        const next = resolve ? resolve(props, whole) : { ...props, style: whole.style, className: whole.className }
        await settled(Object.assign(value, view(next), { made: { ...made, props: next } }))
      } else {
        const { class: _class, className: _className, style, ...rest } = value.attrs
        value.attrs = { ...rest, class: resolved.className, style: { ...resolved.style, ...objectOf(style) } }
      }
    }
    await paint(value.items)
    if (value.tag !== 'head' || written) return
    written = true
    value.items = [...value.items, own('style', { dangerouslySetInnerHTML: { __html: css } })]
  }
  await paint(tree)
  if (!written) throw Error('Put <Head /> inside <Tailwind>: these classes are written in it: ' + classes.filter((name) => styles.css([name])).join(' '))
  return own(undefined, {}, tree)
}) as unknown as (props: TailwindProps) => Promise<HTMLElement>

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' }
const escape = (value: unknown) => String(value).replace(/[&<>"']/g, (mark) => entities[mark] as string)
const renamed: Record<string, string> = { className: 'class', httpEquiv: 'http-equiv', htmlFor: 'for' }
const flags = /^(allowfullscreen|checked|controls|default|disabled|hidden|loop|multiple|muted|open|readonly|required|reversed|selected)$/i
function write(value: unknown): string {
  const node = read(value)
  if (node == null || typeof node === 'boolean') return ''
  if (Array.isArray(node)) return node.map(write).join('')
  if (!isElement(node)) return escape(node)
  const { tag, attrs, items, raw } = node as Element & { raw?: string }
  if (typeof raw === 'string') return raw
  if (node.fragment) return items.map(write).join('')
  if (!tag || !Array.isArray(items)) throw Error('An e-mail has no JavaScript: this component only works in a page')
  let html = '<' + tag
  let inside: string | undefined
  for (const [name, given] of Object.entries(attrs ?? {})) {
    const value = read(given)
    if (name === 'dangerouslySetInnerHTML') inside = (value as { __html: string }).__html
    if (value == null || typeof value === 'function' || /^(children|key|ref|dangerouslySetInnerHTML)$/.test(name)) continue
    if (name === 'style') {
      const text = styleText(value as Style)
      if (text) html += ' style="' + escape(text) + '"'
    } else if (flags.test(name)) html += value ? ' ' + name + '=""' : ''
    else if (typeof value !== 'boolean' || /^(aria|data)-/.test(name)) html += ' ' + (renamed[name] ?? (name.includes('-') ? name : name.toLowerCase())) + '="' + escape(value) + '"'
    else if (value) html += ' ' + name + '=""'
  }
  if (/^(area|br|col|hr|img|input|link|meta|source|wbr)$/.test(tag)) return html + '/>'
  return html + '>' + (inside ?? items.map(write).join('')) + '</' + tag + '>'
}
/** The HTML of an e-mail, or its text with { plainText: true }, to give to who sends it. */
export async function render(view: Child | Promise<Child>, options?: RenderOptions): Promise<string> {
  const tree = await settled(view)
  const nodes = [...every(tree)]
  const head = nodes.find(({ tag }) => tag === 'head')
  // <Preview> goes in the body, and its title in the head.
  if (head)
    for (const node of nodes) {
      if (!node.fragment) continue
      const titles = node.items.filter((item) => isElement(item) && item.tag === 'title')
      head.items.push(...titles)
      if (titles.length) node.items = node.items.filter((item) => !titles.includes(item))
    }
  return finished(write(tree), options)
}
