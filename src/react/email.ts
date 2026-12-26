// E-mails for React, with the names of @react-email/components, @react-email/render and react-email.
import {
  Children,
  type ComponentPropsWithRef,
  type CSSProperties,
  cloneElement,
  createElement,
  Fragment,
  isValidElement,
  type JSX,
  type ReactElement,
  type ReactNode,
  Suspense,
  use,
} from 'react'
import { dividedClasses, emailElements, type FontProps, finished, type MarkdownElement, type RenderOptions, type ResolvedTailwind, type StyleValues, type TailwindOptions, tailwindStyles } from '../email.js'

export {
  type FallbackFont,
  type FontProps,
  type PlainTextOptions as HtmlToTextOptions,
  pixelBasedPreset,
  plainTextSelectors,
  pretty,
  type RenderOptions as Options,
  type ResolvedTailwind,
  type SelectorDefinition,
  type TailwindConfig,
  toPlainText,
} from '../email.js'

// biome-ignore lint/suspicious/noExplicitAny: each element has its own attributes.
type Props = Record<string, any>
export interface ElementOptions<P = object> {
  /** Changes the properties of the component with the styles that its classes became. */
  resolveTailwind?: (props: P, resolved: ResolvedTailwind) => P
}
const marker = Symbol.for('react-email.element')
/** <Tailwind> gives the styles to the component, in place of looking inside of it. */
export const markAsElement = <P>(component: unknown, options: ElementOptions<P> = {}): void => {
  ;(component as Record<symbol, unknown>)[marker] = options
}
const elements = emailElements<ReactElement>((tag, props, ...children) => createElement(tag ?? Fragment, props, ...(children as ReactNode[])))
function element<P>(name: string, view: (props: Props) => ReactElement, options?: ElementOptions<Props>): (props: P) => JSX.Element {
  const component = Object.assign((props: Props) => view(props), { displayName: name })
  if (options) markAsElement(component, options)
  return component as (props: P) => JSX.Element
}
const divided: ElementOptions<Props> = { resolveTailwind: dividedClasses }
type Of<Tag extends keyof JSX.IntrinsicElements> = Readonly<ComponentPropsWithRef<Tag>>
export type HtmlProps = Of<'html'>
export const Html = element<HtmlProps>('Html', elements.Html)
export type HeadProps = Of<'head'>
export const Head = element<HeadProps>('Head', elements.Head)
export const Font = elements.Font as (props: Readonly<FontProps>) => JSX.Element
export type BodyProps = Of<'body'>
export const Body = element<BodyProps>('Body', elements.Body, {})
export type ContainerProps = Of<'table'> & { readonly tdClassName?: string | undefined }
export const Container = element<ContainerProps>('Container', elements.Container, divided)
export type SectionProps = ContainerProps
export const Section = element<SectionProps>('Section', elements.Section, divided)
export type RowProps = Of<'table'> & { readonly children?: ReactNode }
export const Row = element<RowProps>('Row', elements.Row, {})
export type ColumnProps = Of<'td'>
export const Column = element<ColumnProps>('Column', elements.Column, {})
export type TextProps = Of<'p'>
export const Text = element<TextProps>('Text', elements.Text, {})
type Space = string | number | undefined
export type HeadingAs = { readonly as?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | undefined }
export type HeadingProps = Of<'h1'> & HeadingAs & Readonly<{ m?: Space; mx?: Space; my?: Space; mt?: Space; mr?: Space; mb?: Space; ml?: Space }>
export const Heading = element<HeadingProps>('Heading', elements.Heading, {})
export type LinkProps = Of<'a'>
export const Link = element<LinkProps>('Link', elements.Link, {})
export type ButtonProps = Of<'a'>
export const Button = element<ButtonProps>('Button', elements.Button, {})
export type ImgProps = Of<'img'>
export const Img = element<ImgProps>('Img', elements.Img, {})
export type HrProps = Of<'hr'>
export const Hr = element<HrProps>('Hr', elements.Hr, {})
export type CodeInlineProps = Of<'code'>
export const CodeInline = element<CodeInlineProps>('CodeInline', elements.CodeInline, {})
export type PreviewProps = Omit<Of<'div'>, 'children'> & { readonly children?: ReactNode; readonly useTitleTag?: boolean }
export const Preview = element<PreviewProps>('Preview', elements.Preview, {})
export type MarkdownProps = Omit<Of<'div'>, 'children'> & {
  readonly children: string
  readonly markdownCustomStyles?: { [name in MarkdownElement]?: CSSProperties } | undefined
  readonly markdownContainerStyles?: CSSProperties | undefined
}
export const Markdown = element<MarkdownProps>('Markdown', elements.Markdown)
export const renderWhiteSpace = elements.renderWhiteSpace as (text: string) => JSX.Element | null

type Drawn = ReactElement<Props>
const optionsOf = ({ type }: Drawn) => (typeof type === 'string' ? undefined : (type as { [marker]?: ElementOptions<Props> })[marker])
/** The component to call, or nothing for an element. */
function viewOf(node: Drawn): ((props: Props) => ReactNode) | undefined {
  let type = node.type as unknown
  if (!type || typeof type === 'string' || optionsOf(node)) return
  // memo() and forwardRef()
  while (typeof type === 'object' && type && 'type' in type) type = type.type
  if (typeof type === 'object' && type && 'render' in type) type = type.render
  return typeof type === 'function' ? (type as (props: Props) => ReactNode) : undefined
}
/** Goes through the elements, and through what the components draw. */
function through(tree: ReactNode, change: (node: Drawn) => ReactNode): ReactNode {
  const list = Children.map(tree, (node) => {
    if (!isValidElement<Props>(node)) return node
    const view = viewOf(node)
    if (view) return through(view(node.props), change)
    const { children } = node.props
    return change(children ? cloneElement(node, {}, through(children, change)) : node)
  })
  return list?.length === 1 ? list[0] : list
}
export interface EmailElementProps {
  children?: ReactNode
  className?: string
  style?: CSSProperties
}
export interface TailwindProps extends TailwindOptions {
  children?: ReactNode
}
/** The classes inside of it become the style of each element. <Head> goes inside of it. */
export function Tailwind({ children, ...options }: TailwindProps): JSX.Element {
  const styles = use(tailwindStyles(options))
  const classes: string[] = []
  const tree = through(children, (node) => {
    if (node.props.className) classes.push(...node.props.className.trim().split(/\s+/))
    return node
  })
  styles.add(classes)
  const css = styles.css(classes)
  let written = !css
  const painted = through(tree, (node) => {
    const { className, style } = node.props
    let next = node
    if (className) {
      const resolved = styles.resolve(className)
      const whole = { ...resolved, style: { ...resolved.style, ...(style as StyleValues) } }
      const { resolveTailwind } = optionsOf(node) ?? {}
      next = cloneElement(node, resolveTailwind ? resolveTailwind(node.props, whole) : { style: whole.style, className: whole.className })
    }
    if (node.type !== 'head' || written) return next
    written = true
    return cloneElement(next, {}, createElement('style', { dangerouslySetInnerHTML: { __html: css } }), next.props.children)
  })
  if (!written) throw Error('Put <Head /> inside <Tailwind>: these classes are written in it: ' + classes.filter((name) => styles.css([name])).join(' '))
  return createElement(Fragment, null, painted)
}

/** The HTML of an e-mail, or its text with { plainText: true }, to give to who sends it. */
export async function render(node: ReactNode, options?: RenderOptions): Promise<string> {
  const server = await import('react-dom/server')
  let failed: { error: unknown } | undefined
  const onError = (error: unknown) => {
    failed ??= { error }
  }
  const whole = { progressiveChunkSize: Number.POSITIVE_INFINITY, onError }
  const page = createElement(Suspense, null, node)
  let html = ''
  if (typeof server.renderToReadableStream === 'function') {
    const stream = await server.renderToReadableStream(page, whole)
    await stream.allReady
    html = await new Response(stream).text()
  } else
    await new Promise<void>((done, fail) => {
      const text = new TextDecoder()
      const place = {
        write(part: string | Uint8Array) {
          html += typeof part === 'string' ? part : text.decode(part, { stream: true })
          return true
        },
        end: () => done(),
        destroy: fail,
        on: () => place,
      }
      const { pipe } = server.renderToPipeableStream(page, { ...whole, onAllReady: () => pipe(place as unknown as NodeJS.WritableStream), onShellError: fail })
    })
  // An e-mail that is missing a part is not sent.
  if (failed) throw failed.error
  // React asks the browser for the images before the page. A mail program does not know what that is.
  return finished(html.replace(/<link\b[^>]*>/gi, (tag) => (/\srel="preload"/.test(tag) && /\sas="image"/.test(tag) ? '' : tag)), options)
}
/** The text of an HTML. The same as toPlainText(). */
export { toPlainText as unstableToPlainText } from '../email.js'
