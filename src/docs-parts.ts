// The screens of a documentation, once for the elements of Tessurix and once for the ones of React. Everything comes ready in the HTML:
// the menu, the notices and the lists open with elements of the browser. docs-client.ts adds the search, the tabs and the copies.
import { type Docs, docsAt, findNeighbour, type FolderNode, getBreadcrumbItems, type PageNode, type PageTree, rootOf, type TocItem, type TreeNode } from './docs.js'
import { clsx } from './classes.js'
import type { ThemeOptions } from './theme.js'

// biome-ignore lint/suspicious/noExplicitAny: each element has its own attributes.
type Props = Record<string, any>
type Node = unknown
export interface Workshop<T> {
  /** createElement. Without a tag, only what is inside. */
  make(tag: string | undefined, props: Props | null, ...children: unknown[]): T
  link(props: Props, ...children: unknown[]): T
  image(props: Props): T
  /** The address of the page that is being drawn. */
  path(): string
  address(url: string): string
  theme(options: ThemeOptions): T
  /** Gives more attributes to the elements that a component made with data-td="kind". */
  mark(children: unknown, kind: string, change: (props: Props, index: number) => Props): unknown
}

export interface DocsLabels {
  search: string
  searchPlaceholder: string
  noResults: string
  close: string
  menu: string
  onThisPage: string
  noHeadings: string
  previous: string
  next: string
  lastUpdate: string
  editPage: string
  theme: string
  language: string
  copy: string
  copied: string
  copyMarkdown: string
  open: string
  skip: string
  property: string
  type: string
  default: string
  required: string
  parameters: string
  returns: string
  all: string
}
export const portuguese: DocsLabels = {
  search: 'Buscar',
  searchPlaceholder: 'Buscar na documentação',
  noResults: 'Nada encontrado',
  close: 'Fechar',
  menu: 'Menu',
  onThisPage: 'Nesta página',
  noHeadings: 'Sem títulos',
  previous: 'Página anterior',
  next: 'Próxima página',
  lastUpdate: 'Atualizada em',
  editPage: 'Editar no GitHub',
  theme: 'Trocar o tema',
  language: 'Idioma',
  copy: 'Copiar o código',
  copied: 'Copiado',
  copyMarkdown: 'Copiar em Markdown',
  open: 'Abrir',
  skip: 'Ir para o conteúdo',
  property: 'Propriedade',
  type: 'Tipo',
  default: 'Padrão',
  required: 'obrigatório',
  parameters: 'Parâmetros',
  returns: 'Devolve',
  all: 'Tudo',
}
export const english: DocsLabels = {
  search: 'Search',
  searchPlaceholder: 'Search the documentation',
  noResults: 'No results found',
  close: 'Close',
  menu: 'Menu',
  onThisPage: 'On this page',
  noHeadings: 'No headings',
  previous: 'Previous page',
  next: 'Next page',
  lastUpdate: 'Last updated on',
  editPage: 'Edit on GitHub',
  theme: 'Toggle theme',
  language: 'Language',
  copy: 'Copy the code',
  copied: 'Copied',
  copyMarkdown: 'Copy Markdown',
  open: 'Open',
  skip: 'Skip to the content',
  property: 'Prop',
  type: 'Type',
  default: 'Default',
  required: 'required',
  parameters: 'Parameters',
  returns: 'Returns',
  all: 'All',
}

type Active = 'url' | 'nested-url' | 'none' | undefined
interface BaseLink<N> {
  /** Only in the bar, only in the menu of small screens, or in both. Default: 'all'. */
  on?: 'menu' | 'nav' | 'all' | undefined
  icon?: N
  secondary?: boolean | undefined
}
interface PlainLink<N> extends BaseLink<N> {
  type?: 'main' | 'button' | undefined
  text: N
  description?: N
  url: string
  active?: Active
  external?: boolean | undefined
}
interface IconLink<N> extends BaseLink<N> {
  type: 'icon'
  label?: string | undefined
  text: N
  url: string
  active?: Active
  external?: boolean | undefined
}
interface MenuLink<N> extends BaseLink<N> {
  type: 'menu'
  text: N
  url?: string | undefined
  active?: Active
  external?: boolean | undefined
  items: (PlainLink<N> | { type: 'custom'; children: N })[]
}
interface CustomLink<N> extends BaseLink<N> {
  type: 'custom'
  children: N
}
export type LinkItem<N> = PlainLink<N> | IconLink<N> | MenuLink<N> | CustomLink<N>
export interface NavOptions<N> {
  enabled?: boolean | undefined
  children?: N
  title?: N
  /** Default: '/'. */
  url?: string | undefined
  transparentMode?: 'always' | 'top' | 'none' | undefined
}
export interface BaseLayoutProps<N> {
  githubUrl?: string | undefined
  links?: LinkItem<N>[] | undefined
  nav?: NavOptions<N> | undefined
  themeSwitch?: { enabled?: boolean | undefined } | undefined
  searchToggle?: { enabled?: boolean | undefined } | undefined
  labels?: Partial<DocsLabels> | undefined
  children?: N
}
export interface LayoutTab<N> {
  title: N
  url: string
  /** The other addresses of the part. */
  urls?: Set<string> | undefined
  icon?: N
  description?: N
}
export interface SidebarOptions<N> {
  enabled?: boolean | undefined
  /** How many levels of folders start open. Default: 0, only the ones of the page. */
  defaultOpenLevel?: number | undefined
  banner?: N
  footer?: N
  collapsible?: boolean | undefined
  className?: string | undefined
}
export interface DocsLayoutProps<N> extends BaseLayoutProps<N> {
  tree: PageTree
  sidebar?: SidebarOptions<N> | undefined
  /** The parts of the documentation: by default, the folders with "root": true. */
  tabs?: LayoutTab<N>[] | { transform?: ((option: LayoutTab<N>, node: FolderNode) => LayoutTab<N> | null) | undefined } | false | undefined
  tabMode?: 'top' | 'auto' | undefined
  containerProps?: Props | undefined
}
export interface DocsPageProps<N> {
  toc?: TocItem[] | undefined
  /** Without the column of headings. */
  full?: boolean | undefined
  /** Default: the menu of the documentation that has the page. */
  tree?: PageTree | undefined
  labels?: Partial<DocsLabels> | undefined
  footer?: { enabled?: boolean | undefined; items?: { previous?: PageNode | undefined; next?: PageNode | undefined } | undefined; children?: N } | undefined
  breadcrumb?: { enabled?: boolean | undefined; includeRoot?: boolean | { url: string } | undefined; includePage?: boolean | undefined; includeSeparator?: boolean | undefined } | undefined
  tableOfContent?: { enabled?: boolean | undefined; header?: N; footer?: N; style?: 'normal' | 'clerk' | undefined; single?: boolean | undefined } | undefined
  tableOfContentPopover?: { enabled?: boolean | undefined; header?: N; footer?: N; style?: 'normal' | 'clerk' | undefined } | undefined
  className?: string | undefined
  class?: string | undefined
  id?: string | undefined
  children?: N
}
export interface DocsSearchOptions {
  enabled?: boolean | undefined
  /** ⌘K or Ctrl+K, and /. false for none. */
  hotKey?: boolean | undefined
  /** What appears before a word is typed: [name, address]. */
  links?: [string, string][] | undefined
  options?:
    | {
        /** 'static' downloads the whole index from the api and searches in the browser. Default: 'fetch'. */
        type?: 'fetch' | 'static' | undefined
        /** Default: '/api/search'. */
        api?: string | undefined
        tags?: { name: string; value: string }[] | undefined
        defaultTag?: string | undefined
        allowClear?: boolean | undefined
        delayMs?: number | undefined
      }
    | undefined
}
export interface RootProviderProps<N> {
  children?: N
  search?: DocsSearchOptions | undefined
  theme?: (ThemeOptions & { enabled?: boolean | undefined }) | undefined
  i18n?: { locale?: string | undefined } | undefined
  dir?: 'ltr' | 'rtl' | undefined
  labels?: Partial<DocsLabels> | undefined
}
export interface TypeNode<N> {
  description?: N
  type: N
  typeDescription?: N
  typeDescriptionLink?: string | undefined
  default?: N
  required?: boolean | undefined
  deprecated?: boolean | undefined
  parameters?: { name: string; description: N }[] | undefined
  returns?: N
}

const icons = {
  search: ['M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16', 'm21 21-4.3-4.3'],
  menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  close: ['M18 6 6 18', 'm6 6 12 12'],
  right: ['m9 18 6-6-6-6'],
  left: ['m15 18-6-6 6-6'],
  down: ['m6 9 6 6 6-6'],
  sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8', 'M12 2v2', 'M12 20v2', 'm4.9 4.9 1.4 1.4', 'm17.7 17.7 1.4 1.4', 'M2 12h2', 'M20 12h2', 'm6.3 17.7-1.4 1.4', 'm19.1 4.9-1.4 1.4'],
  moon: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9'],
  copy: ['M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2', 'M4 16a2 2 0 0 1-2-2V4c0-1.1.9-2 2-2h10a2 2 0 0 1 2 2'],
  check: ['M20 6 9 17l-5-5'],
  link: ['M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7', 'M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'],
  out: ['M7 17 17 7', 'M7 7h10v10'],
  list: ['M15 18H3', 'M17 6H3', 'M21 12H3'],
  languages: ['m5 8 6 6', 'm4 14 6-6 2-3', 'M2 5h12', 'M7 2h1', 'm22 22-5-10-5 10', 'M14 18h6'],
  edit: ['M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'],
  file: ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z', 'M14 2v4a2 2 0 0 0 2 2h4'],
  folder: ['M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'],
  info: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20', 'M12 16v-4', 'M12 8h.01'],
  warn: ['m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3', 'M12 9v4', 'M12 17h.01'],
  error: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20', 'm15 9-6 6', 'm9 9 6 6'],
  success: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20', 'm9 12 2 2 4-4'],
  idea: ['M15 14c.2-1 .7-1.7 1.5-2.5A5.5 5.5 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5', 'M9 18h6', 'M10 22h4'],
}
type Icon = keyof typeof icons
const github =
  'M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2 0 1.9 1.2 1.9 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8 0 3.2.9.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1 .9 2.2v3.3c0 .3.1.7.8.6A12 12 0 0 0 12 .3'
const outside = (url: string) => /^([a-z][\w+.-]*:|\/\/)/i.test(url)
const trim = (url: string) => (url.length > 1 ? url.replace(/\/(?=$|[?#])/, '').replace(/[?#].*$/s, '') : url)
const isActive = (url: string, path: string, nested = false) => trim(url) === trim(path) || (nested && trim(path).startsWith(trim(url) + '/'))
/** true and 'true' in a text of MDX. */
const on = (value: unknown, usual = true) => (value === undefined ? usual : value !== false && value !== 'false')

export function docsParts<T>({ make: m, link, image, path, address, theme, mark }: Workshop<T>) {
  const icon = (name: Icon): T => m('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', className: 'td-icon' }, ...icons[name].map((d) => m('path', { d, key: d })))
  const brand = (): T => m('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true', className: 'td-icon' }, m('path', { d: github }))
  const here = () => {
    const url = path()
    return { url, ...(docsAt(url) ?? {}) }
  }
  const words = (given: Partial<DocsLabels> | undefined, docs: Docs | undefined, locale?: string): DocsLabels => ({ ...portuguese, ...docs?.labels(locale), ...given })
  const join = (props: Props, name: string) => clsx(name, props.class, props.className)
  const rest = ({ class: _class, className: _className, children: _children, ...props }: Props) => props

  /** A link of the site, or of another one in a new window. */
  const anchor = (props: Props, ...children: unknown[]): T => {
    const { external, ...more } = props
    const href = String(props.href ?? '')
    if (external ?? outside(href)) return m('a', { rel: 'noreferrer noopener', target: '_blank', ...more }, ...children)
    return href && !href.startsWith('#') ? link(more, ...children) : m('a', more, ...children)
  }

  // ---- the menu

  function sideNode(node: TreeNode, url: string, level: number, open: number, key: number): Node {
    if (node.type === 'separator') return m('p', { key, className: 'td-side-title' }, node.icon, node.name)
    if (node.type === 'page') return sideLink(node, url, key)
    const start = node.root ? firstPage(node) : undefined
    // It has a menu of its own.
    if (start) return anchor({ key, href: start, className: 'td-side-link' }, node.icon, node.name, m('span', { className: 'td-space' }), icon('right'))
    const inside = holds(node, url)
    const children = m('div', { className: 'td-side-children', key: 'c' }, ...node.children.map((child, i) => sideNode(child, url, level + 1, open, i)))
    const title = node.index ? sideLink(node.index, url, 0, node.name, node.icon) : m('span', { className: 'td-side-name' }, node.icon, node.name)
    if (node.collapsible === false) return m('div', { key, className: 'td-side-folder' }, title, children)
    return m('details', { key, className: 'td-side-folder', open: inside || (node.defaultOpen ?? level < open) }, m('summary', null, title, m('span', { className: 'td-chevron' }, icon('right'))), children)
  }
  const sideLink = (node: PageNode, url: string, key: number, name: Node = node.name, image: Node = node.icon): T =>
    anchor({ key, href: node.url, className: 'td-side-link', ...(node.external && { external: true }), ...(isActive(node.url, url) && { 'aria-current': 'page' }) }, image, name, node.external && icon('out'))
  const holds = (folder: { index?: PageNode | undefined; children: TreeNode[] }, url: string): boolean =>
    (!!folder.index && isActive(folder.index.url, url)) || folder.children.some((node) => (node.type === 'page' ? isActive(node.url, url) : node.type === 'folder' && holds(node, url)))
  const firstPage = (node: FolderNode): string | undefined => {
    if (node.index) return node.index.url
    for (const child of node.children) {
      const found = child.type === 'page' && !child.external ? child.url : child.type === 'folder' ? firstPage(child) : undefined
      if (found) return found
    }
    return
  }
  const rootsOf = (nodes: readonly TreeNode[]): FolderNode[] => nodes.flatMap((node) => (node.type === 'folder' ? [...(node.root ? [node] : []), ...rootsOf(node.children)] : []))

  // ---- the links of the site

  const linkContent = (item: LinkItem<Node>): Node[] => ('text' in item ? [item.icon, item.text] : [])
  function navLink(item: LinkItem<Node>, url: string, key: number): Node {
    if (item.type === 'custom') return m('div', { key }, item.children)
    if (item.type === 'menu')
      return m(
        'details',
        { key, className: 'td-menu', 'data-td-close': '' },
        m('summary', null, ...linkContent(item), icon('down')),
        m('div', { className: 'td-menu-items' }, ...item.items.map((child, i) => ('children' in child ? m('div', { key: i }, child.children) : navLink(child, url, i)))),
      )
    const active = item.active !== 'none' && isActive(item.url, url, item.active === 'nested-url')
    return anchor(
      {
        key,
        href: item.url,
        className: clsx(item.type === 'icon' ? 'td-icon-button' : item.type === 'button' ? 'td-button' : 'td-nav-link', item.secondary && 'td-secondary'),
        ...(item.external !== undefined && { external: item.external }),
        ...(item.active !== 'none' && { 'data-td-active': item.active ?? 'url' }),
        ...(active && { 'aria-current': 'page' }),
        ...(item.type === 'icon' && { 'aria-label': item.label ?? (typeof item.text === 'string' ? item.text : undefined) }),
      },
      ...(item.type === 'icon' ? [item.icon] : linkContent(item)),
      'description' in item && item.description ? m('small', null, item.description) : undefined,
    )
  }
  const allLinks = (props: BaseLayoutProps<Node>): LinkItem<Node>[] => [...(props.links ?? []), ...(props.githubUrl ? [{ type: 'icon' as const, url: props.githubUrl, text: 'GitHub', label: 'GitHub', icon: brand(), external: true, secondary: true, active: 'none' as const }] : [])]
  const homeLink = (nav: NavOptions<Node> = {}): T => link({ href: nav.url ?? '/', className: 'td-brand' }, nav.title ?? 'Docs')

  function SearchToggle({ labels, small }: { labels: DocsLabels; small?: boolean }): T {
    return small
      ? m('button', { type: 'button', className: 'td-icon-button', 'data-td-search': '', 'aria-label': labels.search }, icon('search'))
      : m('button', { type: 'button', className: 'td-search-button', 'data-td-search': '' }, icon('search'), labels.search, m('kbd', { 'data-td-key': '' }, 'Ctrl K'))
  }
  const ThemeToggle = ({ labels }: { labels: DocsLabels }): T => m('button', { type: 'button', className: 'td-icon-button td-theme', 'data-td-theme': '', 'aria-label': labels.theme }, icon('sun'), icon('moon'))
  function LanguageMenu({ docs, url, locale, labels }: { docs: Docs | undefined; url: string; locale: string | undefined; labels: DocsLabels }): Node {
    const { i18n } = docs ?? {}
    if (!docs || !i18n || i18n.languages.length < 2) return
    const page = docs.getPageByUrl(url)
    return m(
      'details',
      { className: 'td-menu td-languages', 'data-td-close': '' },
      m('summary', { 'aria-label': labels.language }, icon('languages')),
      m('div', { className: 'td-menu-items' }, ...i18n.languages.map((language) => link({ key: language, href: (page && docs.getPage(page.slugs, language)?.url) ?? docs.getPages(language)[0]?.url ?? url, hrefLang: language, lang: language, className: 'td-nav-link', 'data-td-language': language, ...(language === locale && { 'aria-current': 'true' }) }, i18n.names?.[language] ?? language))),
    )
  }

  function DocsLayout(props: DocsLayoutProps<Node>): T {
    const { tree, nav = {}, sidebar = {}, tabs, tabMode = 'auto', containerProps = {}, children } = props
    const { url, docs, page } = here()
    const labels = words(props.labels, docs, page?.locale)
    const links = allLinks(props)
    const roots = rootsOf(tree.children)
    const active = rootOf(tree, url)
    const change = tabs && !Array.isArray(tabs) ? tabs.transform : undefined
    const parts: LayoutTab<Node>[] =
      tabs === false
        ? []
        : Array.isArray(tabs)
          ? tabs
          : roots.flatMap((node) => {
              const part: LayoutTab<Node> = { title: node.name, icon: node.icon, description: node.description, url: firstPage(node) ?? '/' }
              const own = change ? change(part, node) : part
              return own ? [{ ...own, urls: own.urls ?? new Set(pagesOf(node)) }] : []
            })
    // What is out of the parts is one too, with the name of the menu.
    const outer = pagesOut(tree.children)
    if (parts.length && tabs !== false && !Array.isArray(tabs) && outer[0]) parts.unshift({ title: tree.name, description: tree.description, url: outer[0], urls: new Set(outer) })
    const current = [...parts].reverse().find((part) => (part.urls ? part.urls.has(trim(url)) : isActive(part.url, url, true)))
    const partLink = (part: LayoutTab<Node>, i: number) =>
      anchor({ key: i, href: part.url, className: 'td-part', ...(part === current && { 'aria-current': 'true' }), 'data-td-part': [...(part.urls ?? [part.url])].map(address).join(' ') }, part.icon, m('span', null, m('strong', null, part.title), part.description ? m('small', null, part.description) : undefined))
    const lists = [undefined, ...roots].map((root, i) => {
      const nodes = root ? [...(root.index ? [root.index] : []), ...root.children] : tree.children
      const shown = root ? root === active : active === tree
      return m('div', { key: i, className: 'td-side-list', hidden: !shown, 'data-td-root': '' }, ...nodes.map((node, k) => sideNode(node, url, 0, sidebar.defaultOpenLevel ?? 0, k)))
    })
    const tools = [
      LanguageMenu({ docs, url, locale: page?.locale, labels }),
      on(props.themeSwitch?.enabled) ? ThemeToggle({ labels }) : undefined,
    ]
    const search = on(props.searchToggle?.enabled)
    return m(
      'div',
      { ...rest(containerProps), id: containerProps.id ?? 'nd-docs-layout', className: join(containerProps, 'td-layout'), 'data-sidebar': String(on(sidebar.enabled)) },
      m('a', { href: '#nd-page', className: 'td-skip' }, labels.skip),
      on(nav.enabled)
        ? m('header', { className: 'td-bar', id: 'nd-subnav' }, homeLink(nav), m('div', { className: 'td-bar-children' }, nav.children), search ? SearchToggle({ labels, small: true }) : undefined, on(sidebar.enabled) ? m('button', { type: 'button', className: 'td-icon-button', popoverTarget: 'nd-sidebar', 'aria-label': labels.menu }, icon('menu')) : undefined)
        : undefined,
      on(sidebar.enabled)
        ? m(
            'aside',
            { id: 'nd-sidebar', className: clsx('td-sidebar', sidebar.className), popover: 'auto', 'aria-label': labels.menu },
            m('div', { className: 'td-side-top' }, m('div', { className: 'td-side-head' }, homeLink(nav), nav.children, m('button', { type: 'button', className: 'td-icon-button td-small', popoverTarget: 'nd-sidebar', popoverTargetAction: 'hide', 'aria-label': labels.close }, icon('close'))), search ? SearchToggle({ labels }) : undefined, sidebar.banner, parts.length && tabMode === 'auto' ? m('details', { className: 'td-menu td-parts', 'data-td-close': '' }, m('summary', null, m('span', { 'data-td-part-name': '' }, (current ?? parts[0])?.title), icon('down')), m('div', { className: 'td-menu-items' }, ...parts.map(partLink))) : undefined),
            m('nav', { className: 'td-side-nav', 'aria-label': tree.name }, ...links.filter((item) => item.type !== 'icon' && item.on !== 'nav').map((item, i) => navLink(item, url, i)), ...lists),
            m('div', { className: 'td-side-foot' }, ...links.filter((item) => item.type === 'icon').map((item, i) => navLink(item, url, i)), sidebar.footer, m('span', { className: 'td-space' }), ...tools),
          )
        : undefined,
      m('div', { className: 'td-main' }, parts.length && tabMode === 'top' ? m('nav', { className: 'td-top-parts' }, ...parts.map(partLink)) : undefined, children),
    )
  }
  const pagesOut = (nodes: readonly TreeNode[]): string[] => nodes.flatMap((node) => (node.type === 'page' ? (node.external ? [] : [node.url]) : node.type === 'folder' && !node.root ? [...(node.index ? [node.index.url] : []), ...pagesOut(node.children)] : []))
  const pagesOf = (node: FolderNode): string[] => [...(node.index ? [node.index.url] : []), ...node.children.flatMap((child) => (child.type === 'page' ? [child.url] : child.type === 'folder' ? pagesOf(child) : []))]

  function HomeLayout(props: BaseLayoutProps<Node> & Props): T {
    const { nav = {}, links: _links, githubUrl: _githubUrl, themeSwitch, searchToggle, labels: given, children, ...more } = props
    const { url, docs, page } = here()
    const labels = words(given, docs, page?.locale)
    const links = allLinks(props)
    const shown = links.filter((item) => item.on !== 'menu')
    const main = (item: LinkItem<Node>) => !item.secondary && item.type !== 'icon'
    return m(
      undefined,
      null,
      on(nav.enabled)
        ? m(
            'header',
            { id: 'nd-nav', className: 'td-home-bar', 'data-transparent': nav.transparentMode ?? 'none', key: 'bar' },
            m(
              'nav',
              null,
              homeLink(nav),
              nav.children,
              m('div', { className: 'td-wide' }, ...shown.filter(main).map((item, i) => navLink(item, url, i))),
              m('span', { className: 'td-space' }),
              on(searchToggle?.enabled) ? m('div', { className: 'td-wide' }, SearchToggle({ labels })) : undefined,
              on(searchToggle?.enabled) ? m('div', { className: 'td-narrow' }, SearchToggle({ labels, small: true })) : undefined,
              LanguageMenu({ docs, url, locale: page?.locale, labels }),
              on(themeSwitch?.enabled) ? ThemeToggle({ labels }) : undefined,
              m('div', { className: 'td-wide' }, ...shown.filter((item) => !main(item)).map((item, i) => navLink(item, url, i))),
              links.length ? m('details', { className: 'td-menu td-narrow', 'data-td-close': '' }, m('summary', { 'aria-label': labels.menu }, icon('menu')), m('div', { className: 'td-menu-items' }, ...links.filter((item) => item.on !== 'nav').map((item, i) => navLink(item, url, i)))) : undefined,
            ),
          )
        : undefined,
      m('main', { ...rest(more), id: more.id ?? 'nd-home-layout', className: join(more, 'td-home'), key: 'main' }, children),
    )
  }

  // ---- the page

  const tocLinks = (toc: TocItem[], style: string | undefined): T => {
    const least = Math.min(...toc.map((item) => item.depth))
    return m('ul', { className: 'td-toc-list', 'data-style': style ?? 'normal' }, ...toc.map((item, i) => m('li', { key: i }, m('a', { href: item.url, 'data-td-toc': '', style: { '--level': String(item.depth - least) } }, item.title))))
  }
  function Breadcrumb({ tree, ...options }: { tree?: PageTree | undefined } & NonNullable<DocsPageProps<Node>['breadcrumb']> = {}): Node {
    const { url, docs, page } = here()
    const own = tree ?? docs?.getPageTree(page?.locale)
    const items = own ? getBreadcrumbItems(url, own, options) : []
    if (!items.length) return
    return m('nav', { className: 'td-breadcrumb', 'aria-label': 'breadcrumb' }, ...items.flatMap((item, i) => [...(i ? [m('span', { key: 's' + i, className: 'td-chevron', 'aria-hidden': 'true' }, icon('right'))] : []), item.url ? link({ key: i, href: item.url }, item.name) : m('span', { key: i }, item.name)]))
  }
  function PageFooter({ tree, items, children, labels: given }: { tree?: PageTree | undefined; labels?: Partial<DocsLabels> | undefined } & NonNullable<DocsPageProps<Node>['footer']> = {}): Node {
    const { url, docs, page } = here()
    const labels = words(given, docs, page?.locale)
    const own = tree ?? docs?.getPageTree(page?.locale)
    const { previous, next } = items ?? (own ? findNeighbour(own, url) : {})
    if (!previous && !next && !children) return
    const side = (node: PageNode | undefined, label: string, name: 'left' | 'right') => node && anchor({ key: name, href: node.url, className: 'td-' + name, ...(node.external && { external: true }) }, m('strong', null, name === 'left' ? icon('left') : undefined, node.name, name === 'right' ? icon('right') : undefined), m('small', null, node.description ?? label))
    return m(undefined, null, m('nav', { key: 'nav', className: 'td-neighbours' }, side(previous, labels.previous, 'left'), side(next, labels.next, 'right')), children)
  }
  function DocsPage(props: DocsPageProps<Node> & Props): T {
    const { toc = [], full, tree, labels: given, footer = {}, breadcrumb = {}, tableOfContent = {}, tableOfContentPopover = {}, children, ...more } = props
    const { docs, page } = here()
    const labels = words(given, docs, page?.locale)
    const others = page && docs?.i18n?.languages.map((language) => [language, address(docs.getPage(page.slugs, language)?.url ?? page.url)])
    const side = on(tableOfContent.enabled, !full)
    const small = on(tableOfContentPopover.enabled) && (toc.length > 0 || tableOfContentPopover.header || tableOfContentPopover.footer)
    return m(
      'div',
      { className: 'td-page-row', 'data-full': String(!!full), ...(others && { 'data-td-languages': JSON.stringify(Object.fromEntries(others)) }) },
      m(
        'div',
        { className: 'td-page-column' },
        small ? m('details', { className: 'td-toc-small', 'data-td-close': '' }, m('summary', null, icon('list'), labels.onThisPage, m('span', { 'data-td-toc-now': '' }), icon('down')), m('div', null, tableOfContentPopover.header, tocLinks(toc, tableOfContentPopover.style), tableOfContentPopover.footer)) : undefined,
        m('article', { ...rest(more), id: more.id ?? 'nd-page', className: join(more, 'td-page') }, on(breadcrumb.enabled) ? Breadcrumb({ tree, ...breadcrumb }) : undefined, children, on(footer.enabled) ? PageFooter({ tree, labels: given, ...footer }) : undefined),
      ),
      side ? m('aside', { id: 'nd-toc', className: 'td-toc', 'aria-label': labels.onThisPage, ...(tableOfContent.single && { 'data-single': '' }) }, tableOfContent.header, m('p', { className: 'td-toc-title' }, icon('list'), labels.onThisPage), toc.length ? tocLinks(toc, tableOfContent.style) : m('p', { className: 'td-none' }, labels.noHeadings), tableOfContent.footer) : undefined,
    )
  }
  const simple = (tag: string, name: string) => (props: Props): T => m(tag, { ...rest(props), className: join(props, name) }, props.children)
  const DocsDescription = (props: Props): Node => (props.children === undefined || props.children === null ? undefined : simple('p', 'td-description')(props))
  function PageLastUpdate({ date, labels, ...props }: { date: Date | string | number; labels?: Partial<DocsLabels> | undefined } & Props): T {
    const { docs, page } = here()
    const day = new Date(date)
    // The same text for every reader: the browser does not write it again.
    const text = new Intl.DateTimeFormat(page?.locale ?? (words(labels, docs).lastUpdate === english.lastUpdate ? 'en' : 'pt-BR'), { dateStyle: 'medium', timeZone: 'UTC' }).format(day)
    return m('p', { ...rest(props), className: join(props, 'td-small-text') }, words(labels, docs, page?.locale).lastUpdate + ' ', m('time', { dateTime: day.toISOString() }, text))
  }
  function EditOnGitHub(props: Props): T {
    const { docs, page } = here()
    const labels = words(props.labels, docs, page?.locale)
    const { labels: _labels, ...more } = rest(props)
    return m('a', { target: '_blank', rel: 'noreferrer noopener', ...more, className: join(props, 'td-button td-quiet') }, ...(props.children ? [props.children] : [icon('edit'), labels.editPage]))
  }
  function MarkdownCopyButton({ markdownUrl, labels: given, ...props }: { markdownUrl: string; labels?: Partial<DocsLabels> | undefined } & Props): T {
    const { docs, page } = here()
    const labels = words(given, docs, page?.locale)
    return m('button', { type: 'button', ...rest(props), className: join(props, 'td-button td-quiet'), 'data-td-copy-url': address(markdownUrl), 'data-copied': labels.copied }, icon('copy'), props.children ?? labels.copyMarkdown)
  }
  function ViewOptionsPopover({ markdownUrl, githubUrl, labels: given }: { markdownUrl: string; githubUrl?: string | undefined; labels?: Partial<DocsLabels> | undefined }): T {
    const { docs, page } = here()
    const labels = words(given, docs, page?.locale)
    return m('details', { className: 'td-menu', 'data-td-close': '' }, m('summary', { className: 'td-button td-quiet' }, labels.open, icon('down')), m('div', { className: 'td-menu-items' }, githubUrl ? m('a', { href: githubUrl, target: '_blank', rel: 'noreferrer noopener', className: 'td-nav-link' }, brand(), 'GitHub') : undefined, m('a', { href: address(markdownUrl), target: '_blank', rel: 'noreferrer', className: 'td-nav-link' }, icon('file'), 'Markdown')))
  }

  function RootProvider({ children, search = {}, theme: look = {}, i18n, dir, labels: given }: RootProviderProps<Node>): T {
    const { docs, page } = here()
    const labels = words(given, docs, i18n?.locale ?? page?.locale)
    const { enabled, ...rules } = look
    const { type = 'fetch', api = '/api/search', tags = [], defaultTag, allowClear, delayMs } = search.options ?? {}
    const locale = i18n?.locale ?? page?.locale
    return m(
      undefined,
      null,
      on(enabled) ? theme({ attribute: 'class', defaultTheme: 'system', enableSystem: true, disableTransitionOnChange: true, ...rules }) : undefined,
      dir ? m('div', { dir, key: 'page', className: 'td-contents' }, children) : children,
      on(search.enabled)
        ? m(
            'dialog',
            { key: 'search', className: 'td-search', 'aria-label': labels.search, 'data-td-search-dialog': '', 'data-type': type, 'data-api': address(api), 'data-delay': String(delayMs ?? 100), 'data-hot-key': String(on(search.hotKey)), ...(locale && { 'data-locale': locale }) },
            m('form', { method: 'dialog' }, icon('search'), m('input', { type: 'search', name: 'query', autoComplete: 'off', spellCheck: 'false', placeholder: labels.searchPlaceholder, 'aria-label': labels.searchPlaceholder, role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'td-results', 'aria-autocomplete': 'list' }), m('button', { type: 'button', className: 'td-key', 'data-td-close-search': '', 'aria-label': labels.close }, 'Esc')),
            tags.length ? m('div', { className: 'td-tags', role: 'group' }, ...(allowClear || !defaultTag ? [{ name: labels.all, value: '' }, ...tags] : tags).map((tag) => m('button', { key: tag.value, type: 'button', 'data-td-tag': tag.value, 'aria-pressed': String((defaultTag ?? '') === tag.value) }, tag.name))) : undefined,
            m('ul', { id: 'td-results', role: 'listbox', 'aria-label': labels.search }, ...(search.links ?? []).map(([name, href]) => m('li', { key: href, role: 'option', 'data-kind': 'page', 'aria-selected': 'false' }, link({ href, tabIndex: -1 }, name)))),
            m('p', { className: 'td-none', role: 'status', hidden: true }, labels.noResults),
          )
        : undefined,
    )
  }

  // ---- inside of a text

  const heading = (tag: string) => (props: Props): T => (props.id ? m(tag, { ...rest(props), className: join(props, 'td-heading') }, m('a', { href: '#' + props.id }, props.children), m('span', { className: 'td-anchor', 'aria-hidden': 'true' }, icon('link'))) : m(tag, { ...rest(props), className: join(props, '') || undefined }, props.children))
  const Pre = (props: Props): T => m('pre', { ...rest(props), className: join(props, 'td-pre') }, props.children)
  function CodeBlock(props: Props): T {
    const { title, icon: image, allowCopy, keepBackground, viewportProps, Actions, labels: given, tabIndex: _tab, tabindex: _tab2, ...more } = rest(props)
    const { docs, page } = here()
    const labels = words(given, docs, page?.locale)
    const copy = on(allowCopy) ? m('button', { key: 'copy', type: 'button', className: 'td-copy', 'data-td-copy': '', 'aria-label': labels.copy, 'data-copied': labels.copied }, icon('copy'), icon('check')) : undefined
    const start = more['data-line-numbers-start']
    const actions = Actions ? Actions({ className: 'td-code-actions', children: copy }) : m('div', { className: 'td-code-actions' }, copy)
    return m('figure', { dir: 'ltr', ...more, className: join(props, clsx('td-code', on(keepBackground, false) && 'td-own-background')), ...(start && { style: { ...(typeof more.style === 'object' ? more.style : {}), '--start': String(Number(start) - 1) } }) }, title ? m('figcaption', null, image ?? icon('file'), m('span', null, title)) : undefined, actions, m('div', { tabIndex: 0, role: 'region', 'aria-label': typeof title === 'string' && title ? title : labels.copy, ...viewportProps, className: 'td-code-view' }, props.children))
  }
  /** <pre> of a text: the element is inside of its frame. */
  function pre(props: Props): T {
    const { style, title, icon: image, ...more } = rest(props)
    const frame = Object.fromEntries(Object.entries(more).filter(([name]) => name.startsWith('data-')))
    return CodeBlock({ ...frame, title, icon: image, className: join(props, ''), children: m('pre', { className: clsx('td-pre', props.class, props.className), ...(style && { style }) }, props.children) })
  }
  const slugOf = (value: unknown) => String(value).toLowerCase().replaceAll(/\s+/g, '-')
  const tabButton = (value: string, name: Node, active: boolean, key?: number): T => m('button', { ...(key !== undefined && { key }), type: 'button', role: 'tab', 'data-td': 'tab', 'data-value': value, 'aria-selected': String(active), tabIndex: active ? 0 : -1 }, name)
  function Tabs(props: Props): T {
    const { items, label, defaultIndex, defaultValue, groupId, persist, updateAnchor, ...more } = rest(props)
    const list = items as string[] | undefined
    const first = defaultValue === undefined ? (list ? slugOf(list[Number(defaultIndex ?? 0)]) : undefined) : list ? slugOf(defaultValue) : String(defaultValue)
    const panel = (own: Props, index: number): Props => {
      const value = own['data-value'] ?? (list ? slugOf(list[index]) : String(index))
      return { 'data-value': value, hidden: first !== undefined && value !== first }
    }
    const content = mark(mark(props.children, 'panel', panel), 'tab', (own) => ({ 'aria-selected': String(own['data-value'] === first), tabIndex: own['data-value'] === first ? 0 : -1 }))
    return m(
      'div',
      { ...more, className: join(props, 'td-tabs'), 'data-td-tabs': '', ...(groupId && { 'data-group': groupId }), ...(on(persist, false) && { 'data-persist': '' }), ...(on(updateAnchor, false) && { 'data-anchor': '' }) },
      list ? m('div', { role: 'tablist', className: 'td-tab-list', key: 'list' }, label ? m('span', { className: 'td-tab-label' }, label) : undefined, ...list.map((name, i) => tabButton(slugOf(name), name, slugOf(name) === first, i))) : undefined,
      content,
    )
  }
  const TabsList = (props: Props): T => m('div', { role: 'tablist', ...rest(props), className: join(props, 'td-tab-list'), 'data-td': 'tablist' }, props.children)
  const TabsTrigger = (props: Props): T => {
    const { value, ...more } = rest(props)
    return m('button', { type: 'button', role: 'tab', ...more, className: join(props, '') || undefined, 'data-td': 'tab', 'data-value': String(value), 'aria-selected': 'false', tabIndex: -1 }, props.children)
  }
  const Tab = (props: Props): T => {
    const { value, ...more } = rest(props)
    return m('div', { role: 'tabpanel', ...more, className: join(props, 'td-panel'), 'data-td': 'panel', ...(value !== undefined && { 'data-value': slugOf(value) }) }, props.children)
  }
  const TabsContent = (props: Props): T => Tab({ ...props, value: undefined, 'data-value': String(props.value) })
  const CodeBlockTabs = (props: Props): T => Tabs({ persist: props.groupId !== undefined, ...props, className: join(props, 'td-code-tabs') })

  function Callout({ type = 'info', title, icon: image, ...props }: Props): T {
    const kind = type === 'warning' ? 'warn' : type === 'tip' ? 'info' : type
    return m('div', { ...rest(props), className: join(props, 'td-callout'), 'data-type': kind, role: 'note' }, image ?? icon((kind in icons ? kind : 'info') as Icon), m('div', null, title ? m('p', { className: 'td-callout-title' }, title) : undefined, m('div', { className: 'td-callout-text' }, props.children)))
  }
  const CalloutContainer = ({ type = 'info', icon: image, ...props }: Props): T => m('div', { ...rest(props), className: join(props, 'td-callout'), 'data-type': type === 'warning' ? 'warn' : type }, image ?? icon((type === 'warning' ? 'warn' : type) as Icon), m('div', null, props.children))
  function Card({ icon: image, title, description, href, external, ...props }: Props): T {
    const inside = [image ? m('div', { key: 'i', className: 'td-card-icon' }, image) : undefined, m('h3', { key: 't' }, title), description ? m('p', { key: 'd' }, description) : undefined, props.children ? m('div', { key: 'c', className: 'td-card-text' }, props.children) : undefined]
    return href ? anchor({ ...rest(props), href, ...(external !== undefined && { external: on(external) }), className: join(props, 'td-card') }, ...inside) : m('div', { ...rest(props), className: join(props, 'td-card') }, ...inside)
  }
  function Accordions({ type = 'single', collapsible: _collapsible, defaultValue, ...props }: Props): T {
    const open = [defaultValue ?? []].flat()
    return m('div', { ...rest(props), className: join(props, 'td-accordions'), ...(type === 'single' && { 'data-td-single': '' }) }, mark(props.children, 'accordion', (own) => (open.includes(own['data-value']) ? { open: true } : {})))
  }
  const Accordion = ({ title, value, id, ...props }: Props): T => m('details', { ...rest(props), ...(id && { id }), className: join(props, 'td-accordion'), 'data-td': 'accordion', 'data-value': value ?? (typeof title === 'string' ? title : (id ?? '')) }, m('summary', null, m('span', { className: 'td-chevron' }, icon('right')), title), m('div', null, props.children))
  const Folder = ({ name, defaultOpen, disabled, ...props }: Props): T => (on(disabled, false) ? File({ name, icon: icon('folder') }) : m('details', { ...rest(props), className: join(props, 'td-folder'), open: on(defaultOpen, false) }, m('summary', null, icon('folder'), name), m('div', null, props.children)))
  const File = ({ name, icon: image, ...props }: Props): T => m('div', { ...rest(props), className: join(props, 'td-file') }, image ?? icon('file'), name)
  function TypeTable({ type, id, labels: given, ...props }: { type: Record<string, TypeNode<Node>> } & Props): T {
    const { docs, page } = here()
    const labels = words(given, docs, page?.locale)
    const line = (name: string, value: Node) => (value === undefined || value === null ? undefined : m('div', { key: name }, m('dt', null, name), m('dd', null, value)))
    return m(
      'div',
      { ...rest(props), ...(id && { id }), className: join(props, 'td-types') },
      m('div', { className: 'td-types-head', key: 'head' }, m('span', null, labels.property), m('span', null, labels.type)),
      ...Object.entries(type).map(([name, node]) =>
        m(
          'details',
          { key: name, ...(id && { id: id + '-' + name }) },
          m('summary', null, m('code', { ...(node.deprecated && { 'data-deprecated': '' }) }, name, node.required ? undefined : '?'), m('code', null, node.type), icon('down')),
          m('div', null, node.description, m('dl', null, line(labels.type, node.typeDescription ? (node.typeDescriptionLink ? anchor({ href: node.typeDescriptionLink }, node.typeDescription) : m('code', null, node.typeDescription)) : node.typeDescriptionLink ? anchor({ href: node.typeDescriptionLink }, node.type) : undefined), line(labels.default, node.default === undefined ? undefined : m('code', null, node.default)), line(labels.parameters, node.parameters?.length ? m('ul', null, ...node.parameters.map((item) => m('li', { key: item.name }, m('code', null, item.name), ' - ', item.description))) : undefined), line(labels.returns, node.returns))),
        ),
      ),
    )
  }
  const pictured = (props: Props): Props => {
    const { className, class: name, ...more } = props
    return { ...more, className: clsx('td-image', name, className) }
  }
  /** A picture of the text: with its size, it is optimized. */
  const img = (props: Props): Node => (typeof props.src === 'object' || (props.width && props.height && !outside(String(props.src))) ? image({ sizes: '(max-width: 768px) 100vw, (max-width: 1200px) 70vw, 900px', alt: '', ...pictured(props), ...(props.width && { width: Number(props.width), height: Number(props.height) }) }) : m('img', { loading: 'lazy', decoding: 'async', ...pictured(props) }))
  const ImageZoom = ({ zoomInProps, caption, ...props }: Props): T => m('button', { type: 'button', className: 'td-zoom', 'data-td-zoom': zoomInProps?.src ? String(zoomInProps.src) : '', ...((caption ?? props.title) && typeof (caption ?? props.title) === 'string' && { 'data-caption': caption ?? props.title }) }, img(props))
  const table = (props: Props): T => m('div', { className: 'td-table', role: 'region', tabIndex: 0 }, m('table', { ...rest(props), ...(join(props, '') && { className: join(props, '') }) }, props.children))
  function Banner({ id, variant = 'normal', height, changeLayout: _changeLayout, rainbowColors, labels: given, ...props }: Props): T {
    const { docs } = here()
    const style = { ...(typeof props.style === 'object' ? props.style : {}), ...(height && { '--td-banner': height }), ...(rainbowColors && { '--td-rainbow': rainbowColors.join(',') }) }
    return m('div', { ...rest(props), style, ...(id && { id, 'data-td-banner': '' }), className: join(props, 'td-banner'), 'data-variant': variant }, props.children, id ? m('button', { type: 'button', 'aria-label': words(given, docs).close, 'data-td-hide': '' }, icon('close')) : undefined)
  }
  function InlineTOC({ items, labels: given, defaultOpen, ...props }: { items: TocItem[] } & Props): T {
    const { docs, page } = here()
    return m('details', { ...rest(props), className: join(props, 'td-inline-toc'), open: on(defaultOpen, false) }, m('summary', null, props.children ?? words(given, docs, page?.locale).onThisPage, icon('down')), tocLinks(items, undefined))
  }
  /** The links of a text by the files: [guia](./guia.mdx). */
  const createRelativeLink = (docs: Pick<Docs, 'resolveHref'>, page: { path: string; locale?: string | undefined }, Own?: (props: Props) => unknown) => (props: Props): Node => {
    const next = { ...props, ...(props.href && { href: docs.resolveHref(String(props.href), page) }) }
    return Own ? Own(next) : a(next)
  }
  const a = (props: Props): T => anchor({ ...rest(props), ...(join(props, '') && { className: join(props, '') }) }, props.children)

  const components = { CodeBlockTab: TabsContent, CodeBlockTabs, CodeBlockTabsList: TabsList, CodeBlockTabsTrigger: TabsTrigger, pre, Card, Cards: simple('div', 'td-cards'), a, img, h1: heading('h1'), h2: heading('h2'), h3: heading('h3'), h4: heading('h4'), h5: heading('h5'), h6: heading('h6'), table, Callout, CalloutContainer, CalloutTitle: simple('p', 'td-callout-title'), CalloutDescription: simple('div', 'td-callout-text') }
  return {
    components,
    createRelativeLink,
    RootProvider,
    DocsLayout,
    HomeLayout,
    DocsPage,
    DocsBody: simple('div', 'td-body prose'),
    DocsTitle: simple('h1', 'td-title'),
    DocsDescription,
    PageLastUpdate,
    EditOnGitHub,
    MarkdownCopyButton,
    ViewOptionsPopover,
    PageFooter,
    PageBreadcrumb: Breadcrumb,
    ...components,
    Pre,
    CodeBlock,
    CodeBlockTab: TabsContent,
    Heading: ({ as = 'h1', ...props }: Props) => heading(as)(props),
    Tabs,
    TabsList,
    TabsTrigger,
    TabsContent,
    Tab,
    Steps: simple('div', 'td-steps'),
    Step: simple('div', 'td-step'),
    Accordions,
    Accordion,
    Files: simple('div', 'td-files'),
    Folder,
    File,
    TypeTable,
    ImageZoom,
    Banner,
    InlineTOC,
  }
}
