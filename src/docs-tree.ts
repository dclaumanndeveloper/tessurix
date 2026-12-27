// The pages of a documentation, by the files in a folder: their addresses, the order of the menu and what is around each one.
import type { Child } from './runtime.js'

export interface PageNode {
  type: 'page'
  name: string
  url: string
  external?: boolean | undefined
  description?: string | undefined
  icon?: Child
  /** The file of the page. */
  file?: string | undefined
}
export interface SeparatorNode {
  type: 'separator'
  name?: string | undefined
  icon?: Child
}
export interface FolderNode {
  type: 'folder'
  name: string
  description?: string | undefined
  /** A part of its own, with only its pages in the menu. */
  root?: boolean | string | undefined
  defaultOpen?: boolean | undefined
  collapsible?: boolean | undefined
  icon?: Child
  index?: PageNode | undefined
  children: TreeNode[]
  /** The folder of its files. */
  folder?: string | undefined
}
export type TreeNode = PageNode | SeparatorNode | FolderNode
export interface PageTree {
  type?: 'root' | undefined
  name: string
  description?: string | undefined
  children: TreeNode[]
}
export interface MetaData {
  title?: string | undefined
  description?: string | undefined
  icon?: string | undefined
  /** 'nome', 'pasta', '...', 'z...a', '...pasta', '!nome', '---Título---' and '[Texto](/endereço)'. */
  pages?: string[] | undefined
  root?: boolean | string | undefined
  defaultOpen?: boolean | undefined
  collapsible?: boolean | undefined
  pagesIndex?: string | undefined
}
export interface TreeFile {
  slugs: string[]
  url: string
  title?: string | undefined
  description?: string | undefined
  icon?: string | undefined
}

const base = (path: string) => path.slice(path.lastIndexOf('/') + 1)
export const folderOf = (path: string) => path.slice(0, Math.max(path.lastIndexOf('/'), 0))
export const bare = (path: string) => path.replace(/\.[^./]+$/, '')
export function joined(...parts: string[]): string {
  const out: string[] = []
  for (const part of parts.join('/').split('/')) {
    if (part === '..') out.pop()
    else if (part && part !== '.') out.push(part)
  }
  return out.join('/')
}
/** guia-rapido is "Guia rapido". */
export const nameOf = (path: string) => {
  const name = bare(base(path)).replace(/^\((.+)\)$/, '$1').replaceAll('-', ' ')
  return name.slice(0, 1).toUpperCase() + name.slice(1)
}
/** The parts of an address. A folder in parentheses is not one, and index is its folder. */
export function slugsOf(path: string): string[] {
  const name = bare(base(path))
  if (/^\(.+\)$/.test(name)) throw Error('Um texto não pode ter o nome entre parênteses: ' + path)
  const encode = (part: string) => encodeURI(part).replace(/[#?]/g, encodeURIComponent)
  return [...folderOf(path).split('/').filter((part) => part && !/^\(.+\)$/.test(part)), ...(name === 'index' ? [] : [name])].map(encode)
}

interface Place {
  node: TreeNode
  path: string
  title?: string | undefined
  owner?: FolderNode | undefined
  rank: number
}
/** pages and metas: by the path without the ending of the file. */
export function buildTree(pages: Map<string, TreeFile & { path: string }>, metas: Map<string, MetaData>, icon: (name: string | undefined) => Child): PageTree {
  const inside = new Map<string, Set<string>>([['', new Set()]])
  const addFolder = (path: string) => {
    if (inside.has(path)) return
    inside.set(path, new Set())
    addFolder(folderOf(path))
    inside.get(folderOf(path))?.add(path + '/')
  }
  for (const path of [...pages.keys(), ...metas.keys()]) addFolder(folderOf(path))
  for (const path of pages.keys()) inside.get(folderOf(path))?.add(path)
  const places = new Map<string, Place | undefined>()
  /** A page that two menus ask for stays with the one that names it. */
  const claim = (folder: FolderNode, place: Place, rank: number) => {
    const { owner } = place
    if (owner && owner !== folder) {
      if (place.rank >= rank) return false
      if (owner.index === place.node) owner.index = undefined
      const at = owner.children.indexOf(place.node)
      if (at >= 0) owner.children.splice(at, 1)
    }
    place.owner = folder
    place.rank = Math.max(place.rank, rank)
    return true
  }
  const pagePlace = (path: string): Place | undefined => {
    const file = pages.get(path)
    if (!file) return
    if (!places.has(path)) {
      const node: PageNode = { type: 'page', name: file.title ?? nameOf(path), url: file.url, file: file.path }
      if (file.description) node.description = file.description
      const image = icon(file.icon)
      if (image) node.icon = image
      places.set(path, { node, path, title: file.title, rank: 0 })
    }
    return places.get(path)
  }
  const written = (item: string): TreeNode | undefined => {
    const line = /^---(?:\[([^\]]+)\])?(.*?)-*$/.exec(item)
    if (line) return { type: 'separator', ...(line[2] && { name: line[2] }), ...(line[1] && { icon: icon(line[1]) }) }
    const link = /^(external:)?(?:\[([^\]]+)\])?\[([^\]]+)\]\(([^)]+)\)$/.exec(item)
    if (link) return { type: 'page', name: link[3] as string, url: link[4] as string, ...(link[1] && { external: true }), ...(link[2] && { icon: icon(link[2]) }) }
    return
  }
  const folderPlace = (path: string, top = false): Place | undefined => {
    const key = path + '/'
    if (places.has(key)) return places.get(key)
    const files = inside.get(path)
    if (!files) return
    const meta = metas.get(joined(path, 'meta')) ?? {}
    const node: FolderNode = { type: 'folder', name: '', children: [], folder: path }
    for (const name of ['root', 'defaultOpen', 'collapsible', 'description'] as const) if (meta[name] !== undefined) Object.assign(node, { [name]: meta[name] })
    const self: Place = { node, path: key, rank: 0 }
    places.set(key, self)
    const indexName = meta.pagesIndex ?? (meta.root || top ? undefined : 'index')
    const index = indexName === undefined ? undefined : pagePlace(joined(path, indexName))
    const listed: (Place | TreeNode | 'rest' | 'reversed')[] = []
    const used = new Set<string>()
    if (index && claim(node, index, meta.pagesIndex ? 3 : 0)) node.index = index.node as PageNode
    for (const item of meta.pages ?? ['...']) {
      const own = item === '...' ? 'rest' : item === 'z...a' ? 'reversed' : written(item)
      if (own) {
        listed.push(own)
        continue
      }
      if (item.startsWith('!')) {
        const target = joined(path, item.slice(1))
        used.add(target).add(target + '/').add(bare(target))
        continue
      }
      if (item.startsWith('...')) {
        const place = folderPlace(joined(path, item.slice(3)))
        if (!place || !claim(node, place, 2)) continue
        used.add(place.path)
        const { node: found } = place
        const children = found.type === 'folder' ? [...(found.index ? [found.index] : []), ...found.children] : [found]
        for (const child of children) {
          const known = [...places.values()].find((other) => other?.node === child)
          if (known) known.owner = node
          listed.push(known ?? child)
        }
        continue
      }
      const target = joined(path, item)
      const place = folderPlace(target) ?? pagePlace(target) ?? pagePlace(bare(target))
      if (place && claim(node, place, 2)) {
        listed.push(place)
        used.add(place.path)
      }
    }
    if (index && node.index) {
      // Named in the list, it is one more page of the folder.
      if (used.has(index.path)) node.index = undefined
      else used.add(index.path)
    }
    for (const item of listed) {
      if (item === 'rest' || item === 'reversed') {
        const rest = [...files].filter((file) => !used.has(file)).flatMap((file) => (file.endsWith('/') ? folderPlace(file.slice(0, -1)) : pagePlace(file)) ?? [])
        const plain = (place: Place) => place.path.replace(/\/$/, '')
        const order = (a: Place, b: Place) => Number(a.node.type === 'folder') - Number(b.node.type === 'folder') || plain(a).localeCompare(plain(b))
        const first = (place: Place) => Number(base(place.path) === 'index')
        rest.sort((a, b) => first(b) - first(a) || order(a, b) * (item === 'reversed' ? -1 : 1))
        for (const place of rest) if (claim(node, place, 0)) node.children.push(place.node)
      } else if ('node' in item) {
        if (item.owner === node) node.children.push(item.node)
      } else node.children.push(item)
    }
    // A folder with only its first page is that page.
    if (!top && !metas.has(joined(path, 'meta')) && !node.children.length) {
      if (index) index.owner = undefined
      places.set(key, index && { ...index, path: key })
      const only = places.get(key)
      if (index) places.set(index.path, only)
      return only
    }
    const image = icon(meta.icon) ?? node.index?.icon
    if (image) node.icon = image
    node.name = meta.title ?? node.index?.name ?? nameOf(path)
    return self
  }
  const root = folderPlace('', true)?.node as FolderNode
  return { type: 'root', name: metas.get('meta')?.title ?? 'Docs', ...(root.description && { description: root.description }), children: root.children }
}

const clean = (url: string) => (url.length > 1 && url.endsWith('/') ? url.slice(0, -1) : url)
/** Every page, in the order of the menu. */
export function flattenTree(nodes: readonly TreeNode[]): PageNode[] {
  return nodes.flatMap((node) => (node.type === 'page' ? [node] : node.type === 'folder' ? [...(node.index ? [node.index] : []), ...flattenTree(node.children)] : []))
}
/** From the first folder to the page. */
export function findPath(nodes: readonly TreeNode[], url: string): TreeNode[] {
  let title: SeparatorNode | undefined
  for (const node of nodes) {
    if (node.type === 'separator') title = node
    else {
      const more = node.type === 'page' ? (node.url === clean(url) ? [] : undefined) : node.index?.url === clean(url) ? [node.index] : findPath(node.children, url)
      if (more && (more.length || node.type === 'page')) return [...(title ? [title] : []), node, ...more]
    }
  }
  return []
}
/** The part of the menu that has the page: the nearest folder with root, or everything. */
export function rootOf(tree: PageTree, url: string): PageTree | FolderNode {
  return findPath(tree.children, url).reverse().find((node): node is FolderNode => node.type === 'folder' && !!node.root) ?? tree
}
export function findNeighbour(tree: PageTree, url: string, { separateRoot = true }: { separateRoot?: boolean | undefined } = {}): { previous?: PageNode | undefined; next?: PageNode | undefined } {
  const root = separateRoot ? rootOf(tree, url) : tree
  const list = [...('index' in root && root.index ? [root.index] : []), ...flattenTree(root.children)]
  const at = list.findIndex((page) => page.url === clean(url))
  return at < 0 ? {} : { previous: list[at - 1], next: list[at + 1] }
}
export interface BreadcrumbOptions {
  includeRoot?: boolean | { url: string } | undefined
  includePage?: boolean | undefined
  includeSeparator?: boolean | undefined
}
export function getBreadcrumbItems(url: string, tree: PageTree, { includeRoot, includePage, includeSeparator }: BreadcrumbOptions = {}): { name: string; url?: string | undefined }[] {
  let out: { name: string; url?: string | undefined }[] = []
  const path = findPath(tree.children, url)
  path.forEach((node, i) => {
    if (node.type === 'separator') {
      if (node.name && includeSeparator) out.push({ name: node.name })
    } else if (node.type === 'page') {
      if (includePage) out.push({ name: node.name, url: node.url })
    } else if (node.root) out = includeRoot ? [{ name: node.name, url: typeof includeRoot === 'object' ? includeRoot.url : node.index?.url }] : []
    else if (i === path.length - 1 || node.index !== path[i + 1]) out.push({ name: node.name, url: node.index?.url })
  })
  return out
}
/** The other pages of the same folder. */
export function getPageTreePeers(tree: PageTree, url: string): PageNode[] {
  const parent = findPath(tree.children, url).reverse().find((node): node is FolderNode => node.type === 'folder')
  return (parent ?? tree).children.filter((node): node is PageNode => node.type === 'page' && node.url !== clean(url))
}
