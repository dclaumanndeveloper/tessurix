/**
 * A documentation in .mdx: the pages with their addresses, the menu, the search and the text for the agents. It runs on the server, with
 * "mdx": { "docs": true } in the tessurix field of package.json. @tessurix/ui/docs draws it.
 */
import { buildTree, bare, folderOf, joined, type MetaData, nameOf, type PageNode, type PageTree, slugsOf, type TreeFile, type TreeNode } from './docs-tree.js'
import type { DocsLabels } from './docs-parts.js'
import { type DocsSearch, type SearchPage, searchPages, type StructuredData } from './docs-search.js'
import type { StandardSchema } from './resolvers.js'
import { type Child, h, ImageResponse, type ImageOptions } from './runtime.js'

export { type DocsSearch, folded, type SearchIndex, type SearchPage, searchPages, type SearchResult, type StructuredData } from './docs-search.js'
export { english, portuguese } from './docs-parts.js'
export * from './docs-tree.js'

export interface TocItem {
  title: string
  /** #endereco */
  url: string
  depth: number
}
/** The values at the start of a text. */
export interface DocValues {
  title?: string | undefined
  description?: string | undefined
  icon?: string | undefined
  /** Without the column of headings. */
  full?: boolean | undefined
}
export interface DocData {
  title: string
  /** The text as a component. */
  // biome-ignore lint/suspicious/noExplicitAny: each text has its own props.
  body: (props: any) => HTMLElement
  toc: TocItem[]
  structuredData: StructuredData
  /** The text as it was written, without the values of its start. */
  source: string
}
export interface DocPage<T = DocValues> {
  /** The file, from the folder of the texts. */
  path: string
  slugs: string[]
  url: string
  locale?: string | undefined
  /** The other exports of the text are here too. */
  data: DocData & Omit<DocValues, keyof T | 'title'> & Omit<T, 'title'>
}
export type InferPageType<T> = T extends Docs<infer Values> ? DocPage<Values> : never
export interface DocsLanguages {
  languages: string[]
  defaultLanguage: string
  /** When the address has no language. Default: 'never'. */
  hideLocale?: 'always' | 'default-locale' | 'never' | undefined
  /** guia.en.mdx with 'dot', en/guia.mdx with 'dir'. Default: 'dot'. */
  parser?: 'dot' | 'dir' | 'none' | undefined
  /** The language of the pages that are missing. null for none. Default: defaultLanguage. */
  fallbackLanguage?: string | null | undefined
  /** What each one is called in the list of languages: { pt: 'Português' }. */
  names?: Record<string, string> | undefined
}
export interface DocsOptions<T = DocValues> {
  /** import.meta.glob('./**\/*.{md,mdx,json}', { base: '../content/docs', eager: true }) */
  files: Record<string, unknown>
  /** Default: '/docs'. */
  baseUrl?: string | undefined
  i18n?: DocsLanguages | undefined
  /** Checks the values at the start of each text, with Zod, Valibot, ArkType and others. What it does not know stays as it is. */
  // biome-ignore lint/suspicious/noExplicitAny: what the schema receives does not matter here.
  schema?: StandardSchema<any, T> | undefined
  /** Draws the name that a text or a meta.json gives. */
  icon?: ((name: string) => Child) | undefined
  /** Another address for a page. */
  slugs?: ((file: { path: string; data: DocValues }, usual: string[]) => string[] | undefined) | undefined
  url?: ((slugs: string[], locale?: string) => string) | undefined
  /** The texts of the screens. With i18n, one group for each language. */
  labels?: Partial<DocsLabels> | Record<string, Partial<DocsLabels>> | undefined
}
export interface Docs<T = DocValues> {
  /** Only its type: (typeof docs)['$inferPage'] */
  readonly $inferPage?: DocPage<T>
  baseUrl: string
  i18n?: DocsLanguages | undefined
  labels(language?: string): Partial<DocsLabels>
  getPage(slugs?: readonly string[], language?: string): DocPage<T> | undefined
  getPageByUrl(url: string, language?: string): DocPage<T> | undefined
  /** ./outro.mdx, from the folder of a page, or an address. */
  getPageByHref(href: string, options?: { dir?: string | undefined; language?: string | undefined }): { page: DocPage<T>; hash?: string | undefined } | undefined
  /** The address of a link written in a page. */
  resolveHref(href: string, page: { path: string; locale?: string | undefined }): string
  getPages(language?: string): DocPage<T>[]
  getLanguages(): { language: string; pages: DocPage<T>[] }[]
  getPageTree(language?: string): PageTree
  getNodePage(node: PageNode, language?: string): DocPage<T> | undefined
  /** For staticParams. */
  generateParams(slug?: string, language?: string): Record<string, string | string[]>[]
}
/** The names that Tessurix Docs reads in each file. The rest goes to page.data as it is. */
interface DocModule extends Partial<Omit<DocData, 'body' | 'title'>> {
  default?: unknown
  frontmatter?: Record<string, unknown> | undefined
}
interface Entry {
  key: string
  file: string
  slugs: string[]
  module: DocModule
}

const decoded = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
const known = Symbol.for('tessurix.docs')
const registry = () => ((globalThis as { [known]?: Map<string, Docs> })[known] ??= new Map())
/** The documentation that has an address, for the components that draw it. */
export function docsAt(url: string): { docs: Docs; page?: DocPage | undefined } | undefined {
  // The newest one first: in development, a file that changed makes another.
  for (const docs of [...registry().values()].reverse()) {
    const page = docs.getPageByUrl(url)
    if (page) return { docs, page }
  }
  // Out of its pages, such as in the first one of the site, only its texts matter.
  const docs = [...registry().values()].at(-1)
  return docs && { docs }
}
/** The files as they come from import.meta.glob, by the path inside their folder. */
function pathsOf(files: Record<string, unknown>): Map<string, unknown> {
  const names = Object.keys(files)
  let shared = names.length ? folderOf(names[0] as string) : ''
  while (shared && !names.every((name) => name.startsWith(shared + '/'))) shared = folderOf(shared)
  if (names.every((name) => name.startsWith('./'))) shared = '.'
  return new Map(names.map((name) => [shared ? name.slice(shared.length + 1) : name, files[name]]))
}

function checked(schema: StandardSchema<unknown, unknown> | undefined, values: Record<string, unknown>, path: string): Record<string, unknown> {
  if (!schema) return values
  const result = schema['~standard'].validate(values)
  if (result instanceof Promise) throw Error('createDocs(): o schema não pode ser assíncrono')
  if (result.issues) throw Error(path + ': ' + result.issues.map(({ path: at = [], message }) => [at.map((key) => String(typeof key === 'object' ? key.key : key)).join('.'), message].filter(Boolean).join(': ')).join('; '))
  return { ...values, ...(result.value as object) }
}

export function createDocs<T = DocValues>(options: DocsOptions<T>): Docs<T> {
  const { baseUrl = '/docs', i18n, icon, slugs: ownSlugs } = options
  const languages = i18n?.languages ?? ['']
  const metas = new Map(languages.map((language) => [language, new Map<string, MetaData>()]))
  const entries = new Map(languages.map((language) => [language, new Map<string, Entry>()]))
  const place = (path: string): [string, string] => {
    if (!i18n || i18n.parser === 'none') return [path, i18n?.defaultLanguage ?? '']
    const found = i18n.parser === 'dir' ? /^([^/]+)\/(.+)$/.exec(path) : /^(.*)\.([^./]+)(\.[^./]+)$/.exec(path)
    const [language, rest] = i18n.parser === 'dir' ? [found?.[1], found?.[2]] : [found?.[2], found && (found[1] as string) + found[3]]
    return language && rest && languages.includes(language) ? [rest, language] : [path, i18n.defaultLanguage]
  }
  for (const [path, given] of pathsOf(options.files)) {
    if (typeof given === 'function') throw Error('createDocs() precisa de import.meta.glob com eager: true')
    const module = given as DocModule
    const [file, language] = place(path)
    if (path.endsWith('.json')) {
      if (/(^|\/)meta\.json$/.test(file)) metas.get(language)?.set(bare(file), (module.default ?? module) as MetaData)
      continue
    }
    if (!module.toc) throw Error(path + ': ligue "mdx": { "docs": true }, em "tessurix", no package.json')
    const values = checked(options.schema as StandardSchema<unknown, unknown> | undefined, module.frontmatter ?? {}, path)
    const usual = slugsOf(file)
    const slugs = ownSlugs?.({ path: file, data: values as DocValues }, usual) ?? usual
    entries.get(language)?.set(bare(file), { key: bare(file), file: path, slugs, module: { ...module, frontmatter: values } })
  }
  const usualUrl = createGetUrl(baseUrl, i18n)
  const address = (slugs: string[], language: string) => (options.url ?? usualUrl)(slugs, language || undefined)
  const book = new Map(
    languages.map((language) => {
      const fallback = i18n?.fallbackLanguage === null ? undefined : (i18n?.fallbackLanguage ?? i18n?.defaultLanguage)
      const own = new Map([...((fallback !== language && entries.get(fallback ?? '')) || []), ...(entries.get(language) ?? [])])
      const meta = new Map([...((fallback !== language && metas.get(fallback ?? '')) || []), ...(metas.get(language) ?? [])])
      const pages = new Map<string, DocPage<T>>()
      const bySlug = new Map<string, DocPage<T>>()
      const keys = new Map<string, string>()
      const translated = entries.get(language) as Map<string, Entry>
      const files = new Map<string, TreeFile & { path: string }>()
      // guia.mdx and guia/index.mdx: the second one gets its own name.
      for (const entry of [...own.values()].sort((a, b) => Number(/(^|\/)index$/.test(a.key)) - Number(/(^|\/)index$/.test(b.key)))) {
        const { default: body, frontmatter = {}, ...module } = entry.module
        let { slugs } = entry
        if (bySlug.has(slugs.map(decoded).join('/')) && /(^|\/)index$/.test(entry.key)) slugs = [...slugs, 'index']
        const id = slugs.map(decoded).join('/')
        // The same address in the language that fills the missing pages is not a mistake.
        if (bySlug.has(id) && translated.has(entry.key) === translated.has(keys.get(id) as string)) throw Error('Dois textos têm o mesmo endereço: ' + bySlug.get(id)?.path + ' e ' + entry.file)
        const other = keys.get(id)
        if (other !== undefined && !translated.has(entry.key)) continue
        if (other !== undefined) {
          pages.delete(other)
          files.delete(other)
        }
        const url = address(slugs, language)
        const data = { ...module, ...frontmatter, title: (frontmatter.title as string | undefined) ?? nameOf(entry.key), body } as DocPage<T>['data']
        const page: DocPage<T> = { path: entry.file, slugs, url, data }
        if (language) page.locale = language
        pages.set(entry.key, page)
        bySlug.set(id, page)
        keys.set(id, entry.key)
        files.set(entry.key, { ...(frontmatter as DocValues), path: entry.file, slugs, url })
      }
      return [language, { pages: new Map([...own.keys()].flatMap((key) => (pages.has(key) ? [[key, pages.get(key) as DocPage<T>] as const] : []))), bySlug, files, meta, byUrl: new Map([...pages.values()].map((page) => [decoded(page.url), page])) }] as const
    }),
  )
  const main = i18n?.defaultLanguage ?? ''
  const trees = new Map<string, PageTree>()
  const plainUrl = (url: string) => {
    const path = decoded(url.replace(/[?#].*$/s, ''))
    return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path
  }
  const docs: Docs<T> = {
    baseUrl,
    i18n,
    labels(language = main) {
      const given = options.labels ?? {}
      const group = (given as Record<string, unknown>)[language]
      return group && typeof group === 'object' ? (group as Partial<DocsLabels>) : (given as Partial<DocsLabels>)
    },
    getPage: (slugs = [], language = main) => book.get(language)?.bySlug.get(slugs.map(decoded).join('/')),
    getPageByUrl(url, language) {
      for (const name of language === undefined ? languages : [language]) {
        const page = book.get(name)?.byUrl.get(plainUrl(url))
        if (page) return page
      }
      return
    },
    getPageByHref(href, { dir = '', language = main } = {}) {
      const [, value = '', hash] = /^([^?#]*)[^#]*(?:#(.*))?$/s.exec(href) ?? []
      const page = /^\.\.?\//.test(value) || /\.mdx?$/.test(value) ? book.get(language)?.pages.get(bare(joined(dir, decoded(value)))) : value ? docs.getPageByUrl(value, language) : undefined
      return page && { page, hash }
    },
    resolveHref(href, page) {
      if (/^([a-z][\w+.-]*:|\/|#)/i.test(href)) return href
      const [file] = place(page.path)
      const found = docs.getPageByHref(href, { dir: folderOf(file), language: page.locale ?? main })
      return found ? href.replace(/^[^?#]*/, () => found.page.url) : href
    },
    getPages: (language) => (language === undefined ? languages : [language]).flatMap((name) => [...(book.get(name)?.pages.values() ?? [])]),
    getLanguages: () => (i18n?.languages ?? []).map((language) => ({ language, pages: docs.getPages(language) })),
    getPageTree(language = main) {
      const name = book.has(language) ? language : main
      const { files, meta } = book.get(name) as { files: Map<string, TreeFile & { path: string }>; meta: Map<string, MetaData> }
      if (!trees.has(name)) trees.set(name, buildTree(files, meta, (item) => (item && icon ? icon(item) : undefined)))
      return trees.get(name) as PageTree
    },
    getNodePage: (node, language) => docs.getPageByUrl(node.url, language),
    generateParams: (slug = 'slug', language = 'lang') => docs.getPages().map((page) => ({ [slug]: page.slugs, ...(page.locale && { [language]: page.locale }) })),
  }
  registry().set(baseUrl, docs as unknown as Docs)
  return docs
}

/** The addresses that start with one: createGetUrl('/og/docs')(['guia'], 'pt') is /pt/og/docs/guia. */
export function createGetUrl(baseUrl: string, i18n?: DocsLanguages): (slugs: readonly string[], language?: string) => string {
  const start = baseUrl.split('/').filter(Boolean)
  const hide = i18n?.hideLocale ?? 'never'
  return (slugs, language) => {
    const shown = language && hide !== 'always' && !(hide === 'default-locale' && language === i18n?.defaultLanguage) ? [language] : []
    return '/' + [...shown, ...start, ...slugs.filter(Boolean)].join('/')
  }
}
/** Only gives the types. */
export const defineI18n = <const T extends DocsLanguages | (Omit<DocsLanguages, 'languages'> & { languages: readonly string[] })>(i18n: T): T => i18n

export interface SearchOptions<T = DocValues> {
  /** What the search knows about a page. undefined leaves it out. */
  index?: ((page: DocPage<T>, usual: SearchPage) => SearchPage | undefined) | undefined
}
export function createSearch<T = DocValues>(source: Docs<T> | readonly SearchPage[], { index }: SearchOptions<T> = {}): DocsSearch {
  let ready: { pages: SearchPage[]; search: DocsSearch['search'] } | undefined
  const start = () => {
    if (ready) return ready
    const pages = 'getPages' in source ? source.getPages().flatMap((page) => {
      const usual: SearchPage = { url: page.url, title: page.data.title, description: (page.data as DocValues).description, structuredData: page.data.structuredData, locale: page.locale, breadcrumbs: foldersOf(source.getPageTree(page.locale).children, page.url) }
      return (index ? index(page, usual) : usual) ?? []
    }) : [...source]
    ready = { pages, search: searchPages(pages) }
    return ready
  }
  const own: DocsSearch = {
    search: (query, options) => start().search(query, options),
    export: () => ({ type: 'tessurix', pages: start().pages }),
    GET(request) {
      const { searchParams } = new URL(request.url)
      const limit = Number(searchParams.get('limit') ?? 60)
      const found = own.search((searchParams.get('query') ?? '').slice(0, 200), { tag: searchParams.get('tag')?.split(','), locale: searchParams.get('locale'), limit: Number.isInteger(limit) && limit > 0 ? Math.min(limit, 200) : 60 })
      return Response.json(found)
    },
    staticGET: () => Response.json(own.export()),
  }
  return own
}
function foldersOf(nodes: readonly TreeNode[], url: string): string[] | undefined {
  let title: string | undefined
  for (const node of nodes) {
    if (node.type === 'separator') title = node.name
    else {
      const start = title ? [title] : []
      if (node.type === 'page' ? node.url === url : node.index?.url === url) return [...start, ...(node.type === 'folder' ? [node.name] : [])]
      const more = node.type === 'folder' ? foldersOf(node.children, url) : undefined
      if (more) return [...start, node.name, ...more]
    }
  }
  return
}

const escaped = (text: string) => text.replace(/[[\]]/g, '\\$&')
export interface AgentTextOptions<T> {
  /** Default: the title and the text as it was written. */
  renderPage?: ((page: DocPage<T>) => string | Promise<string>) | undefined
  filter?: ((page: DocPage<T>) => boolean) | undefined
}
export interface AgentText {
  /** llms.txt: the menu, with the address and the description of each page. */
  index(language?: string): string
  /** llms-full.txt: every page. */
  full(language?: string): Promise<string>
  /** The addresses that serve() answers. */
  files(language?: string): string[]
  /** The answer for /llms.txt, /llms-full.txt and /docs/guia.md. */
  serve(path: string, language?: string): Promise<Response | undefined>
}
export function llms<T = DocValues>(docs: Docs<T>, { renderPage = (page) => `# ${page.data.title} (${page.url})\n\n${page.data.source}`, filter = () => true }: AgentTextOptions<T> = {}): AgentText {
  const lines = (nodes: readonly TreeNode[], depth: number, language: string | undefined): string[] =>
    nodes.flatMap((node) => {
      const space = '  '.repeat(depth)
      if (node.type === 'separator') return ['', `${space}- **${node.name ?? ''}**`]
      if (node.type === 'folder') return [`${space}- ${node.name}${node.description ? ': ' + node.description : ''}`, ...lines([...(node.index ? [node.index] : []), ...node.children], depth + 1, language)]
      const page = docs.getNodePage(node, language)
      if (page && !filter(page)) return []
      return [`${space}- [${escaped(node.name)}](${node.url})${node.description ? ': ' + node.description : ''}`]
    })
  const own: AgentText = {
    index(language) {
      if (docs.i18n && language === undefined) return docs.i18n.languages.map((name) => own.index(name)).join('\n\n')
      const tree = docs.getPageTree(language)
      return ['# ' + tree.name, '', ...(tree.description ? ['> ' + tree.description, ''] : []), ...lines(tree.children, 0, language)].join('\n')
    },
    full: async (language) => (await Promise.all(docs.getPages(language).filter(filter).map(renderPage))).join('\n\n'),
    files: (language) => ['/llms.txt', '/llms-full.txt', ...docs.getPages(language).filter(filter).map((page) => (page.url === '/' ? '/index' : page.url) + '.md')],
    async serve(path, language) {
      const send = (text: string, type: string) => new Response(text, { headers: { 'content-type': type + '; charset=utf-8' } })
      if (path.endsWith('/llms.txt')) return send(own.index(language), 'text/plain')
      if (path.endsWith('/llms-full.txt')) return send(await own.full(language), 'text/plain')
      const page = path.endsWith('.md') ? docs.getPageByUrl(path.slice(0, -3).replace(/\/index$/, '') || '/', language) : undefined
      return page && filter(page) ? send(await renderPage(page), 'text/markdown') : undefined
    },
  }
  return own
}

/** Whether who asks, such as an agent, wants the text instead of the page. */
export function isMarkdownPreferred(request: Request, { markdownMediaTypes = ['text/plain', 'text/markdown', 'text/x-markdown'] }: { markdownMediaTypes?: string[] | undefined } = {}): boolean {
  let markdown = 0
  let html = 0
  for (const item of (request.headers.get('accept') ?? '').toLowerCase().split(',')) {
    const [type = '', ...rest] = item.split(';').map((part) => part.trim())
    const asked = Number.parseFloat(/^q\s*=(.*)$/.exec(rest.find((part) => /^q\s*=/.test(part)) ?? '')?.[1] ?? '1')
    const quality = Number.isNaN(asked) ? 1 : asked
    if (markdownMediaTypes.includes(type)) markdown = Math.max(markdown, quality)
    else if (/^(text\/(html|\*)|\*\/\*)$/.test(type)) html = Math.max(html, quality)
  }
  return markdown > 0 && markdown >= html
}
/** rewritePath('/docs{/*path}', '/llms.mdx/docs{/*path}.md').rewrite('/docs/guia'): the address in another place, or false. */
export function rewritePath(from: string, to: string): { rewrite(path: string): string | false } {
  const names: string[] = []
  const pattern = from.replace(/[*:]([\p{L}_$][\p{L}\p{N}_$]*)|([{}])|[.+*?^$()[\]|/\\]/gu, (text, name: string | undefined, brace: string | undefined) => {
    if (name) {
      names.push(name)
      return text[0] === '*' ? '(.+)' : '([^/]+)'
    }
    return brace === '{' ? '(?:' : brace ? ')?' : '\\' + text
  })
  const whole = new RegExp('^' + pattern + '\\/?$', 'i')
  return {
    rewrite(path) {
      const found = whole.exec(path)
      if (!found) return false
      const values = new Map(names.map((name, i) => [name, found[i + 1]]))
      const fill = (text: string) => {
        let full = true
        const out = text.replace(/[*:]([\p{L}_$][\p{L}\p{N}_$]*)/gu, (_, name: string) => {
          const value = values.get(name)
          if (value === undefined) full = false
          return value ?? ''
        })
        return full ? out : ''
      }
      return to.split(/(\{[^{}]*\})/).map((part) => (part.startsWith('{') ? fill(part.slice(1, -1)) : fill(part))).join('')
    },
  }
}
/** The icons of the lucide package, which has only drawings: createDocs({ icon: iconsOf(icons), … }). */
export function iconsOf(icons: object, usual?: string): (name: string | undefined) => Child {
  return (name = usual) => {
    const lines = name && (icons as Record<string, readonly (readonly [string, object])[] | undefined>)[name]
    if (!lines) {
      if (name) console.warn('Ícone desconhecido nos textos: ' + name)
      return
    }
    return h('svg', { viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, ...lines.map(([tag, attrs]) => h(tag, { ...attrs })))
  }
}
export interface DocsPictureProps {
  title: Child
  description?: Child
  icon?: Child
  /** The name of the site. */
  site?: Child
  primaryColor?: string | undefined
  primaryTextColor?: string | undefined
}
/** What docsImage() draws, for an ImageResponse. */
export function DocsPicture({ title, description, icon, site, primaryColor = 'rgba(99,102,241,0.35)', primaryTextColor = 'rgb(165,180,252)' }: DocsPictureProps): HTMLElement {
  const line = (style: string, ...children: Child[]) => h('div', { style: 'display:flex;' + style }, ...children)
  return line(
    `flex-direction:column;width:100%;height:100%;padding:64px;color:white;background-color:rgb(12,12,14);background-image:linear-gradient(to top right, ${primaryColor}, rgba(12,12,14,0))`,
    line('font-size:76px;font-weight:800;line-height:1.1', title),
    description ? line('margin-top:28px;font-size:42px;line-height:1.35;color:rgba(240,240,240,0.75)', description) : '',
    line(`margin-top:auto;align-items:center;gap:20px;font-size:48px;font-weight:600;color:${primaryTextColor}`, icon ?? '', site ?? ''),
  )
}
/** The picture that a social network shows for a page. */
export function docsImage({ title, description, icon, site, primaryColor, primaryTextColor, ...options }: DocsPictureProps & ImageOptions): ImageResponse {
  return new ImageResponse(DocsPicture({ title, description, icon, site, primaryColor, primaryTextColor }), { width: 1200, height: 630, ...options })
}
