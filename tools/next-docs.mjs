// Fumadocs in migrate-next: its names become the ones of @tessurix/runtime/docs before anything else reads the files.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, posix, relative, resolve } from 'node:path'

/** The TypeScript of the project where the command runs, so the CLI installs no package. */
const ts = createRequire(join(process.cwd(), 'package.json'))('typescript')

const core = '@tessurix/runtime/docs'
/** The converter takes the one of Tessurix, @tessurix/runtime/docs-ui, in what the server draws. */
export const screens = '@tessurix/react/docs'
const uiNames = new Set(
  'Accordion Accordions Banner BaseLayoutProps Callout CalloutContainer CalloutDescription CalloutTitle Card Cards CodeBlock CodeBlockTab CodeBlockTabs CodeBlockTabsList CodeBlockTabsTrigger DocsBody DocsDescription DocsLayout DocsLayoutProps DocsPage DocsPageProps DocsTitle EditOnGitHub File Files Folder Heading HomeLayout HomeLayoutProps ImageZoom InlineTOC LinkItemType MarkdownCopyButton PageLastUpdate Pre RootProvider RootProviderProps Step Steps Tab Tabs TabsContent TabsList TabsTrigger TypeTable ViewOptionsPopover createRelativeLink'.split(' '),
)
const tree = { Root: 'PageTree', Node: 'TreeNode', Folder: 'FolderNode', Item: 'PageNode', Separator: 'SeparatorNode' }
const same = (names) => Object.fromEntries(names.split(' ').map((name) => [name, name]))
const treeTools = same('findNeighbour flattenTree getPageTreePeers')
/** The name there and the name here. */
const names = {
  'fumadocs-core/source': { ...same('createGetUrl llms InferPageType MetaData'), Page: 'DocPage', PageData: 'DocValues', LoaderOutput: 'Docs', getSlugs: 'slugsOf' },
  'fumadocs-core/source/llms': same('llms'),
  'fumadocs-core/search/server': { createFromSource: 'createSearch' },
  'fumadocs-core/breadcrumb': same('getBreadcrumbItems'),
  'fumadocs-core/toc': { TOCItemType: 'TocItem' },
  'fumadocs-core/i18n': { ...same('defineI18n'), I18nConfig: 'DocsLanguages' },
  'fumadocs-core/negotiation': same('isMarkdownPreferred rewritePath'),
  'fumadocs-core/page-tree': { ...tree, ...treeTools },
  'fumadocs-core/server': { ...treeTools, ...same('getBreadcrumbItems'), TOCItemType: 'TocItem', TableOfContents: undefined },
  'fumadocs-ui/og': { generateOGImage: 'docsImage', generate: 'DocsPicture' },
}
/** import * as Tabs from 'fumadocs-ui/components/tabs' */
const groups = {
  accordion: 'Accordion Accordions',
  callout: 'Callout CalloutContainer CalloutDescription CalloutTitle',
  card: 'Card Cards',
  codeblock: 'CodeBlock CodeBlockTab CodeBlockTabs CodeBlockTabsList CodeBlockTabsTrigger Pre',
  files: 'File Files Folder',
  steps: 'Step Steps',
  tabs: 'Tab Tabs TabsContent TabsList TabsTrigger',
  'type-table': 'TypeTable',
}
/** What the text of a documentation always has here. */
const builtin = /^(remarkGfm|remarkHeading|remarkStructure|remarkNpm|remarkInstall|remarkAdmonition|remarkDirectiveAdmonition|remarkCodeTab|remarkInclude|remarkImage|rehypeCode|rehypeToc)$/
const plain = /^(frontmatterSchema|metaSchema|pageSchema)$/
const slash = (path) => path.replaceAll('\\', '/')
/** The texts of the screens, by their names in Fumadocs: the older short ones, and the newer ones, which are the English texts. */
const labels = [
  ['search', /^(search|Search\(search (dialog|trigger)\))$/],
  ['noResults', /^(searchNoResult|No results found\()/],
  ['onThisPage', /^(toc|On this page\()/],
  ['noHeadings', /^(tocNoHeadings|No Headings\()/],
  ['previous', /^(previousPage|Previous Page\()/],
  ['next', /^(nextPage|Next Page\()/],
  ['lastUpdate', /^(lastUpdate|Last updated on\()/],
  ['editPage', /^(editOnGithub|Edit on GitHub\()/],
  ['theme', /^Toggle Theme\(/],
  ['language', /^(chooseLanguage|Choose a language\()/],
  ['copy', /^Copy Text\(/],
  ['copied', /^Copied Text\(/],
  ['copyMarkdown', /^Copy Markdown\(/],
  ['open', /^Open\(/],
  ['close', /^Close Search\(/],
  ['menu', /^(Toggle Menu|Open Sidebar)\(/],
  ['skip', /^Skip to Content\(/],
  ['property', /^Prop\(/],
  ['type', /^Type\(/],
  ['default', /^Default\(/],
  ['parameters', /^Parameters\(/],
  ['returns', /^Returns\(/],
]
const parse = (path, text) => ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, /x$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
const visit = (node, see) => {
  see(node)
  ts.forEachChild(node, (child) => visit(child, see))
}
const nameOf = (item) => item.name && (ts.isIdentifier(item.name) || ts.isStringLiteralLike(item.name)) && item.name.text
const prop = (object, name) => object?.properties?.find((item) => nameOf(item) === name)
const valueOf = (item) => item && (ts.isPropertyAssignment(item) ? item.initializer : ts.isShorthandPropertyAssignment(item) ? item.name : undefined)
/** The imports of a file: local name -> { spec, name }. */
function importsOf(source) {
  const found = new Map()
  for (const node of source.statements) {
    if (!ts.isImportDeclaration(node) || !node.importClause) continue
    const { name, namedBindings: rest } = node.importClause
    const spec = node.moduleSpecifier.text
    if (name) found.set(name.text, { spec, name: 'default' })
    if (rest && ts.isNamespaceImport(rest)) found.set(rest.name.text, { spec, name: '*' })
    else for (const el of rest?.elements ?? []) found.set(el.name.text, { spec, name: (el.propertyName ?? el.name).text })
  }
  return found
}

/** undefined: the project has no Fumadocs. Otherwise what changes the text of its files, and what package.json gets. */
export function docsOf(base, dependencies = {}) {
  if (!Object.keys(dependencies).some((name) => /^fumadocs-/.test(name))) return
  const notes = []
  const note = (file, kind, text) => notes.some((item) => item.file === file && item.text === text) || notes.push({ file, kind, text })
  const mdx = { docs: true, remarkPlugins: ['remark-gfm'] }
  const configPath = ['ts', 'tsx', 'mts', 'js', 'mjs'].map((end) => join(base, 'source.config.' + end)).find((path) => existsSync(path))
  /** Name of a collection -> { dir, only, schema }. */
  const collections = new Map()
  const config = configPath && parse(configPath, readFileSync(configPath, 'utf8'))
  const configImports = config && importsOf(config)

  /** defineDocs({ dir }) and defineCollections({ type: 'doc', dir }) */
  function collectionOf(call, imports, file) {
    if (!call || !ts.isCallExpression(call) || !ts.isIdentifier(call.expression)) return
    const from = imports.get(call.expression.text)
    if (!from || !/^fumadocs-mdx\/(config|macro)$/.test(from.spec) || !/^define(Docs|Collections)$/.test(from.name)) return
    const [options] = call.arguments
    const inner = from.name === 'defineDocs' ? valueOf(prop(options, 'docs')) : options
    const dir = valueOf(prop(options, 'dir'))
    if (dir && !ts.isStringLiteralLike(dir)) return void note(file, 'textos', 'Escreva a pasta dos textos em import.meta.glob(), do arquivo que chama createDocs().')
    const schema = valueOf(prop(inner, 'schema'))
    const found = { dir: dir?.text ?? 'content/docs', only: from.name === 'defineCollections' && valueOf(prop(options, 'type'))?.text }
    if (schema && !plain.test(schema.getText())) {
      const extended = ts.isCallExpression(schema) && ts.isPropertyAccessExpression(schema.expression) && schema.expression.name.text === 'extend' && plain.test(schema.expression.expression.getText())
      if (ts.isArrowFunction(schema) || ts.isFunctionExpression(schema)) note(file, 'textos', 'O schema é uma função. Passe um schema a createDocs({ schema }).')
      else found.schema = { node: extended ? schema.arguments[0] : schema, extended, imports }
    }
    return found
  }
  if (config) {
    const name = slash(relative(base, configPath))
    for (const node of config.statements) {
      if (ts.isExportAssignment(node)) continue
      if (!ts.isVariableStatement(node)) continue
      for (const item of node.declarationList.declarations) {
        const found = collectionOf(item.initializer, configImports, name)
        if (!found) continue
        if (ts.isIdentifier(item.name)) collections.set(item.name.text, found)
        // export const { docs, meta } = defineDocs({ … })
        else for (const el of item.name.elements ?? []) if ((el.propertyName ?? el.name).getText() === 'docs') collections.set(el.name.getText(), found)
        else collections.set(el.name.getText(), { ...found, meta: true })
      }
    }
    visit(config, (node) => {
      if (!ts.isPropertyAssignment(node)) return
      const list = nameOf(node)
      if (/^(remark|rehype)Plugins$/.test(list)) {
        const seen = new Set()
        const add = (item, options) => {
          const from = ts.isIdentifier(item) && configImports.get(item.text)
          if (!from || builtin.test(from.name) || seen.has(item.text)) return
          seen.add(item.text)
          if (from.name !== 'default' || /^[./@]\//.test(from.spec) || from.spec.startsWith('.')) return note(name, 'textos', `${item.text}: escreva o nome do pacote em "tessurix.mdx.${list}", no package.json.`)
          let value
          try {
            value = options && JSON.parse(options.getText().replace(/([{,]\s*)([\w$]+)\s*:/g, '$1"$2":').replaceAll("'", '"').replace(/,(\s*[}\]])/g, '$1'))
          } catch {
            note(name, 'textos', `As opções de ${from.spec} não foram copiadas para "tessurix.mdx.${list}", no package.json.`)
          }
          if (!(mdx[list] ??= []).some((one) => [one].flat()[0] === from.spec)) mdx[list].push(value ? [from.spec, value] : from.spec)
        }
        visit(node.initializer, (inner) => {
          if (!ts.isArrayLiteralExpression(inner)) return
          const [first, options] = inner.elements
          if (first && ts.isIdentifier(first) && options && ts.isObjectLiteralExpression(options)) add(first, options)
          else for (const item of inner.elements) add(item)
        })
      } else if (list === 'themes' && ts.isObjectLiteralExpression(node.initializer)) {
        const themes = Object.fromEntries(['light', 'dark'].map((side) => [side, valueOf(prop(node.initializer, side))]))
        if (themes.light && themes.dark && ts.isStringLiteralLike(themes.light) && ts.isStringLiteralLike(themes.dark)) mdx.docs = { themes: { light: themes.light.text, dark: themes.dark.text } }
      }
    })
  }
  /** The languages: { languages, first, hide, words, names }, and the names of the values that only had the texts. */
  const texts = new Set()
  const language = readLanguages()
  function readLanguages() {
    let found
    const words = {}
    const names = {}
    const look = (folder) => {
      for (const item of readdirSync(folder, { withFileTypes: true })) {
        const path = join(folder, item.name)
        if (item.isDirectory()) {
          if (!/^(\..*|node_modules|public|content)$/.test(item.name)) look(path)
          continue
        }
        if (!/(?<!\.d)\.[cm]?[jt]sx?$/.test(item.name)) continue
        const text = readFileSync(path, 'utf8')
        if (!/\bdefineI18n|\.translations\(/.test(text)) continue
        const source = parse(path, text)
        const file = slash(relative(base, path))
        const imports = importsOf(source)
        const read = (object) => {
          const inner = valueOf(prop(object, 'translations'))
          for (const item of (inner && ts.isObjectLiteralExpression(inner) ? inner : object).properties) {
            const own = valueOf(item)
            if (!nameOf(item) || !own || !ts.isObjectLiteralExpression(own)) return note(file, 'idioma', 'Escreva os textos das telas em labels, de createDocs().')
            for (const line of own.properties) {
              const value = valueOf(line)
              const name = nameOf(line)
              const place = name && labels.find(([, test]) => test.test(name))?.[0]
              if (!value || !name || !ts.isStringLiteralLike(value) || !(place || name === 'displayName')) note(file, 'idioma', `O texto ${name || line.getText()} não tem lugar em labels, de createDocs().`)
              else if (place) (words[nameOf(item)] ??= {})[place] = value.text
              else names[nameOf(item)] = value.text
            }
          }
        }
        visit(source, (node) => {
          if (ts.isVariableDeclaration(node) && node.initializer && /^[\w$.]+\.translations\(|^define(I18nUI|Translations)\(/.test(node.initializer.getText()))
            for (const name of ts.isIdentifier(node.name) ? [node.name] : node.name.elements.map((el) => el.name)) texts.add(name.getText())
          if (!ts.isCallExpression(node)) return
          const { expression: called, arguments: given } = node
          const from = ts.isIdentifier(called) && imports.get(called.text)
          if (from && from.name === 'defineI18n' && /^fumadocs-core/.test(from.spec) && given[0] && ts.isObjectLiteralExpression(given[0])) {
            const list = valueOf(prop(given[0], 'languages'))
            const first = valueOf(prop(given[0], 'defaultLanguage'))
            const hide = valueOf(prop(given[0], 'hideLocale'))
            if (list && ts.isArrayLiteralExpression(list) && list.elements.every(ts.isStringLiteralLike) && first && ts.isStringLiteralLike(first)) found = { languages: list.elements.map((item) => item.text), first: first.text, hide: hide?.text ?? 'never' }
            else note(file, 'idioma', 'Escreva i18n em _routes.server.ts com locales e defaultLocale.')
          } else if (from?.name === 'defineI18nUI' && given[1] && ts.isObjectLiteralExpression(given[1])) read(given[1])
          else if (ts.isPropertyAccessExpression(called) && /\.translations\(/.test(called.expression.getText())) {
            if (called.name.text === 'add' && given[0] && ts.isObjectLiteralExpression(given[0])) read(given[0])
            else if (called.name.text === 'preset') note(file, 'idioma', 'Os textos prontos de preset() não vieram. Escreva os textos das telas em labels, de createDocs().')
          }
        })
      }
    }
    look(base)
    return found && { ...found, words, names }
  }
  /** Only the choice of the language: the i18n of the site does it. */
  let onlyLanguage = false
  const made = (spec) => /(^|[/:])(\.source|collections)(\/(server|index))?$/.test(spec)
  let lucide = false

  /** The text of a file with the names of here. */
  function rewrite(path, text) {
    if (!/fumadocs|\.source|collections\/|\.provider\(|\.pageTree\b|\.data\.(load|getText)\(/.test(text) || path === configPath) return text
    const file = slash(relative(base, path))
    const source = parse(path, text)
    const imports = importsOf(source)
    const edits = []
    const change = (node, next) => edits.push({ start: node.getStart(), end: node.end, next })
    const extra = new Set()
    const take = (name, from = core, type = false) => extra.add(`import ${type ? 'type ' : ''}{ ${name} } from '${from}'`)
    /** Local name -> collection. */
    const own = new Map()
    const types = new Set()
    const glob = ({ dir, only }) => {
      let folder = slash(relative(dirname(path), resolve(base, dir)))
      if (!folder.startsWith('.')) folder = './' + folder
      return `import.meta.glob('${folder}/**/*.${only === 'meta' ? 'json' : only ? '{md,mdx}' : '{md,mdx,json}'}', { eager: true })`
    }
    const written = []
    for (const node of source.statements) {
      if (!(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) || !node.moduleSpecifier) continue
      const spec = node.moduleSpecifier.text
      if (made(spec) && collections.size && ts.isImportDeclaration(node)) {
        for (const el of node.importClause?.namedBindings?.elements ?? []) {
          const found = collections.get((el.propertyName ?? el.name).text)
          if (!found) continue
          own.set(el.name.text, found)
          if (!found.meta) written.push(`const ${el.name.text} = ${glob(found)}`)
        }
        change(node, '')
        continue
      }
      // The texts of the screens are in createDocs().
      if (ts.isImportDeclaration(node) && /^([.~]|@\/)/.test(spec) && texts.size) {
        const list = node.importClause?.namedBindings
        const kept = list && ts.isNamedImports(list) ? list.elements.filter((el) => !texts.has((el.propertyName ?? el.name).text)) : []
        if (list && ts.isNamedImports(list) && kept.length < list.elements.length) change(node, kept.length ? `import { ${kept.map((el) => el.getText()).join(', ')} } from ${node.moduleSpecifier.getText()}` : '')
        continue
      }
      if (!/^fumadocs-/.test(spec)) continue
      if (/^fumadocs-(ui\/i18n|core\/i18n\/middleware)$/.test(spec)) {
        change(node, '')
        continue
      }
      const clause = ts.isImportDeclaration(node) ? node.importClause : undefined
      const verb = ts.isImportDeclaration(node) ? 'import' : 'export'
      if (/\.css$/.test(spec)) {
        change(node, '')
        continue
      }
      if (/^fumadocs-core\/(link|framework)$/.test(spec)) {
        const place = spec.endsWith('link') ? 'next/link' : 'next/navigation'
        const parts = clause?.namedBindings && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements.map((el) => el.getText()) : []
        if (parts.every((name) => /^(use\w+|LinkProps)\b/.test(name))) change(node.moduleSpecifier, `'${place}'`)
        else note(file, 'biblioteca', `"${spec}" não tem equivalente direto.`)
        continue
      }
      const list = clause ? clause.namedBindings : node.exportClause
      if (list && ts.isNamespaceImport(list)) {
        if (spec === 'fumadocs-core/page-tree') {
          types.add(list.name.text)
          change(node, '')
          continue
        }
        const group = groups[/^fumadocs-ui\/components\/([\w-]+)$/.exec(spec)?.[1]]?.split(' ')
        if (group) {
          change(node, '')
          for (const name of group) extra.add(`import { ${name} as ${list.name.text}${name} } from '${screens}'`)
          written.push(`const ${list.name.text} = { ${group.map((name) => `${name}: ${list.name.text}${name}`).join(', ')} }`)
        } else note(file, 'biblioteca', `"${spec}" não tem equivalente direto.`)
        continue
      }
      const ui = /^fumadocs-ui\//.test(spec) && spec !== 'fumadocs-ui/og'
      const table = names[spec]
      const lines = new Map()
      const kept = []
      const typed = clause?.isTypeOnly || node.isTypeOnly
      const place = (from, to, name, type) => {
        const key = (typed || type ? 'type ' : '') + '|' + from
        lines.set(key, [...(lines.get(key) ?? []), to === name ? to : `${to} as ${name}`])
      }
      if (clause?.name) {
        if (/^fumadocs-ui\/(mdx|components\/)/.test(spec)) place(screens, 'docsComponents', clause.name.text)
        else kept.push('default')
      }
      for (const el of list?.elements ?? []) {
        const name = (el.propertyName ?? el.name).text
        const to = el.name.text
        if (ui && uiNames.has(name)) place(screens, name, to, el.isTypeOnly)
        else if (table?.[name]) place(core, table[name], to, el.isTypeOnly)
        else if (name === 'PageTree' && spec === 'fumadocs-core/server') types.add(to)
        // The calls that use them change below.
        else if (!/^(loader|lucideIconsPlugin|createMDXSource|toFumadocsSource|define(Docs|Collections)|(page|meta|frontmatter)Schema)$/.test(name)) kept.push(el.getText())
      }
      if (/^fumadocs-ui\/layouts\/(notebook|flux|glass|spacious)/.test(spec)) note(file, 'conferir', `O layout ${/layouts\/(\w+)/.exec(spec)[1]} virou o padrão. As cores e as medidas mudam em src/style.css.`)
      if (kept.length) {
        note(file, 'biblioteca', `${kept.join(', ')} de "${spec}" não tem equivalente direto. Veja o guia da documentação.`)
        lines.set('|' + spec, kept)
      }
      change(node, [...lines].map(([key, items]) => {
        const [type, from] = key.split('|')
        return `${verb} ${type}{ ${items.join(', ')} } from '${from}'`
      }).join('\n'))
    }
    const from = (node, name, spec) => {
      const found = ts.isIdentifier(node) && imports.get(node.text)
      return found && found.name === name && spec.test(found.spec)
    }
    for (const node of source.statements) {
      if (!ts.isVariableStatement(node)) continue
      for (const item of node.declarationList.declarations) {
        const found = collectionOf(item.initializer, imports, file)
        if (!found || !ts.isIdentifier(item.name)) continue
        own.set(item.name.text, found)
        change(item.initializer, glob(found))
      }
    }
    /** The files that a loader reads. */
    function filesOf(node) {
      if (ts.isCallExpression(node)) {
        if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'toFumadocsSource') return filesOf(node.expression.expression)
        if (from(node.expression, 'createMDXSource', /^fumadocs-mdx/) || from(node.expression, 'toFumadocsSource', /^fumadocs-mdx/)) {
          const parts = node.arguments.filter((item) => !(ts.isArrayLiteralExpression(item) && !item.elements.length) && !own.get(item.getText())?.meta).map(filesOf)
          return parts.includes(undefined) ? undefined : parts.length === 1 ? parts[0] : { text: `{ ${parts.map((part) => '...' + part.text).join(', ')} }`, schema: parts.find((part) => part.schema)?.schema }
        }
      }
      const found = ts.isIdentifier(node) && own.get(node.text)
      return found && { text: node.text, schema: found.schema }
    }
    function schemaText({ node, extended, imports: there }) {
      visit(node, (inner) => {
        const found = ts.isIdentifier(inner) && !(ts.isPropertyAccessExpression(inner.parent) && inner.parent.name === inner) && !(ts.isPropertyAssignment(inner.parent) && inner.parent.name === inner) && there.get(inner.text)
        if (found && there !== imports) {
          const spec = found.spec.startsWith('.') ? slash(relative(dirname(path), resolve(base, found.spec))).replace(/^(?!\.)/, './') : found.spec
          extra.add(`import ${found.name === 'default' ? inner.text : found.name === '*' ? '* as ' + inner.text : `{ ${found.name === inner.text ? '' : found.name + ' as '}${inner.text} }`} from '${spec}'`)
        }
      })
      if (!extended) return node.getText()
      if (![...there.keys()].includes('z')) extra.add(`import { z } from 'zod'`)
      return `z.object(${node.getText()})`
    }
    const icons = (usual) => {
      lucide = true
      take('iconsOf')
      if (!imports.has('icons') || !/^lucide/.test(imports.get('icons').spec)) extra.add(`import { icons } from 'lucide'`)
      return `icon: iconsOf(icons${usual ? ', ' + usual : ''})`
    }
    visit(source, (node) => {
      if (ts.isQualifiedName(node) && types.has(node.left.getText()) && tree[node.right.text]) {
        change(node, tree[node.right.text])
        take(tree[node.right.text], core, true)
      }
      // The older name of getPageTree(), as in source.pageTree[lang].
      if (ts.isPropertyAccessExpression(node) && node.name.text === 'pageTree' && ts.isIdentifier(node.expression) && /source$/i.test(imports.get(node.expression.text)?.spec ?? '')) {
        const by = ts.isElementAccessExpression(node.parent) && node.parent.expression === node ? node.parent : undefined
        change(by ?? node, `${node.expression.text}.getPageTree(${by?.argumentExpression.getText() ?? ''})`)
      }
      if (language && ts.isVariableStatement(node) && node.declarationList.declarations.every(({ name }) => (ts.isIdentifier(name) ? [name] : name.elements.map((el) => el.name)).every((one) => texts.has(one.getText())))) return change(node, '')
      if (ts.isJsxAttribute(node) && node.name.getText() === 'i18n' && node.initializer?.expression && ts.isCallExpression(node.initializer.expression)) {
        const { arguments: given } = node.initializer.expression
        change(node.initializer, `{{ locale: ${given.at(-1)?.getText() ?? 'undefined'} }}`)
      }
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && language && imports.get(node.expression.text)?.name === 'defineI18n' && node.arguments[0]?.properties && Object.keys(language.names).length)
        edits.push({ start: node.arguments[0].end - 1, end: node.arguments[0].end - 1, next: `${node.arguments[0].properties.hasTrailingComma ? '' : ', '}names: { ${language.languages.map((code) => `${JSON.stringify(code)}: ${JSON.stringify(language.names[code] ?? code)}`).join(', ')} } ` })
      if (ts.isCallExpression(node) && from(node.expression, 'createI18nMiddleware', /^fumadocs-core/)) {
        const { parent } = node
        extra.add("import { NextResponse } from 'next/server'")
        if (ts.isExportAssignment(parent)) {
          onlyLanguage = true
          change(parent, 'export default function proxy() {\n  return NextResponse.next()\n}')
        } else if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
          change(parent.parent.parent, '')
          const name = parent.name.text
          visit(source, (use) => {
            if (ts.isCallExpression(use) && use.expression.getText() === name) change(ts.isAwaitExpression(use.parent) ? use.parent : use, 'NextResponse.next()')
          })
        } else change(node, '(() => NextResponse.next())')
      }
      // The words of the original are in English.
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === 'HomeLayout' && /^fumadocs-ui/.test(imports.get('HomeLayout')?.spec ?? '') && !node.attributes.getText().includes('labels')) {
        edits.push({ start: node.tagName.end, end: node.tagName.end, next: ' labels={english}' })
        extra.add("import { english } from '@tessurix/runtime/docs'")
      }
      if (!ts.isCallExpression(node)) return
      const { expression: called } = node
      if (ts.isPropertyAccessExpression(called) && /\.data$/.test(called.expression.getText()) && !text.includes('fetch(' + called.expression.getText())) {
        if (called.name.text === 'load' && !node.arguments.length) change(node, called.expression.getText())
        if (called.name.text === 'getText') change(node, called.expression.getText() + '.source')
      }
      // The search here needs no language, and finds the words of all of them.
      const [, settings] = from(called, 'createFromSource', /^fumadocs-core/) ? node.arguments : []
      if (settings && ts.isObjectLiteralExpression(settings)) {
        const rest = settings.properties.filter((item) => !/^(language|localeMap|tokenizer)$/.test(nameOf(item)))
        for (const item of rest) if (nameOf(item) !== 'buildIndex') note(file, 'textos', (nameOf(item) || item.getText()) + ' de createFromSource() não tem equivalente.')
        const index = rest.find((item) => nameOf(item) === 'buildIndex')
        const value = index && (ts.isMethodDeclaration(index) ? index.getText().replace('buildIndex', 'index') : `index: ${valueOf(index).getText()}`)
        change(node, `${called.getText()}(${node.arguments[0].getText()}${value ? `, { ${value} }` : ''})`)
      }
      if (!from(called, 'loader', /^fumadocs-core\/source$/)) return
      const [first, second] = node.arguments
      const options = second ?? first
      const given = second ? first : valueOf(prop(first, 'source'))
      const files = given && filesOf(given)
      if (!files || !ts.isObjectLiteralExpression(options)) return note(file, 'textos', 'Escreva createDocs({ files: import.meta.glob(…, { eager: true }) }), de @tessurix/runtime/docs, no lugar de loader().')
      const parts = ['files' + (files.text === 'files' ? '' : ': ' + files.text)]
      for (const item of options.properties) {
        const name = nameOf(item)
        if (name === 'source') continue
        if (/^(baseUrl|i18n)$/.test(name)) parts.push(item.getText())
        else if (/^(url|slugs)$/.test(name)) {
          parts.push(item.getText())
          note(file, 'conferir', name + ' de loader(): confira o que ele recebe em createDocs().')
        } else if (name === 'icon' && /lucide/.test(imports.get('icons')?.spec ?? '')) parts.push(icons())
        else if (name === 'icon') {
          parts.push(item.getText())
          note(file, 'conferir', 'icon de createDocs() desenha com o h do Tessurix.')
        } else if (name === 'plugins' && ts.isArrayLiteralExpression(valueOf(item) ?? item)) {
          for (const plugin of valueOf(item).elements)
            if (ts.isCallExpression(plugin) && from(plugin.expression, 'lucideIconsPlugin', /^fumadocs-core/)) parts.push(icons(valueOf(prop(plugin.arguments[0], 'defaultIcon'))?.getText()))
            else note(file, 'textos', plugin.getText().replace(/\(.*$/s, '') + ' de loader() não tem equivalente.')
        } else note(file, 'textos', (name || item.getText()) + ' de loader() não tem equivalente.')
      }
      if (files.schema) parts.push('schema: ' + schemaText(files.schema))
      parts.push('labels: ' + (language ? `{ ${language.languages.map((code) => `${/^\w+$/.test(code) ? code : `'${code}'`}: ${language.words[code] ? `{ ...english, ${Object.entries(language.words[code]).map(([name, value]) => `${name}: ${JSON.stringify(value)}`).join(', ')} }` : 'english'}`).join(', ')} }` : 'english'))
      take('createDocs, english')
      change(node, `createDocs({ ${parts.join(', ')} })`)
    })
    // The drawings, without React.
    if (lucide && imports.get('icons')?.spec === 'lucide-react')
      for (const node of source.statements) {
        const list = ts.isImportDeclaration(node) && node.moduleSpecifier.text === 'lucide-react' && node.importClause?.namedBindings
        if (list && ts.isNamedImports(list) && list.elements.length === 1) change(node.moduleSpecifier, `'lucide'`)
      }
    // An import that only had createElement for the icons.
    let next = text
    for (const { start, end, next: line } of edits.sort((a, b) => b.start - a.start)) next = next.slice(0, start) + line + next.slice(end)
    const { statements } = parse(path, next)
    const after = statements.findIndex((node) => !ts.isImportDeclaration(node))
    const last = statements[after < 0 ? statements.length - 1 : after - 1]?.end ?? 0
    const lines = [...extra, ...written]
    next = lines.length ? next.slice(0, last) + (last ? '\n' : '') + lines.join('\n') + (last ? '' : '\n') + next.slice(last) : next
    // createElement of React, which only drew the icons.
    return next.replace(/^import \{ createElement \} from 'react';?\n/m, (line) => (next.split('createElement').length > 2 ? line : ''))
  }

  /** The components that a text imports. */
  function rewriteText(path, text) {
    if (!/^import\s.*fumadocs-/m.test(text)) return text
    return text.replace(/^import\s.*['"]fumadocs-[^'"]+['"];?[ \t]*$/gm, (line) => rewrite(path.replace(/\.mdx?$/, '.tsx'), line).trimEnd().replace(/^const /m, 'export const '))
  }
  /** The style sheet of the project. */
  function style(css) {
    if (!/@import\s+['"]fumadocs-ui\//.test(css)) return css
    let first = true
    return css.replace(/@import\s+['"]fumadocs-ui\/([^'"]+)['"][^;]*;[ \t]*\n?/g, (_, name) => {
      const color = /^css\/(\w+)\.css$/.exec(name)?.[1]
      if (color && !/^(neutral|preset|black)$/.test(color)) note('src/style.css', 'conferir', `As cores do tema ${color} não vieram. Escreva as variáveis --color-fd-*, como --color-fd-primary, em src/style.css.`)
      const line = first ? "@import '@tessurix/runtime/docs.css';\n" : ''
      first = false
      return line
    }).replace(/@source\s+['"][^'"]*fumadocs[^'"]*['"][^;]*;[ \t]*\n?/g, '') + '\n/* As bordas sem cor usam a da documentação. */\n@layer base {\n  *,\n  ::after,\n  ::before {\n    border-color: var(--color-fd-border);\n  }\n}\n'
  }
  return {
    rewrite,
    language,
    get onlyLanguage() {
      return onlyLanguage
    },
    rewriteText,
    style,
    notes,
    mdx,
    written: join(base, '.source'),
    config: configPath,
    packages: () => ({ shiki: '^4.0.0', 'remark-gfm': '^4.0.0', ...(lucide && { lucide: dependencies['lucide-react'] ?? '^1.0.0' }) }),
    /** The files that a text shows, besides other texts. */
    includes(path, text) {
      return [...text.matchAll(/<include[^>]*>\s*([^<\s#]+)/g)].map(([, name]) => resolve(dirname(path), posix.normalize(name))).filter((file) => existsSync(file) && !/\.mdx?$/.test(file))
    },
  }
}
