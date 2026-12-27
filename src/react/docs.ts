// A documentation in React, with the names of fumadocs-ui. The core is the same of @tessurix/runtime/docs.
import { Children, cloneElement, type ComponentType, createElement, Fragment, isValidElement, type JSX, type ReactElement, type ReactNode } from 'react'
import { type BaseLayoutProps as Base, type DocsLayoutProps as LayoutProps, type DocsPageProps as PageProps, docsParts, type LayoutTab as Part, type LinkItem, type RootProviderProps as ProviderProps, type TypeNode as TypeLine } from '../docs-parts.js'
import type { Docs, TocItem } from '../docs.js'
import { pageUrl } from '../runtime.js'
import { Image } from './image.js'
import { Link } from './link.js'
import { usePathname } from './navigation.js'
import { ThemeProvider } from './theme.js'

export { type DocsLabels, type DocsSearchOptions, english, portuguese } from '../docs-parts.js'
export type LinkItemType = LinkItem<ReactNode>
export type BaseLayoutProps = Base<ReactNode>
export type DocsLayoutProps = LayoutProps<ReactNode>
export type HomeLayoutProps = Base<ReactNode> & JSX.IntrinsicElements['main']
export type DocsPageProps = PageProps<ReactNode>
export type RootProviderProps = ProviderProps<ReactNode>
export type LayoutTab = Part<ReactNode>
export type TypeNode = TypeLine<ReactNode>

// biome-ignore lint/suspicious/noExplicitAny: each element has its own attributes.
type Props = Record<string, any>
type View<P> = (props: P & { children?: ReactNode }) => JSX.Element
const native = ({ class: _class, ...props }: Props): Props => props
const parts = docsParts<ReactElement>({
  make: (tag, props, ...children) => createElement(tag ?? Fragment, props && native(props), ...(children as ReactNode[])),
  link: (props, ...children) => createElement(Link as ComponentType<Props>, native(props), ...(children as ReactNode[])),
  image: (props) => createElement(Image as unknown as ComponentType<Props>, native(props)),
  path: () => usePathname() ?? '/',
  address: pageUrl,
  theme: (options) => createElement(ThemeProvider, { ...options, scriptProps: { 'data-tx-theme': JSON.stringify(options) } }),
  mark(children, kind, change) {
    let index = 0
    const visit = (nodes: ReactNode): ReactNode =>
      Children.map(nodes, (child) => {
        if (!isValidElement<Props>(child)) return child
        const found = (child.type as { kind?: string }).kind
        if (child.type === Fragment || (kind === 'tab' && found === 'tablist')) return cloneElement(child, undefined, visit(child.props.children as ReactNode))
        if (found !== kind) return child
        const { value, title } = child.props
        return cloneElement(child, change({ 'data-value': value === undefined ? (kind === 'accordion' && typeof title === 'string' ? title : undefined) : kind === 'panel' && child.type === (Tab as unknown) ? String(value).toLowerCase().replaceAll(/\s+/g, '-') : String(value) }, index++))
      })
    return visit(children as ReactNode)
  },
})
/** kind: what the element around looks for in its children. */
const view = <P>(name: string, draw: unknown, kind?: string): View<P> => Object.assign((props: P) => (draw as (props: P) => ReactElement)(props), { displayName: name, ...(kind && { kind }) }) as unknown as View<P>
type Of<Tag extends keyof JSX.IntrinsicElements> = Omit<JSX.IntrinsicElements[Tag], 'title'>

export const RootProvider = view<RootProviderProps>('RootProvider', parts.RootProvider)
export const DocsLayout = view<DocsLayoutProps>('DocsLayout', parts.DocsLayout)
export const HomeLayout = view<HomeLayoutProps>('HomeLayout', parts.HomeLayout)
export const DocsPage = view<DocsPageProps & Omit<Of<'article'>, keyof DocsPageProps>>('DocsPage', parts.DocsPage)
export const DocsBody = view<Of<'div'>>('DocsBody', parts.DocsBody)
export const DocsTitle = view<Of<'h1'>>('DocsTitle', parts.DocsTitle)
export const DocsDescription = view<Of<'p'>>('DocsDescription', (props: Props) => parts.DocsDescription(props) ?? null)
export const PageLastUpdate = view<Of<'p'> & { date: Date }>('PageLastUpdate', parts.PageLastUpdate)
export const EditOnGitHub = view<Of<'a'>>('EditOnGitHub', parts.EditOnGitHub)
export const MarkdownCopyButton = view<Of<'button'> & { markdownUrl: string }>('MarkdownCopyButton', parts.MarkdownCopyButton)
export const ViewOptionsPopover = view<{ markdownUrl: string; githubUrl?: string | undefined }>('ViewOptionsPopover', parts.ViewOptionsPopover)
export const PageFooter = view<NonNullable<DocsPageProps['footer']>>('PageFooter', (props: Props) => parts.PageFooter(props) ?? null)
export const PageBreadcrumb = view<NonNullable<DocsPageProps['breadcrumb']>>('PageBreadcrumb', (props: Props) => parts.PageBreadcrumb(props) ?? null)
export type CardProps = Of<'div'> & { title: ReactNode; description?: ReactNode; href?: string | undefined; icon?: ReactNode; external?: boolean | undefined }
export const Card = view<CardProps>('Card', parts.Card)
export const Cards = view<Of<'div'>>('Cards', parts.Cards)
export type CalloutType = 'info' | 'warn' | 'warning' | 'error' | 'success' | 'idea'
export type CalloutContainerProps = Of<'div'> & { type?: CalloutType | undefined; icon?: ReactNode }
export const Callout = view<CalloutContainerProps & { title?: ReactNode }>('Callout', parts.Callout)
export const CalloutContainer = view<CalloutContainerProps>('CalloutContainer', parts.CalloutContainer)
export const CalloutTitle = view<Of<'p'>>('CalloutTitle', parts.CalloutTitle)
export const CalloutDescription = view<Of<'p'>>('CalloutDescription', parts.CalloutDescription)
export type CodeBlockProps = Of<'figure'> & {
  title?: ReactNode
  icon?: ReactNode
  allowCopy?: boolean | 'true' | 'false' | undefined
  keepBackground?: boolean | undefined
  viewportProps?: JSX.IntrinsicElements['div'] | undefined
  'data-line-numbers'?: boolean | undefined
  'data-line-numbers-start'?: number | undefined
  Actions?: ((props: { className?: string; children?: ReactNode }) => ReactNode) | undefined
}
export const CodeBlock = view<CodeBlockProps>('CodeBlock', parts.CodeBlock)
export const Pre = view<JSX.IntrinsicElements['pre']>('Pre', parts.Pre)
export interface TabsProps extends Of<'div'> {
  items?: string[] | undefined
  defaultIndex?: number | undefined
  defaultValue?: string | undefined
  label?: ReactNode
  groupId?: string | undefined
  persist?: boolean | undefined
  updateAnchor?: boolean | undefined
}
export type TabProps = Of<'div'> & { value?: string | undefined }
export const Tabs = view<TabsProps>('Tabs', parts.Tabs)
export const TabsList = view<Of<'div'>>('TabsList', parts.TabsList, 'tablist')
export const TabsTrigger = view<Of<'button'> & { value: string }>('TabsTrigger', parts.TabsTrigger, 'tab')
export const TabsContent = view<Of<'div'> & { value: string }>('TabsContent', parts.TabsContent, 'panel')
export const Tab: View<TabProps> = view<TabProps>('Tab', parts.Tab, 'panel')
export const CodeBlockTabs = view<TabsProps>('CodeBlockTabs', parts.CodeBlockTabs)
export const CodeBlockTabsList = TabsList
export const CodeBlockTabsTrigger = TabsTrigger
export const CodeBlockTab = TabsContent
export const Steps = view<Of<'div'>>('Steps', parts.Steps)
export const Step = view<Of<'div'>>('Step', parts.Step)
export const Accordions = view<Omit<Of<'div'>, 'defaultValue'> & { type?: 'single' | 'multiple' | undefined; collapsible?: boolean | undefined; defaultValue?: string | string[] | undefined }>('Accordions', parts.Accordions)
export const Accordion = view<Of<'details'> & { title: ReactNode; value?: string | undefined }>('Accordion', parts.Accordion, 'accordion')
export const Files = view<Of<'div'>>('Files', parts.Files)
export const Folder = view<Of<'details'> & { name: string; defaultOpen?: boolean | undefined; disabled?: boolean | undefined }>('Folder', parts.Folder)
export const File = view<Of<'div'> & { name: string; icon?: ReactNode }>('File', parts.File)
export const TypeTable = view<Of<'div'> & { type: Record<string, TypeNode> }>('TypeTable', parts.TypeTable)
export type ImageZoomProps = Omit<JSX.IntrinsicElements['img'], 'src'> & { src: string | { src: string; width: number; height: number }; zoomInProps?: JSX.IntrinsicElements['img'] | undefined; caption?: ReactNode }
export const ImageZoom = view<ImageZoomProps>('ImageZoom', parts.ImageZoom)
export const Banner = view<Of<'div'> & { variant?: 'normal' | 'rainbow' | undefined; height?: string | undefined; changeLayout?: boolean | undefined; rainbowColors?: string[] | undefined }>('Banner', parts.Banner)
export const InlineTOC = view<Of<'details'> & { items: TocItem[] }>('InlineTOC', parts.InlineTOC)
export const Heading = view<Of<'h1'> & { as?: string | undefined }>('Heading', parts.Heading)

const { pre, a, img, h1, h2, h3, h4, h5, h6, table } = parts.components
const plain = Object.fromEntries(Object.entries({ pre, a, img, h1, h2, h3, h4, h5, h6, table }).map(([name, draw]) => [name, view(name, draw)])) as unknown as { [Tag in 'pre' | 'a' | 'img' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'table']: (props: JSX.IntrinsicElements[Tag]) => JSX.Element }
/** What the Markdown becomes. */
export const docsComponents = { ...plain, Card, Cards, Callout, CalloutContainer, CalloutTitle, CalloutDescription, CodeBlockTab, CodeBlockTabs, CodeBlockTabsList, CodeBlockTabsTrigger }
export default docsComponents
export const createRelativeLink = (docs: Pick<Docs, 'resolveHref'>, page: { path: string; locale?: string | undefined }, Own?: ComponentType<JSX.IntrinsicElements['a']>): ((props: JSX.IntrinsicElements['a']) => JSX.Element) =>
  parts.createRelativeLink(docs, page, Own && ((props) => createElement(Own, props))) as (props: JSX.IntrinsicElements['a']) => JSX.Element
