import { Fragment, isValidElement, useContext, useEffect, useRef, type ReactElement, type ReactNode } from 'react'
import { ServerInsertedHTMLContext } from './core.js'

type Props = { [name: string]: unknown; children?: ReactNode; dangerouslySetInnerHTML?: { __html: string } }
type Tag = ReactElement<Props, string>
/** One element of the head: its name, attributes and text. */
type Entry = [name: string, attributes: [string, string][], text: string]

const names: Record<string, string> = { className: 'class', htmlFor: 'for', httpEquiv: 'http-equiv', charSet: 'charset', hrefLang: 'hreflang', crossOrigin: 'crossorigin', referrerPolicy: 'referrerpolicy', fetchPriority: 'fetchpriority', noModule: 'nomodule', itemProp: 'itemprop', imageSrcSet: 'imagesrcset', imageSizes: 'imagesizes' }
const allowedTags = new Set(['title', 'base', 'link', 'meta', 'style', 'script', 'noscript'])
const validAttr = (key: string) => /^[a-z][a-z0-9-]*$/i.test(key) && !/^on/i.test(key)
const text = (node: ReactNode): string => (Array.isArray(node) ? node.map(text).join('') : typeof node === 'string' || typeof node === 'number' ? String(node) : '')
function flat(node: ReactNode): Tag[] {
  if (Array.isArray(node)) return node.flatMap(flat)
  if (!isValidElement<Props>(node)) return []
  return node.type === Fragment ? flat(node.props.children) : typeof node.type === 'string' && allowedTags.has(node.type) ? [node as Tag] : []
}
/** The last element with the same key, name or meaning wins. */
function unique(tags: Tag[]): Entry[] {
  const seen = new Set<string>()
  return [...tags]
    .reverse()
    .filter(({ key, type, props }) => {
      const marks = key == null ? [] : ['key ' + key]
      if (type === 'title' || type === 'base') marks.push(type)
      if (type === 'meta')
        for (const name of ['name', 'httpEquiv', 'charSet', 'itemProp'])
          if (props[name] !== undefined && !(name === 'name' && key != null)) marks.push(name === 'charSet' ? name : name + ' ' + String(props[name]))
      const fresh = marks.every((mark) => !seen.has(mark))
      for (const mark of marks) seen.add(mark)
      return fresh
    })
    .reverse()
    .map(({ type, props: { children, dangerouslySetInnerHTML, ...rest } }) => [
      type,
      Object.entries(rest)
        .filter(([, value]) => value != null && value !== false && typeof value !== 'function')
        .map(([name, value]) => [names[name] ?? name, value === true ? '' : String(value)] as [string, string])
        .filter(([attrName]) => validAttr(attrName)),
      dangerouslySetInnerHTML?.__html ?? text(children),
    ])
}

const mounted = new Map<object, Tag[]>()
const own = 'data-tx-own'
function build([name, attributes, content]: Entry) {
  const el = document.createElement(name)
  el.setAttribute('data-tx-head', '')
  el.setAttribute(own, '')
  for (const [key, value] of attributes) el.setAttribute(key, value)
  el.textContent = content
  return el
}
function sync() {
  const entries = unique([...mounted.values()].flat())
  const title = entries.find(([name]) => name === 'title')
  if (title && document.title !== title[2]) document.title = title[2]
  const wanted = entries.filter(([name, attributes]) => name !== 'title' && !attributes.some(([key, value]) => key === 'charset' || (key === 'name' && value === 'viewport'))).map(build)
  const viewport = entries.find(([, attributes]) => attributes.some(([key, value]) => key === 'name' && value === 'viewport'))?.[1].find(([key]) => key === 'content')
  if (viewport) document.head.querySelector('meta[name=viewport]')?.setAttribute('content', viewport[1])
  const current = [...document.head.querySelectorAll('[' + own + ']')]
  const kept = wanted.map((el) => {
    const i = current.findIndex((other) => other.isEqualNode(el))
    return i < 0 ? el : current.splice(i, 1)[0]!
  })
  for (const el of current) el.remove()
  for (const el of kept) {
    if (el.isConnected) continue
    // What the settings of the site wrote about the same thing.
    for (const name of ['name', 'property']) {
      const value = el.localName === 'meta' && el.getAttribute(name)
      if (value) for (const old of document.head.querySelectorAll('meta[data-tx-head]:not([' + own + '])')) if (old.getAttribute(name) === value) old.remove()
    }
    if (el.localName === 'link' && el.getAttribute('rel') === 'canonical') for (const old of document.head.querySelectorAll('link[data-tx-head][rel=canonical]:not([' + own + '])')) old.remove()
    document.head.append(el)
  }
}
if (typeof document !== 'undefined') document.addEventListener('tessurix:navigated', () => mounted.size && sync())

/** Title, meta, link and other elements for the head of the page, from any component. A key replaces an earlier element with the same one. */
export function Head({ children }: { children?: ReactNode }): null {
  const id = useRef<object>(null)
  useContext(ServerInsertedHTMLContext)?.heads?.push(children)
  useEffect(() => {
    id.current ??= {}
    mounted.set(id.current, flat(children))
    sync()
  }, [children])
  useEffect(
    () => () => {
      if (!id.current) return
      mounted.delete(id.current)
      sync()
    },
    [],
  )
  return null
}
export default Head

const escape = (value: string) => value.replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')
/** What Head received, as the JSON that the page puts in its head. */
export function headsOf(heads: ReactNode[]): string {
  const tags = flat(heads)
  if (!tags.length) return ''
  const list = unique(tags).map(([name, attributes, content]) => {
    const inside = /^(script|style)$/.test(name) ? content.replace(/<(?=\/?(script|style)|!--)/gi, '\\u003C') : escape(content)
    const about = attributes.find(([key, value]) => key === 'name' || key === 'property' || (key === 'rel' && value === 'canonical'))
    const open = '<' + name + ' data-tx-head ' + own + attributes.map(([key, value]) => ' ' + key + '="' + escape(value) + '"').join('') + '>'
    return [name, about?.[1] ?? (attributes.some(([key]) => key === 'charset') ? 'charset' : ''), name === 'title' ? '<title>' + inside + '</title>' : open + (/^(meta|link|base)$/.test(name) ? '' : inside + '</' + name + '>')]
  })
  const json = JSON.stringify(list)
  const sign = Reflect.get(globalThis, Symbol.for('tessurix.sign')) as ((code: string, mark?: string) => unknown) | undefined
  const mark = sign ? String(sign('heads\0' + json) ?? '') : ''
  return '<template data-tx-heads="' + escape(json) + '"' + (mark ? ' data-tx-code="' + mark + '"' : '') + '></template>'
}
