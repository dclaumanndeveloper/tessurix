/** The screens of a documentation, drawn on the server. Import @tessurix/runtime/docs.css in src/style.css and call startDocs() of @tessurix/runtime/docs-client. */
import { type BaseLayoutProps as Base, type DocsLayoutProps as LayoutProps, type DocsPageProps as PageProps, docsParts, type LinkItem, type RootProviderProps as ProviderProps, type TypeNode } from './docs-parts.js'
import type { Docs, TocItem } from './docs.js'
import { type Child, Fragment, h, Image, Link, pageUrl, usePathname } from './runtime.js'
import { Theme } from './theme.js'

export { type DocsLabels, type DocsSearchOptions, english, type LayoutTab, type LinkItem, type NavOptions, portuguese, type SidebarOptions, type TypeNode } from './docs-parts.js'
export type LinkItemType = LinkItem<Child>
export type BaseLayoutProps = Base<Child>
export type DocsLayoutProps = LayoutProps<Child>
export type DocsPageProps = PageProps<Child>
export type RootProviderProps = ProviderProps<Child>

// biome-ignore lint/suspicious/noExplicitAny: each element has its own attributes.
type Props = Record<string, any>
type View<P = Props> = (props: P & { children?: Child }) => HTMLElement
const names: Record<string, string> = { className: 'class', popoverTarget: 'popovertarget', popoverTargetAction: 'popovertargetaction', tabIndex: 'tabindex', autoComplete: 'autocomplete', spellCheck: 'spellcheck', dateTime: 'datetime', hrefLang: 'hreflang', strokeWidth: 'stroke-width', strokeLinecap: 'stroke-linecap', strokeLinejoin: 'stroke-linejoin' }
function native(props: Props | null): Props {
  const out: Props = {}
  for (const [name, value] of Object.entries(props ?? {})) if (name !== 'key' && value !== undefined) out[names[name] ?? name] = value
  return out
}
interface Drawn {
  attrs?: Props
  items?: unknown[]
  fragment?: boolean
}
/** The elements that are already made: the ones of the server are objects, and the ones of the browser are of the DOM. */
function each(children: unknown, kind: string, change: (props: Props, index: number) => Props, at = { index: 0 }): void {
  if (Array.isArray(children)) for (const child of children) each(child, kind, change, at)
  else if (typeof Element !== 'undefined' && children instanceof Element) {
    if (children.getAttribute('data-td') !== kind) {
      if (kind === 'tab' && children.getAttribute('data-td') === 'tablist') each([...children.children], kind, change, at)
      return
    }
    for (const [name, value] of Object.entries(native(change({ 'data-value': children.getAttribute('data-value') ?? undefined }, at.index++)))) {
      if (typeof value === 'boolean') children.toggleAttribute(name, value)
      else children.setAttribute(name, String(value))
    }
  } else if (typeof DocumentFragment !== 'undefined' && children instanceof DocumentFragment) each([...children.children], kind, change, at)
  else if (children && typeof children === 'object' && 'items' in children) {
    const { attrs = {}, items = [], fragment } = children as Drawn
    if (fragment || (kind === 'tab' && attrs['data-td'] === 'tablist')) each(items, kind, change, at)
    else if (attrs['data-td'] === kind) Object.assign(attrs, native(change(attrs, at.index++)))
  }
}
const make = (tag: string | undefined, props: Props | null, ...children: unknown[]): HTMLElement => (tag === undefined ? Fragment({ children: children as Child[] }) : h(tag, native(props) as object, ...(children as Child[])))
const parts = docsParts<HTMLElement>({
  make,
  link: (props, ...children) => h(Link as View, native(props), ...(children as Child[])),
  image: (props) => h(Image as View, native(props)),
  path: () => usePathname().get(),
  address: pageUrl,
  theme: (options) => h(Theme, options),
  mark(children, kind, change) {
    each(children, kind, change)
    return children
  },
})

/** Around the first layout: the theme and the search. */
export const RootProvider = parts.RootProvider as View<RootProviderProps>
export const DocsLayout = parts.DocsLayout as View<DocsLayoutProps>
export type HomeLayoutProps = BaseLayoutProps & Props
export const HomeLayout = parts.HomeLayout as View<HomeLayoutProps>
export const DocsPage = parts.DocsPage as View<DocsPageProps>
export const DocsBody = parts.DocsBody as View
export const DocsTitle = parts.DocsTitle as View
export const DocsDescription = parts.DocsDescription as (props: Props & { children?: Child }) => HTMLElement
export const PageLastUpdate = parts.PageLastUpdate as View<{ date: Date | string | number }>
export const EditOnGitHub = parts.EditOnGitHub as View<{ href: string }>
export const MarkdownCopyButton = parts.MarkdownCopyButton as View<{ markdownUrl: string }>
export const ViewOptionsPopover = parts.ViewOptionsPopover as View<{ markdownUrl: string; githubUrl?: string | undefined }>
export const PageFooter = parts.PageFooter as View<NonNullable<DocsPageProps['footer']>>
export const PageBreadcrumb = parts.PageBreadcrumb as View<NonNullable<DocsPageProps['breadcrumb']>>
export const Card = parts.Card as View<{ title: Child; description?: Child; href?: string | undefined; icon?: Child; external?: boolean | undefined }>
export const Cards = parts.Cards as View
export const Callout = parts.Callout as View<{ type?: 'info' | 'warn' | 'warning' | 'error' | 'success' | 'idea' | undefined; title?: Child; icon?: Child }>
export const CodeBlock = parts.CodeBlock as View
export const Pre = parts.Pre as View
export const CodeBlockTabs = parts.CodeBlockTabs as View
export const CodeBlockTabsList = parts.CodeBlockTabsList as View
export const CodeBlockTabsTrigger = parts.CodeBlockTabsTrigger as View<{ value: string }>
export const CodeBlockTab = parts.CodeBlockTab as View<{ value: string }>
export const Tabs = parts.Tabs as View<{ items?: string[] | undefined; defaultIndex?: number | undefined; defaultValue?: string | undefined; label?: Child; groupId?: string | undefined; persist?: boolean | undefined; updateAnchor?: boolean | undefined }>
export const TabsList = parts.TabsList as View
export const TabsTrigger = parts.TabsTrigger as View<{ value: string }>
export const TabsContent = parts.TabsContent as View<{ value: string }>
export const Tab = parts.Tab as View<{ value?: string | undefined }>
export const Steps = parts.Steps as View
export const Step = parts.Step as View
export const Accordions = parts.Accordions as View<{ type?: 'single' | 'multiple' | undefined; defaultValue?: string | string[] | undefined }>
export const Accordion = parts.Accordion as View<{ title: Child; value?: string | undefined; id?: string | undefined }>
export const Files = parts.Files as View
export const Folder = parts.Folder as View<{ name: string; defaultOpen?: boolean | undefined; disabled?: boolean | undefined }>
export const File = parts.File as View<{ name: string; icon?: Child }>
export const TypeTable = parts.TypeTable as View<{ type: Record<string, TypeNode<Child>>; id?: string | undefined }>
export const ImageZoom = parts.ImageZoom as View
export const Banner = parts.Banner as View<{ id?: string | undefined; variant?: 'normal' | 'rainbow' | undefined; height?: string | undefined }>
export const InlineTOC = parts.InlineTOC as View<{ items: TocItem[] }>
export const Heading = parts.Heading as View
/** What the Markdown becomes: <MDX components={{ ...docsComponents, Aviso }} />. */
export const docsComponents: Record<string, View> = parts.components as Record<string, View>
/** The links of a text by the files: components={{ a: createRelativeLink(docs, page) }}. */
export const createRelativeLink = parts.createRelativeLink as (docs: Pick<Docs, 'resolveHref'>, page: { path: string; locale?: string | undefined }, Link?: View) => View
