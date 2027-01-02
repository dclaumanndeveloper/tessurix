/**
 * What a documentation needs from each .mdx: the values at its start, the headings with their addresses, the text for the search and
 * the code in colors. In package.json, with "mdx": { "docs": true }. The texts of src/pages stay as they are.
 */
import { readFile, realpath } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { pictureOf } from './project.mjs'

/** Visits the tree. fn returns false to skip what is inside. */
function walk(node, fn, parent) {
  if (fn(node, parent) === false || !node.children) return
  for (const child of [...node.children]) walk(child, fn, node)
}
export const textOf = (node) => (node.type === 'text' || node.type === 'inlineCode' ? node.value : node.type === 'image' ? (node.alt ?? '') : (node.children ?? []).map(textOf).join(''))

const plain = (text) => {
  if (/^'(?:[^']|'')*'$/.test(text)) return text.slice(1, -1).replaceAll("''", "'")
  if (/^"(?:[^"\\]|\\.)*"$/.test(text)) return JSON.parse(text)
  if (/^(true|false)$/.test(text)) return text === 'true'
  if (/^(null|~|)$/.test(text)) return null
  if (/^[-+]?(0|[1-9]\d*)(\.\d+)?$/.test(text)) return Number(text)
  // What has another meaning in YAML goes to the package.
  if (/^[&*!|>%@`{"'[]|: |:$| #/.test(text) || /^\d{4}-\d\d?-\d\d?/.test(text)) throw Error('yaml')
  return text
}
/** name: value, lists and quoted texts. Undefined for the rest of YAML. */
export function simpleYaml(text) {
  const out = {}
  let list
  try {
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim() || /^\s*#/.test(line)) continue
      const item = /^\s*- +(.*)$/.exec(line)
      if (item && list) {
        out[list] = [...(Array.isArray(out[list]) ? out[list] : []), plain(item[1].trim())]
        continue
      }
      const [, name, value] = /^([\w$-]+):(?:\s+(.*))?$/.exec(line) ?? []
      if (!name || Object.hasOwn(out, name)) return
      const own = (value ?? '').trim()
      const inline = /^\[([^[\]{}"']*)\]$/.exec(own)
      out[name] = inline ? inline[1].split(',').map((part) => part.trim()).filter(Boolean).map(plain) : plain(own)
      list = own ? undefined : name
    }
    return out
  } catch {
    return
  }
}
const frontmatter = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)(?:\r?\n)?---[ \t]*(?:\r?\n|$)/
/** The text without the values, in the same lines, and the values. */
export async function splitFrontmatter(text, root, path) {
  const found = frontmatter.exec(text)
  if (!found) return { text, data: {} }
  const rest = found[0].replace(/[^\r\n]+/g, '') + text.slice(found[0].length)
  const simple = simpleYaml(found[1])
  if (simple) return { text: rest, data: simple }
  let yaml
  try {
    yaml = await import(pathToFileURL(createRequire(resolve(root, 'package.json')).resolve('yaml')))
  } catch {
    throw Error(path + ': os valores do começo do texto precisam do pacote yaml. Execute: pnpm add -D yaml')
  }
  return { text: rest, data: yaml.parse(found[1]) ?? {} }
}

/** The address of a heading, as GitHub writes it. */
export function headingIds() {
  const seen = new Map()
  return (text) => {
    const base = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replaceAll(' ', '-')
    let id = base
    while (seen.has(id)) {
      const count = seen.get(base) + 1
      seen.set(base, count)
      id = base + '-' + count
    }
    seen.set(id, 0)
    return id
  }
}
const attribute = (node, name) => node.attributes?.find((item) => item.name === name)?.value
const element = (name, attributes, children) => ({
  type: 'mdxJsxFlowElement',
  name,
  attributes: Object.entries(attributes).filter(([, value]) => value !== undefined).map(([key, value]) => ({ type: 'mdxJsxAttribute', name: key, value })),
  children,
})
const managers = [
  ['npm', (text) => text],
  ['pnpm', (text) => text.replace(/^npm (?:install|i)$/, 'pnpm install').replace(/^npm (?:install|i) /, 'pnpm add ').replace(/^npm uninstall /, 'pnpm remove ').replace(/^npx /, 'pnpm dlx ').replace(/^npm create /, 'pnpm create ').replace(/^npm run /, 'pnpm run ')],
  ['yarn', (text) => text.replace(/^npm (?:install|i)$/, 'yarn install').replace(/^npm (?:install|i) /, 'yarn add ').replace(/^npm uninstall /, 'yarn remove ').replace(/^npx /, 'yarn dlx ').replace(/^npm create /, 'yarn create ').replace(/^npm run /, 'yarn run ').replaceAll(' --save-dev', ' --dev')],
  ['bun', (text) => text.replace(/^npm (?:install|i)$/, 'bun install').replace(/^npm (?:install|i) /, 'bun add ').replace(/^npm uninstall /, 'bun remove ').replace(/^npx /, 'bun x ').replace(/^npm create /, 'bun create ').replace(/^npm run /, 'bun run ').replaceAll(' --save-dev', ' --dev')],
]
const tabOf = (meta) => /(?:^|\s)tab(?:=(?:"([^"]*)"|'([^']*)'|(\S+)))?(?=\s|$)/.exec(meta ?? '')
const tabs = (items, group) => element('CodeBlockTabs', { defaultValue: items[0][0], groupId: group }, [
  element('CodeBlockTabsList', {}, items.map(([name]) => element('CodeBlockTabsTrigger', { value: name }, [{ type: 'text', value: name }]))),
  ...items.map(([name, code]) => element('CodeBlockTab', { value: name }, [code])),
])
const kinds = { note: 'info', info: 'info', tip: 'info', warn: 'warn', warning: 'warn', caution: 'warn', danger: 'error', error: 'error', important: 'info', success: 'success', idea: 'idea' }
/** <include>arquivo.mdx</include>, before the other plugins. found.files receives what was read. */
export function remarkInclude(found, parse, root = process.env.TESSURIX_ROOT ?? process.cwd()) {
  const basePromise = realpath(resolve(root)).catch(() => resolve(root))
  async function include(tree, folder, depth) {
    const baseDir = await basePromise
    const work = []
    walk(tree, (node, parent) => {
      if (!/^mdxJsx(Flow|Text)Element$/.test(node.type) || node.name !== 'include') return
      work.push(async () => {
        const [target, section] = textOf(node).trim().split('#')
        if (!target || target.includes('\0')) throw Error('<include>: o arquivo ' + target + ' não é permitido')
        const file = resolve(folder, target)
        let real
        try {
          real = await realpath(file)
        } catch {
          throw Error('<include>: o arquivo ' + target + ' não existe')
        }
        if (real !== baseDir && !real.startsWith(baseDir + sep)) throw Error('<include>: o arquivo ' + target + ' não é permitido')
        const parts = relative(baseDir, real).split(/[\\/]+/)
        if (parts.some((seg) => seg === '.git' || /^\.env(?:\.|$)/i.test(seg))) throw Error('<include>: o arquivo ' + target + ' não é permitido')
        let text
        try {
          text = await readFile(real, 'utf8')
        } catch {
          throw Error('<include>: o arquivo ' + target + ' não existe')
        }
        found.files.push(file)
        const lang = attribute(node, 'lang')
        let nodes
        if (lang || !/\.mdx?$/.test(file)) {
          const region = section && new RegExp('#region\\s+' + section.replace(/[^\w-]/g, '') + '\\b.*\\n([\\s\\S]*?)\\n.*#endregion').exec(text)
          nodes = [{ type: 'code', lang: lang ?? /\.(\w+)$/.exec(file)?.[1], meta: attribute(node, 'meta'), value: (region ? region[1] : text).replace(/\s+$/, '') }]
        } else {
          if (depth > 8) throw Error('<include>: os arquivos incluem uns aos outros')
          const inside = parse(text.replace(frontmatter, ''))
          walk(inside, (item) => {
            if (item.type === 'image') item.data = { txPath: file }
          })
          await include(inside, dirname(file), depth + 1)
          nodes = inside.children
          if (section) {
            const own = nodes.find((item) => item.name === 'section' && attribute(item, 'id') === section)
            const start = nodes.findIndex((item) => item.type === 'heading' && headingIds()(textOf(item)) === section)
            const end = nodes.findIndex((item, i) => i > start && item.type === 'heading' && item.depth <= nodes[start]?.depth)
            nodes = own ? own.children : start < 0 ? [] : nodes.slice(start, end < 0 ? undefined : end)
          }
        }
        // Alone in its line, it is inside a paragraph.
        const place = parent.type === 'paragraph' && parent.children.length === 1 ? parent : node
        if (place === parent) Object.assign(parent, element('div', {}, nodes), { type: 'tx-group' })
        else parent.children.splice(parent.children.indexOf(node), 1, ...nodes)
      })
      return false
    })
    for (const run of work) await run()
    // What was included takes the place of its paragraph.
    walk(tree, (node) => {
      if (node.children?.some((item) => item.type === 'tx-group')) node.children = node.children.flatMap((item) => (item.type === 'tx-group' ? item.children : [item]))
    })
  }
  return async (tree, file) => {
    // The text itself may come from a stage of the build.
    await include(tree, dirname(file.data.txPath ?? file.path), 0)
  }
}
/**
 * On the Markdown: npm commands and fences with tab="…" as tabs, > [!NOTE] and :::note as notices, the headings and the
 * text of the search. found receives toc and structuredData.
 */
export function remarkDocs(found) {
  return (tree, file) => {
    const slug = headingIds()
    walk(tree, (node, parent) => {
      if (node.type === 'image') {
        const place = pictureOf(node.url, node.data?.txPath ?? file.data.txPath ?? file.path)
        const picture = place && found.pictures?.get(place)
        if (picture) {
          found.files.push(place)
          found.drawn.set(node.url, picture.src)
          node.data = { ...node.data, hProperties: { ...(picture.width && { width: picture.width, height: picture.height }) } }
          node.url = picture.src
        } else if (place && !node.url.startsWith('/')) throw Error('A imagem ' + node.url + ' não existe')
      }
      if (node.type === 'code' && /^(npm|package-install)$/.test(node.lang ?? '')) {
        const text = node.lang === 'npm' && /^\s*np[mx]\b/m.test(node.value) ? node.value : node.value.replace(/^(?=\S)/gm, 'npm i ')
        const items = managers.map(([name, change]) => [name, { type: 'code', lang: 'bash', value: text.split('\n').map(change).join('\n') }])
        parent.children.splice(parent.children.indexOf(node), 1, tabs(items, 'package-manager'))
      } else if (node.children?.some((item) => item.type === 'code' && tabOf(item.meta))) {
        if (node.name === 'CodeBlockTab') return
        const out = []
        for (const child of node.children) {
          const tab = child.type === 'code' && tabOf(child.meta)
          if (!tab) out.push(child)
          else {
            const last = out.at(-1)
            const entry = [tab[1] ?? tab[2] ?? tab[3], child]
            if (last?.items) last.items.push(entry)
            else out.push({ items: [entry] })
          }
        }
        node.children = out.map((item) => (item.items ? tabs(item.items.map(([name, code], i) => [name ?? 'Tab ' + (i + 1), code])) : item))
      } else if (node.type === 'blockquote') {
        const first = node.children[0]?.children?.[0]
        const kind = first?.type === 'text' && /^\[!(\w+)\](?:\s*\n)?\s*/.exec(first.value)
        if (!kind || !kinds[kind[1].toLowerCase()]) return
        first.value = first.value.slice(kind[0].length)
        Object.assign(node, element('Callout', { type: kinds[kind[1].toLowerCase()] }, node.children))
      }
    })
    // :::note … ::: in paragraphs of their own, or around them.
    walk(tree, (node) => {
      if (!node.children?.some((item) => item.type === 'paragraph' && /^:::\w/.test(item.children[0]?.value ?? ''))) return
      const out = []
      let open
      for (const child of node.children) {
        const first = child.type === 'paragraph' ? child.children[0] : undefined
        const start = !open && first?.type === 'text' && /^:::(\w+)(?:\[([^\]]*)\])?[ \t]*(?:\n|$)/.exec(first.value)
        const last = child.type === 'paragraph' ? child.children.at(-1) : undefined
        if (start && kinds[start[1]]) {
          open = element('Callout', { type: kinds[start[1]], title: start[2] }, [])
          first.value = first.value.slice(start[0].length)
        }
        const end = open && last?.type === 'text' && /(?:^|\n):::[ \t]*$/.exec(last.value)
        if (end) last.value = last.value.slice(0, end.index)
        const empty = child.type === 'paragraph' && !textOf(child).trim() && (start || end)
        if (!empty) (open?.children ?? out).push(child)
        if (end) {
          out.push(open)
          open = undefined
        }
      }
      if (open) throw Error('falta ::: no fim de um aviso')
      node.children = out
    })
    const { headings, contents } = found.structuredData
    let at
    walk(tree, (node) => {
      if (node.type === 'heading') {
        const last = node.children.at(-1)
        let id
        let mark
        if (last?.type === 'text') {
          last.value = last.value.replace(/\s*\[(!?)toc\]\s*$/, (_, hidden) => ((mark = hidden ? 'hidden' : 'only'), ''))
          last.value = last.value.replace(/\s*\[#([^\]]+)\]\s*$/, (_, own) => ((id = own), ''))
        }
        const text = textOf(node).trim()
        id = id === undefined ? slug(text) : (slug(id), id)
        node.data = { ...node.data, hProperties: { ...node.data?.hProperties, id } }
        if (mark !== 'hidden') found.toc.push({ title: text, url: '#' + id, depth: node.depth })
        if (mark === 'only') node.type = 'tx-gone'
        headings.push({ id, content: text })
        at = id
        return false
      }
      if (node.type === 'paragraph' || node.type === 'tableRow' || node.type === 'blockquote') {
        const text = node.type === 'tableRow' ? node.children.map((cell) => textOf(cell).trim()).join(' | ') : textOf(node).replace(/\s+/g, ' ').trim()
        if (text) contents.push({ heading: at, content: text })
        return false
      }
      // The words given to a component, such as the title of a card.
      if (/^mdxJsx/.test(node.type)) for (const name of ['title', 'description']) if (typeof attribute(node, name) === 'string') contents.push({ heading: at, content: attribute(node, name) })
    })
    walk(tree, (node) => {
      if (node.children?.some((item) => item.type === 'tx-gone')) node.children = node.children.filter((item) => item.type !== 'tx-gone')
    })
    // The meta of a fence goes to <pre>.
    walk(tree, (node) => {
      if (node.type !== 'code') return
      const meta = node.meta ?? ''
      const text = (name) => new RegExp('(?:^|\\s)' + name + '=(?:"([^"]*)"|\'([^\']*)\')').exec(meta)?.slice(1).find((item) => item !== undefined)
      const lines = /(?:^|\s)lineNumbers(?:=(\d+))?(?=\s|$)/.exec(meta)
      const marked = /\{([\d,\s-]+)\}/.exec(meta)?.[1]
      const words = [...meta.matchAll(/(?:^|\s)\/((?:[^/\\]|\\.)+)\//g)].map((item) => item[1])
      node.data = { ...node.data, txCode: { lang: node.lang ?? '', title: text('title'), lines: lines && (lines[1] ?? '1'), marked, words } }
      node.data.hProperties = { ...node.data.hProperties, 'data-tx-code': JSON.stringify(node.data.txCode) }
    })
  }
}
const wanted = (list) => {
  const out = new Set()
  for (const part of (list ?? '').split(',')) {
    const [from, to = from] = part.trim().split('-').map(Number)
    for (let i = from; i <= to; i++) out.add(i)
  }
  return out
}
/** // [!code highlight], [!code ++], [!code --], [!code focus] and [!code word:x], at the end of a line. */
const marks = { highlight: 'highlighted', hl: 'highlighted', '++': 'diff add', '--': 'diff remove', focus: 'focused', error: 'highlighted error', warning: 'highlighted warning' }
const notation = /\s*(?:\/\/|\/\*|#|--|<!--|;)\s*\[!code ((?:\w+|\+\+|--)(?::[^\]]+)?)\]\s*(?:\*\/|-->)?\s*$/
let highlighter
/** On the HTML: the code of each fence with its colors, when the project has shiki, and its lines. */
export function rehypeDocs({ root, themes = { light: 'github-light', dark: 'github-dark' } }) {
  const load = async () => {
    let path
    try {
      path = createRequire(resolve(root, 'package.json')).resolve('shiki')
    } catch {
      return
    }
    return import(pathToFileURL(path))
  }
  return async (tree) => {
    const work = []
    walk(tree, (node) => {
      const code = node.tagName === 'pre' && node.children[0]
      const given = code?.properties?.['data-tx-code'] ?? code?.properties?.dataTxCode
      if (!given) return
      work.push(async () => {
        const { lang, title, lines, marked, words } = JSON.parse(given)
        const classes = new Map([...wanted(marked)].map((line) => [line, ['highlighted']]))
        const found = [...words]
        const text = textOf(code).replace(/\n$/, '').split('\n').flatMap((line, i, all) => {
          const mark = notation.exec(line)
          if (!mark) return [line]
          const [kind, value] = mark[1].split(/:(.*)/s)
          const rest = line.slice(0, mark.index)
          if (kind === 'word' && value) found.push(value.split(':')[0])
          else if (!marks[kind]) return [line]
          else for (let k = 0; k < (Number(value) || 1); k++) all[i + k] !== undefined && classes.set('at' + (i + k), marks[kind].split(' '))
          return [rest]
        })
        highlighter ??= load()
        const shiki = await highlighter
        let html
        if (shiki) {
          const own = lang in shiki.bundledLanguages || lang in (shiki.bundledLanguagesAlias ?? {}) ? lang : 'text'
          html = await shiki.codeToHast(text.join('\n'), { lang: own, themes, defaultColor: false })
        }
        const shown = html ? html.children[0].children[0].children.filter((item) => item.tagName === 'span') : text.map((value) => ({ type: 'element', tagName: 'span', properties: { class: 'line' }, children: value ? [{ type: 'text', value }] : [] }))
        shown.forEach((line, i) => {
          const more = [...(classes.get(i + 1) ?? []), ...(classes.get('at' + i) ?? [])]
          line.properties = { className: ['line', ...more] }
          if (found.length) line.children = line.children.flatMap((part) => split(part, found))
        })
        const style = html?.children[0].properties.style
        node.properties = {
          className: [...(shiki ? ['shiki'] : []), ...([...classes.values()].some((item) => item.includes('focused')) ? ['has-focused'] : [])],
          ...(style && { style }),
          ...(title && { title }),
          ...(lang && { 'data-language': lang }),
          ...(lines && { 'data-line-numbers': 'true', 'data-line-numbers-start': lines }),
          tabIndex: 0,
        }
        node.children = [{ type: 'element', tagName: 'code', properties: {}, children: shown.flatMap((line, i) => (i ? [{ type: 'text', value: '\n' }, line] : [line])) }]
      })
      return false
    })
    await Promise.all(work.map((run) => run()))
  }
}
/** The words marked with /word/, in the piece of the line that has them. */
function split(part, words) {
  const text = textOf(part)
  const word = words.find((item) => text.includes(item))
  if (!word) return [part]
  const at = text.indexOf(word)
  const piece = (value, more) => (value ? [{ ...part, ...(part.type === 'text' ? { value } : { children: [{ type: 'text', value }] }), ...more }] : [])
  const inside = piece(word)[0]
  return [...piece(text.slice(0, at)), { type: 'element', tagName: 'span', properties: { className: ['highlighted-word'] }, children: [inside] }, ...split({ ...part, ...(part.type === 'text' ? { value: text.slice(at + word.length) } : { children: [{ type: 'text', value: text.slice(at + word.length) }] }) }, words)].filter((item) => textOf(item))
}
