// The head of the page from any component: the react-helmet-async package, on the elements that React 19 takes to the head by itself.
import { Children, Component, createElement, Fragment, type ReactElement, type ReactNode } from 'react'

type Value = string | number | boolean | null | undefined
export type Tag = Record<string, unknown>
type ListName = 'meta' | 'link' | 'script' | 'style' | 'noscript'
export interface HelmetProps {
  async?: boolean | undefined
  base?: Tag | undefined
  bodyAttributes?: Tag | undefined
  defaultTitle?: string | undefined
  defer?: boolean | undefined
  encodeSpecialCharacters?: boolean | undefined
  helmetData?: unknown
  htmlAttributes?: Tag | undefined
  // biome-ignore lint/suspicious/noExplicitAny: React puts the tags there, and does not tell which.
  onChangeClientState?: ((state: any, added: any, removed: any) => void) | undefined
  link?: Tag[] | undefined
  meta?: Tag[] | undefined
  noscript?: Tag[] | undefined
  script?: Tag[] | undefined
  style?: Tag[] | undefined
  title?: string | undefined
  titleAttributes?: Tag | undefined
  /** With %s in the place of the title. */
  titleTemplate?: string | undefined
  prioritizeSeoTags?: boolean | undefined
}
/** What says that two of them are the same tag: the last one of the page stays. */
const lists: Record<ListName, string[]> = {
  meta: ['itemprop', 'property', 'http-equiv', 'charset', 'name'],
  link: [],
  script: ['innerhtml', 'src'],
  style: ['csstext'],
  noscript: ['innerhtml'],
}
const toReact: Record<string, string> = { accesskey: 'accessKey', charset: 'charSet', class: 'className', contenteditable: 'contentEditable', contextmenu: 'contextMenu', 'http-equiv': 'httpEquiv', itemprop: 'itemProp', tabindex: 'tabIndex' }
const toHtml = /* @__PURE__ */ Object.fromEntries(/* @__PURE__ */ Object.entries(toReact).map(([html, react]) => [react, html]))
const rename = (tag: Tag, names: Record<string, string>): Tag => Object.fromEntries(Object.entries(tag).map(([name, value]) => [names[name] ?? name, value]))
const find = (tag: Tag, name: string) => Object.keys(tag).find((key) => key.toLowerCase() === name)

function idOf(list: ListName, tag: Tag): string | undefined {
  let names = lists[list]
  if (list === 'link') {
    const rel = String(tag[find(tag, 'rel') ?? ''] ?? '').toLowerCase()
    // A feed is not a translation of the page.
    names = rel === 'canonical' ? ['rel'] : rel === 'alternate' && find(tag, 'hreflang') && !find(tag, 'type') && !find(tag, 'media') ? ['hreflang'] : rel === 'stylesheet' ? ['href'] : ['href', 'rel']
  }
  const name = names.find((one) => find(tag, one))
  const value = name && tag[find(tag, name) as string]
  return value ? name + '=' + String(value).toLowerCase() : undefined
}
/** The tags of all of them that stay in the page. */
function chosen(all: HelmetProps[]): Set<Tag> {
  const stay = new Set<Tag>()
  const base = [...all].reverse().find((props) => props.base && ['href', 'target'].some((name) => props.base?.[name]))?.base
  if (base) stay.add(base)
  for (const list of Object.keys(lists) as ListName[]) {
    const seen = new Set<string>()
    for (const props of [...all].reverse()) {
      const tags = props[list]
      if (tags !== undefined && !Array.isArray(tags)) console.warn(`Helmet: ${list} should be of type "Array". Instead found type "${typeof tags}"`)
      const own = new Set<string>()
      for (const tag of Array.isArray(tags) ? tags : []) {
        const id = idOf(list, tag)
        if (!id || seen.has(id)) continue
        own.add(id)
        stay.add(tag)
      }
      for (const id of own) seen.add(id)
    }
  }
  return stay
}
const inner = (all: HelmetProps[], name: 'title' | 'titleTemplate' | 'defaultTitle') => [...all].reverse().find((props) => Object.hasOwn(props, name))?.[name]
function titleOf(all: HelmetProps[]): string | undefined {
  const title = [inner(all, 'title') ?? ''].flat().join('')
  const template = inner(all, 'titleTemplate')
  return template && title ? template.replace(/%s/g, () => title) : title || inner(all, 'defaultTitle') || undefined
}

// ---------- All of the page ----------
const shown: Head[] = []
function dress(node: Element | null, tag: Tag) {
  if (!node) return
  const mark = 'data-rh-managed'
  const names = Object.keys(tag)
  for (const name of node.getAttribute(mark)?.split(',') ?? []) if (!names.includes(name)) node.removeAttribute(name)
  for (const name of names) {
    const value = tag[name] as Value
    if (value === undefined || value === null || value === false) node.removeAttribute(name)
    else node.setAttribute(name, value === true ? '' : String(value))
  }
  if (names.length) node.setAttribute(mark, names.join())
  else node.removeAttribute(mark)
}
function tellAll() {
  for (const head of shown) head.forceUpdate()
  for (const [name, node] of [['htmlAttributes', document.documentElement], ['bodyAttributes', document.body]] as const) dress(node, Object.assign({}, ...shown.map(({ props }) => rename(props[name] ?? {}, toHtml))) as Tag)
}
class Head extends Component<HelmetProps> {
  override componentDidMount(): void {
    shown.push(this)
    tellAll()
  }
  override componentDidUpdate(before: HelmetProps): void {
    if (before !== this.props) tellAll()
  }
  override componentWillUnmount(): void {
    shown.splice(shown.indexOf(this), 1)
    tellAll()
  }
  override render(): ReactNode {
    const heads: { props: HelmetProps }[] = shown.includes(this) ? shown : [...shown, this]
    const all = heads.map(({ props }) => props)
    const stay = chosen(all)
    const at = heads.indexOf(this)
    // The same object in two of them: the last one draws it.
    for (const { base, link, meta, noscript, script, style } of all.slice(at + 1)) for (const tag of [base, link, meta, noscript, script, style].flat()) if (tag) stay.delete(tag)
    const title = titleOf(all)
    const draw = (type: string, tag: Tag | undefined, key?: number) => {
      if (!tag || !stay.has(tag)) return null
      const { innerHTML, cssText, ...others } = tag
      const html = innerHTML || cssText
      return createElement(type, { key, ...rename(others, toReact), ...(html ? { dangerouslySetInnerHTML: { __html: html } } : {}) })
    }
    return createElement(
      Fragment,
      null,
      at === heads.length - 1 && title !== undefined && createElement('title', rename(Object.assign({}, ...all.map((props) => props.titleAttributes)) as Tag, toReact), title),
      draw('base', this.props.base),
      ...(Object.keys(lists) as ListName[]).map((list) => [this.props[list] ?? []].flat().map((tag, i) => draw(list, tag, i))),
    )
  }
}

// ---------- The component ----------
const types = ['base', 'body', 'head', 'html', 'link', 'meta', 'noscript', 'script', 'style', 'title']
function read(children: ReactNode, into: HelmetProps) {
  const fresh: Partial<Record<ListName, Tag[]>> = {}
  const visit = (child: ReactNode) => {
    if (!(child as ReactElement | null)?.props) return
    const { type, props } = child as ReactElement<{ children?: ReactNode }>
    const { children: content, ...others } = props
    if (type === Fragment) {
      Children.forEach(content, visit)
      return
    }
    if (!types.includes(type as string))
      throw new Error(
        typeof type === 'function'
          ? 'You may be attempting to nest <Helmet> components within each other, which is not allowed. Refer to our API for more information.'
          : `Only elements types ${types.join(', ')} are allowed. Helmet does not support rendering <${String(type)}> elements. Refer to our API for more information.`,
      )
    if (content && [content].flat().some((part) => typeof part !== 'string')) throw new Error(`Helmet expects a string as a child of <${type as string}>. Did you forget to wrap your children in braces? ( <${type as string}>{\`\`}</${type as string}> ) Refer to our API for more information.`)
    const tag = rename(others, toHtml)
    const text = [content].flat().join('')
    if (type === 'title') Object.assign(into, { title: content, titleAttributes: tag })
    else if (type === 'html' || type === 'body') into[`${type}Attributes`] = tag
    else if (type === 'base') into.base = tag
    else if (Object.hasOwn(lists, type as string)) {
      if (content && (type === 'meta' || type === 'link')) throw new Error(`<${type} /> elements are self-closing and can not contain children. Refer to our API for more information.`)
      const list = (fresh[type as ListName] ??= [])
      list.push(content ? { ...tag, [type === 'style' ? 'cssText' : 'innerHTML']: text } : tag)
    }
  }
  Children.forEach(children, visit)
  Object.assign(into, fresh)
}
/** The same content, also of the elements inside. */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const names = (value: object) => Object.keys(value).filter((name) => !name.startsWith('_'))
  const own = names(a)
  return own.length === names(b).length && own.every((name) => Object.hasOwn(b, name) && same((a as Tag)[name], (b as Tag)[name]))
}
export class Helmet extends Component<HelmetProps & { children?: ReactNode }> {
  override shouldComponentUpdate(next: HelmetProps): boolean {
    return !same({ ...this.props, helmetData: null }, { ...next, helmetData: null })
  }
  override render(): ReactNode {
    const { children, helmetData: _, ...props } = this.props
    const own: HelmetProps = { ...props }
    for (const list of Object.keys(lists) as ListName[]) {
      const tags = own[list]
      if (Array.isArray(tags)) own[list] = tags.map((tag) => (tag && Object.keys(tag).some((name) => Object.hasOwn(toHtml, name)) ? rename(tag, toHtml) : tag))
    }
    if (children) read(children, own)
    return createElement(Head, own)
  }
}
/** React keeps the tags of each request apart: nothing to give from here. */
export class HelmetData {
  context: object
  constructor(context: object, _canUseDOM?: boolean) {
    this.context = context
  }
}
export class HelmetProvider extends Component<{ children?: ReactNode; context?: object | undefined }> {
  static canUseDOM: boolean = typeof document !== 'undefined'
  override render(): ReactNode {
    return this.props.children
  }
}
