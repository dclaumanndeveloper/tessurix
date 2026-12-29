// tessurix migrate-next <next project> --write <tessurix project>
// Edits the source text in place, so names, comments and format are kept. What needs a decision goes to a report.
import { carryTools } from './next-tools.mjs'
import { screens } from './next-docs.mjs'
import { bags, ownAnimations, ownPackages, packagesIn, sharedPackages } from './next-own.mjs'
import { authClient, authImports, authRules, authTypes, optionsImport, readAuth } from './next-auth.mjs'
import { extraction, fromPo, intlImports, intlRules, intlTypes, readIntl, routingText } from './next-intl.mjs'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, posix, relative, resolve } from 'node:path'
import { i18nextConfig, i18nextFile, i18nextNames, i18nextRules, i18nextText } from './next-i18next.mjs'
import { clerkFile, clerkNames, clerkRules, clerkText } from './next-clerk.mjs'
import { apolloImports, apolloRules, ownWorker, asModule, sitemapOf, workerRules, workerText } from './next-extras.mjs'
import { placedIn, programsOf, veliteCommands, veliteRules } from './next-generate.mjs'
import { cacheImports, mainOf, cacheRules, cookieRules, entriesOf, entryRules, formRules, numberOf, oldImage, oldImages, periodOf, richServer, searchText, serverRules, useRules } from './next-rules.mjs'
import { cspText, servicesOf } from './next-csp.mjs'
import { writePrisma } from './next-prisma.mjs'
import { compilerRule, jsxSource, projectTypes, relayFiles, typeOptions } from './next-compiler.mjs'
import { readConfigs } from './next-configs.mjs'
import { drawnExports, loaderOf, readLoaders, webpackNote } from './next-loaders.mjs'
import { pagesImports } from './next-pages.mjs'
import { hasIcons, iconModules, isIcon, isIcons, ownIcons } from './next-icons.mjs'
import { clientComponent, onlyEdge, packageFont, packageObject, placeOf, readProject, slash, ts, walk } from './next-source.mjs'

const K = ts.SyntaxKind
const svgNames = new Set(
  'viewBox gradientUnits gradientTransform spreadMethod patternUnits patternContentUnits patternTransform preserveAspectRatio textLength startOffset markerWidth markerHeight markerUnits refX refY pathLength clipPathUnits maskUnits maskContentUnits stdDeviation'.split(' '),
)
const lower = new Set(
  'tabIndex readOnly maxLength minLength autoComplete autoFocus colSpan rowSpan dateTime srcSet crossOrigin noValidate encType inputMode spellCheck contentEditable hrefLang referrerPolicy allowFullScreen playsInline autoPlay fetchPriority formAction formMethod formNoValidate popoverTarget popoverTargetAction itemProp itemScope itemType itemID srcLang useMap enterKeyHint autoCapitalize accessKey'.split(' '),
)
const pictures = /\.(png|jpe?g|webp|avif|gif|svg|ico|bmp)$/i
const renamed = { className: 'class', htmlFor: 'for', defaultValue: 'value', defaultChecked: 'checked' }
function attribute(name) {
  if (renamed[name]) return renamed[name]
  if (lower.has(name)) return name.toLowerCase()
  if (svgNames.has(name) || !/^[a-z]+[A-Z]/.test(name) || /^on[A-Z]/.test(name)) return name
  return name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())
}
const unitless = /^(opacity|zIndex|fontWeight|lineHeight|flex|flexGrow|flexShrink|order|zoom|aspectRatio|columnCount|scale|gridRow|gridColumn)$/
/** Weights of the variable fonts of most projects, for when next is not installed. */
const weights = new Map(Object.entries({
  '100..900': 'Inter Geist Geist_Mono Roboto Montserrat Raleway Noto_Sans Work_Sans Outfit Urbanist Lexend',
  '300..800': 'Open_Sans', '100..1000': 'DM_Sans', '200..1000': 'Nunito', '200..800': 'Manrope Plus_Jakarta_Sans', '300..700': 'Space_Grotesk Quicksand Fira_Code',
  '400..900': 'Playfair_Display', '300..900': 'Figtree Rubik', '100..800': 'Sora JetBrains_Mono', '100..700': 'Roboto_Mono', '400..700': 'Lora', '200..900': 'Source_Sans_3', '200..700': 'Oswald',
}).flatMap(([range, names]) => names.split(' ').map((name) => [name.replaceAll('_', ' '), range])))
const reactTypes = {
  ReactNode: 'Child', ReactElement: 'HTMLElement', CSSProperties: 'CSSProperties', PropsWithChildren: null, FC: null, FunctionComponent: null, ComponentType: null,
}
const attrTypes = /^(HTMLAttributes|HTMLProps|SVGProps|SVGAttributes|DetailedHTMLProps|ComponentProps|ComponentPropsWithoutRef|\w+HTMLAttributes)$/
const kebab = (text) => text.replace(/([a-z\d])([A-Z])/g, '$1-$2').replace(/[^A-Za-z\d]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
const quote = (text) => "'" + text.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "'"
const isProp = (object, name) =>
  object?.properties.find((p) => (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && p.name.getText() === name)
const unwrap = (node) => {
  while (node && (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node))) node = node.expression
  return node
}
const objectOf = (node) => {
  const value = unwrap(node)
  return value && ts.isObjectLiteralExpression(value) ? value : undefined
}

const tagOf = (...names) => names.map((name) => name[0].toUpperCase() + name.slice(1)).join('')
const reactHead = `import { reactComponent } from '@tessurix/react'`
const isTag = (node) => ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxClosingElement(node)
/** Names used as elements, and the parts of each one, such as Root in <Tabs.Root>. */
function partsOf(source) {
  const found = new Map()
  walk(source, (node) => {
    if (!isTag(node)) return
    const [name, part] = node.tagName.getText().split('.')
    if (!found.has(name)) found.set(name, new Set())
    if (part) found.get(name).add(part)
  })
  return found
}
/** Something other than an element reads the whole package. */
function usesWhole(source, name) {
  let found = false
  walk(source, (node) => {
    if (ts.isIdentifier(node) && node.text === name && !ts.isNamespaceImport(node.parent) && !(ts.isPropertyAccessExpression(node.parent) && isTag(node.parent.parent))) found = true
  })
  return found
}
/** target: the project that receives the files, which may have the packages when the other one does not. */
/** import 'swiper/css': the name of a style sheet in the exports of the package. */
function styleOf(base, spec) {
  const [, name, rest] = /^((?:@[^/]+\/)?[^./@][^/]*)\/(.+)$/.exec(spec) ?? []
  const file = name && join(base, 'node_modules', name, 'package.json')
  if (!file || !existsSync(file)) return false
  const leads = (value) => (typeof value === 'string' ? value.endsWith('.css') : !!value && typeof value === 'object' && Object.values(value).some(leads))
  return leads(JSON.parse(readFileSync(file, 'utf8')).exports?.['./' + rest])
}

/** The margins inside <body> do not leave it. A <body> that is a flex or a grid stays one. */
const bodyStyle = (look) => (/[\s"'`](inline-)?(flex|grid)(?=[\s"'`])/.test(look) ? '' : 'display:flow-root;') + 'min-height:100vh'

export function convertNext(root, target) {
  const folders = [resolve(root), ...(target ? [resolve(target)] : []), process.cwd()]
  const project = readProject(root, folders.slice(1))
  // Packages that only have fonts, such as geist/font/sans.
  for (const file of project.files.values())
    for (const item of file.imports) {
      const list = !item.file && /font/i.test(item.spec) && !item.spec.startsWith('next/') && item.node.importClause?.namedBindings
      if (!list || !ts.isNamedImports(list)) continue
      const found = list.elements.map((el) => [el.name.text, packageFont(folders, item.spec, (el.propertyName ?? el.name).text)])
      if (found.length && found.every(([, font]) => font)) item.fonts = new Map(found)
    }
  const { base, app, files, routes, texts, pages } = project
  const webfonts = []
  const known = fontData(base)
  const auth = readAuth(project)
  const intl = readIntl(project)
  const extracted = extraction(base)
  const output = new Map() // path -> text
  const copies = new Map() // path -> source file
  const review = [...project.kept]
  const styles = new Set()
  /** Style sheets that the files import from packages. */
  const packageStyles = new Set()
  const sass = new Set()
  const fonts = new Map()
  const fontPackages = new Set()
  const data = new Set()
  /** The folder that / names in import.meta.glob. */
  let globRoot
  const usedFiles = new Set()
  const islands = new Map()
  const clerkGuards = new Set()
  const i18nextParts = new Map()
  let usesActions = false
  let markdown = false
  let remoteText = false
  let frontmatter = false
  let evaluates = false
  const note = (file, node, kind, text) => {
    const row = node ? file.source.getLineAndCharacterOfPosition(node.getStart(file.source)).line : 0
    // A part that left its file is reported where it was.
    const { name, line } = file.from ? { name: file.from.name, line: Math.max(1, file.from.line + row + 2) } : { name: file.name, line: (file.places?.[row] ?? row) + 1 }
    if (!review.some((r) => r.file === name && r.line === line && r.kind === kind)) review.push({ file: name, line, kind, text })
  }
  /** Components of @next/third-parties/google in use. */
  const google = new Set()
  /** Style sheets of other sites in the head. */
  const sheets = []
  /** Origins of the scripts of other sites. */
  const scripts = new Set()
  const general = (file, kind, text) => review.push({ file, line: 0, kind, text })
  const loading = readLoaders(base)
  const elements = jsxSource(base)
  for (const { file, text } of loading.notes) general(file, 'configuração', text)
  for (const path of loading.files) {
    if (path.startsWith('..') || !existsSync(join(base, path))) continue
    copies.set(posix.normalize(path), join(base, path))
    if (/(require\(|from\s*)['"]\.\.?\//.test(readFileSync(join(base, path), 'utf8'))) general(path, 'configuração', 'Este loader usa outros arquivos do projeto. Copie-os para o destino.')
  }
  const isDrawing = (path) => !!loaderOf(loading, base, path)?.drawing

  /** Parts of pages/ that only bring data. */
  const separated = new Set()
  /** Pages whose props have the type of the function that brings the data. */
  const borrowed = new Map()
  // ---------------------------------------------------------------- places
  /** Whether a value of the file changes, such as a list in memory. Only .server files have one copy for all pages and actions. */
  const changing = new Map()
  const keepsState = (file) => {
    if (!changing.has(file)) {
      const names = new Set(file.source.statements.flatMap((node) => (ts.isVariableStatement(node) ? node.declarationList.declarations.filter((item) => ts.isIdentifier(item.name)).map((item) => item.name.text) : [])))
      const root = (node) => (ts.isIdentifier(node) ? node.text : ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node) || ts.isNonNullExpression(node) ? root(node.expression) : undefined)
      const writes = /^(push|pop|shift|unshift|splice|sort|reverse|fill|set|add|delete|clear)$/
      let found = false
      for (const other of names.size ? files.values() : []) {
        const own = other === file ? names : new Set(other.imports.filter((item) => item.file === file).flatMap(({ node }) => (node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings) ? node.importClause.namedBindings.elements.filter((el) => names.has((el.propertyName ?? el.name).text)).map((el) => el.name.text) : [])))
        if (own.size) walk(other.source, (node) => {
          const target =
            ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment ? node.left
            : (ts.isPrefixUnaryExpression(node) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator)) || ts.isPostfixUnaryExpression(node) ? node.operand
            : ts.isDeleteExpression(node) ? node.expression
            : ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && writes.test(node.expression.name.text) ? node.expression.expression
            : undefined
          if (target && own.has(root(target))) found = true
        })
      }
      changing.set(file, found)
    }
    return changing.get(file)
  }
  const needsServer = (file) =>
    !file.tsx && file.server && !file.browser &&
    (keepsState(file) || file.imports.some((item) => !item.target && !item.node.importClause?.isTypeOnly && !/^next(-intl)?(\/|$)/.test(item.spec)))
  /** The files whose elements Tessurix draws, and not React. */
  const drawnHere = new Set()
  const sidesOf = (file) => (file.tsx && file.server && file.browser && !file.client && !file.react ? ['server', 'browser'] : [file.browser || (file.client && !file.server) ? 'browser' : 'server'])
  const iconSides = iconModules(files, (file) => (file.react ? ['browser'] : sidesOf(file)))
  /** A page and a component of React get different icons from it. */
  const isDouble = (file) => iconSides.get(file)?.size === 2 && !keepsState(file)
  const outOf = (file, where) => {
    const place = placeOf(file)
    if (where === 'browser' && isDouble(file)) return place + '.react.ts'
    // A page of pages/ written in MDX.
    if (file.ending) return place + '.react' + file.ending
    // The names that the build looks for.
    if (file.program) return place + '.ts'
    if (file.elements) return place + (where === 'browser' ? '.react' : '') + (file.tsx ? '.tsx' : '.ts')
    if (file.request) return place + '.server.ts' + (file.tsx ? 'x' : '')
    if (file.actions) return where === 'browser' ? place + '.ts' : place + '.server.ts' + (file.tsx ? 'x' : '')
    if (!file.tsx) return needsServer(file) ? place + '.server.ts' : place + '.ts'
    if (file.react || file.client || !file.server || !file.browser) return place + '.tsx'
    return where === 'browser' ? place + '.react.tsx' : place + '.tsx'
  }
  const link = (from, to) => {
    const path = posix.relative(posix.dirname(from), to).replace(/\.tsx?$/, '.js')
    return path.startsWith('.') ? path : './' + path
  }
  const missing = new Set()
  /** A component that a package marks with "use client" runs in the browser, as in Next.js. */
  const isClient = (spec, name) => {
    const found = clientComponent(folders, spec, name) ?? (bags[spec] ? true : undefined)
    if (found === undefined) missing.add(spec.split('/').slice(0, spec[0] === '@' ? 2 : 1).join('/'))
    return found
  }
  /** The component counts its children or draws each one apart. */
  const eachChild = (file) => /\bChildren\.(map|forEach|toArray|count|only)\b|\bchildren\b[!?]?(\.(map|length|filter|slice|at)\b|\[)/.test(file.text)
  /** file: a file of the project, or the name of a package. */
  /** wrap: a function of @tessurix/react around the component. */
  function island(file, name, called = name, wrap) {
    const own = typeof file !== 'string'
    const key = (own ? file.path : file) + '#' + name
    if (!islands.has(key)) {
      const label = !own ? kebab(called) : name === 'default' ? kebab(basename(placeOf(file)) === 'page' ? file.name.replace(/\.\w+$/, '') : basename(placeOf(file))) : kebab(name)
      let path = 'src/pages/react/' + label + '.client.tsx'
      for (let n = 2; output.has(path); n++) path = 'src/pages/react/' + label + '-' + n + '.client.tsx'
      islands.set(key, path)
      const view = own ? link(path, outOf(file, 'browser')) : file
      output.set(path, `import { ${wrap ? wrap + ', ' : ''}reactComponent } from '@tessurix/react'\nimport ${name === 'default' ? 'View' : `{ ${name} as View }`} from '${view}'\n\nexport default reactComponent(${wrap ? wrap + '(View)' : 'View'}${own && eachChild(file) ? ", { children: 'list' }" : ''})\n`)
    }
    return islands.get(key)
  }

  const placeOfText = (path, where) => {
    const text = texts.find((item) => item.path === path)
    const own = text?.place
    // import.meta.glob finds it there.
    if (text?.outside && where !== 'browser') return text.name
    const place = own ? own + extname(path) : posix.join('src', slash(relative(base, path)).replace(/^src\//, ''))
    return where === 'browser' ? place.replace(/(\.mdx?)$/, '.react$1') : place
  }
  /** The options of next/font become a call in site.fonts. Only written values are copied. */
  function webfont(file, node, family, options) {
    const text = (name) => isProp(options, name)?.initializer?.getText()
    const fixed = (value) => !value || !/[A-Za-z_$][\w$]*\s*(?![\w$]*['"`])/.test(value.replace(/'[^']*'|"[^"]*"/g, '').replace(/\b(true|false|src|path|weight|style)\b/g, ''))
    const all = ['weight', 'style', 'subsets', 'display', 'preload', 'src'].map(text)
    if (!all.every(fixed)) return false
    const [weight, style, subsets, display, preload] = all
    const rest = (display ? ', display: ' + display : '') + (preload ? ', preload: ' + preload : '')
    if (family !== 'localFont') {
      const wght = known?.[family]?.axes?.find((axis) => axis.tag === 'wght')
      const automatic = !weight || /^['"]variable['"]$/.test(weight)
      const range = wght ? wght.min + '..' + wght.max : known?.[family] ? undefined : (weights.get(family) ?? '100..900')
      if (automatic && !known?.[family] && !weights.has(family)) note(file, node, 'conferir', 'Confira o peso de ' + family + ' em site.fonts. Fontes variáveis usam uma faixa, como 100..900.')
      webfonts.push(`googleFont({ family: ${quote(family)}` + (automatic ? (range ? `, weight: '${range}'` : '') : ', weight: ' + weight) + (style ? ', style: ' + style : '') + (subsets ? ', subsets: ' + subsets : '') + rest + ' })')
      return true
    }
    const src = unwrap(isProp(options, 'src')?.initializer)
    const items = src && ts.isArrayLiteralExpression(src) ? src.elements.map(objectOf) : [options]
    const lines = []
    for (const item of items) {
      const path = isProp(item, item === options ? 'src' : 'path')?.initializer
      if (!path || !ts.isStringLiteralLike(path)) return false
      const from = resolve(dirname(file.path), path.text)
      if (!/\.woff2?$/.test(from) || !existsSync(from)) return false
      const own = (name) => isProp(item, name)?.initializer?.getText() ?? text(name)
      copies.set('public/fonts/' + basename(from), from)
      lines.push(`localFont({ family: ${quote(node.name.getText())}, src: '/fonts/${basename(from)}'` + (own('weight') ? ', weight: ' + own('weight') : '') + (own('style') ? ', style: ' + own('style') : '') + rest + ' })')
    }
    webfonts.push(...lines)
    return true
  }

  // ---------------------------------------------------------------- one file
  function editor(file) {
    const edits = []
    const add = (start, end, text) => edits.push({ start, end, text })
    return {
      add,
      replace: (node, text) => add(node.getStart(file.source), node.end, text),
      remove(node) {
        let end = node.end
        while (/[ \t;]/.test(file.text[end] ?? '')) end++
        if (file.text[end] === '\r') end++
        let start = node.getStart(file.source)
        if (file.text[end] === '\n') {
          end++
          // The whole line leaves, with its indentation.
          const line = file.text.lastIndexOf('\n', start - 1) + 1
          if (/^[ \t]*$/.test(file.text.slice(line, start))) start = line
        }
        add(start, end, '')
      },
      result(from = 0, to = file.text.length) {
        const list = edits.filter((e) => e.start >= from && e.end <= to).sort((a, b) => a.start - b.start || b.end - a.end)
        let text = ''
        let at = from
        for (const { start, end, text: next } of list) {
          // Beside a line that left, with its end.
          if (start === end && start < at) text += next + (file.text[at - 1] === '\n' && !next.endsWith('\n') ? '\n' : '')
          if (start < at) continue // inside a part that was replaced
          text += file.text.slice(at, start) + next
          at = end
        }
        return text + file.text.slice(at, to)
      },
    }
  }
  const specText = (item, names) => (item === undefined ? '' : item) + (names.length ? (item ? ', ' : '') + '{ ' + names.join(', ') + ' }' : '')

  function transform(file, where, out, title) {
    const server = where === 'server'
    const views = server && file.tsx && !file.react // drawn by Tessurix
    const edit = editor(file)
    const runtime = new Set()
    const extra = [] // lines after the imports
    const heads = []
    const wrapped = new Map()
    const joined = new Map() // Tabs.Root of a package -> TabsRoot
    const images = new Map() // name -> it is next/legacy/image
    const local = { link: undefined, suspense: undefined, fragment: undefined, form: undefined }
    const packages = new Set() // names of components that came from packages
    const drawings = new Set() // names of components made from SVG files
    /** The address of a file that a loader reads, or of an SVG that is a component here. */
    const loaded = (target, spec) => {
      const found = loaderOf(loading, base, target)
      const [query] = /\?.*$/.exec(spec) ?? ['']
      const own = slash(relative(base, target))
      const path = own.startsWith('public/') ? own : posix.join('src', own.replace(/^src\//, ''))
      copies.set(path, target)
      if (!found?.drawing) return link(out, path) + (found ? query : '')
      return link(out, path) + (query ? '' : (where === 'browser' || file.react || file.client ? '?react' : '?component') + (found.icon ? '&icon' : ''))
    }
    const report = (node, kind, text) => note(file, node, kind, text)
    if (server && !file.react) drawnHere.add(out)
    const placeFor = (other) => outOf(other, file.react && isDouble(other) ? 'browser' : where)

    function importLines(item) {
      const { node, spec, target, file: other } = item
      const clause = node.importClause
      const named = clause?.namedBindings && ts.isNamedImports(clause.namedBindings) ? [...clause.namedBindings.elements] : []
      const whole = clause?.namedBindings && ts.isNamespaceImport(clause.namedBindings) ? clause.namedBindings.name.text : undefined
      const text = (el) => (el.propertyName ? el.propertyName.text + ' as ' : '') + el.name.text
      const kind = (el) => {
        const name = (el.propertyName ?? el.name).text
        return clause.isTypeOnly || el.isTypeOnly || other?.exports.get(name) === 'type' ? 'type' : 'value'
      }
      const types = named.filter((el) => kind(el) === 'type').map(text)
      const values = named.filter((el) => kind(el) === 'value')
      const lines = []
      const both = (path, first = clause?.name?.text) => {
        if (clause?.isTypeOnly) return lines.push(`import type ${specText(first, named.map(text))} from '${path}'`)
        if (whole) return lines.push(`import ${first ? first + ', ' : ''}* as ${whole} from '${path}'`)
        if (first || values.length) lines.push(`import ${specText(first, values.map(text))} from '${path}'`)
        if (types.length) lines.push(`import type { ${types.join(', ')} } from '${path}'`)
      }
      if (!clause) {
        if (target && /\.(css|scss|sass)$/.test(target)) {
          if (target.endsWith('.css')) styles.add(target)
          else sass.add(target)
          return []
        }
        if (/\.css$/.test(spec) || styleOf(base, spec)) {
          packageStyles.add(spec)
          return []
        }
        return [`import '${other ? link(out, placeFor(other)) : spec}'`]
      }
      if (item.generated) {
        both(link(out, posix.join('src', slash(relative(base, item.generated)).replace(/^src\//, ''))))
        return lines
      }
      const texts = intlImports({ item, server, views, local, intl, report })
      if (texts) {
        if (texts.rest?.length) texts.lines.push(`import ${clause.isTypeOnly ? 'type ' : ''}{ ${texts.rest.map(text).join(', ')} } from '${link(out, placeFor(other))}'`)
        return texts.lines
      }
      const drawn = other && named.length ? drawnExports(other, isDrawing) : new Map()
      if (named.some((el) => drawn.has((el.propertyName ?? el.name).text))) {
        // Straight from the drawing, because a page and an island need different components.
        for (const el of named) {
          const target = drawn.get((el.propertyName ?? el.name).text)
          if (!target) continue
          drawings.add(el.name.text)
          lines.push(`import ${el.name.text} from '${loaded(target, '')}'`)
        }
        const rest = named.filter((el) => !drawn.has((el.propertyName ?? el.name).text)).map(text)
        if (rest.length) lines.push(`import { ${rest.join(', ')} } from '${link(out, placeFor(other))}'`)
        return lines
      }
      // with { type: 'text' } and with { turbopackLoader: 'raw-loader' }: the build has the same words.
      const asks = Object.fromEntries((node.attributes?.elements ?? []).map((item) => [item.name.text, item.value.text]))
      if (target && (/^(text|bytes)$/.test(asks.type) || Object.keys(asks).some((name) => name.startsWith('turbopack')))) {
        const path = other ? placeFor(other) : posix.join('src', slash(relative(base, target)).replace(/^src\//, ''))
        if (!other) copies.set(path, target)
        const loader = asks.turbopackLoader
        if (loader?.startsWith('.') && existsSync(join(base, loader))) copies.set(posix.normalize(loader), join(base, loader))
        const given = node.importClause?.getText()
        return [`import ${given ? given + ' from ' : ''}'${other ? link(out, path) : link(out, path)}' ${node.attributes.getText()}`]
      }
      if (other) {
        if (other.actions && !server) usesActions = true
        if ((server && other.client && other.still) || (views && other.react)) {
          const from = link(out, outOf(other, 'browser'))
          const shown = (name) => /^[A-Z]/.test(name)
          const parts = [clause.name && [clause.name.text, 'default'], ...values.map((el) => [el.name.text, (el.propertyName ?? el.name).text])].filter(Boolean)
          for (const [name] of parts) if (shown(name)) wrapped.set(name, name + 'View')
          const first = clause.name && (shown(clause.name.text) ? clause.name.text + 'View' : clause.name.text)
          const rest = values.map((el) => (shown(el.name.text) ? (el.propertyName ?? el.name).text + ' as ' + el.name.text + 'View' : text(el)))
          if (first || rest.length) lines.push(`import ${specText(first, rest)} from '${from}'`)
          if (types.length) lines.push(`import type { ${types.join(', ')} } from '${from}'`)
          return lines
        }
        if (server && other.client) {
          const missing = named.filter((el) => kind(el) === 'value' && !/^[A-Z]/.test(el.name.text))
          if (missing.length || whole) report(node, 'componente', 'Uma página do servidor usa um valor de um arquivo "use client". Mova o valor para um módulo comum.')
          if (clause.name) lines.push(`import ${clause.name.text} from '${link(out, island(other, 'default'))}'`)
          for (const el of values.filter((el) => !missing.includes(el)))
            lines.push(`import ${el.name.text} from '${link(out, island(other, (el.propertyName ?? el.name).text))}'`)
          const from = link(out, outOf(other, 'browser'))
          if (missing.length) lines.push(`import { ${missing.map(text).join(', ')} } from '${from}'`)
          if (types.length) lines.push(`import type { ${types.join(', ')} } from '${from}'`)
          return lines
        }
        const replaced = optionsImport(file, other, auth, routes.find((route) => route.file === file)?.kind)
        if (replaced && values.some((el) => (el.propertyName ?? el.name).text === auth.options.name)) {
          const rest = values.filter((el) => (el.propertyName ?? el.name).text !== auth.options.name).map(text)
          return [`import { ${[replaced, ...rest].join(', ')} } from '${link(out, placeFor(other))}'`]
        }
        both(link(out, placeFor(other)))
        return lines
      }
      if (target && loaderOf(loading, base, target)) {
        // The other form of SVGR: import { ReactComponent as Logo } from './logo.svg'.
        const first = clause.name?.text ?? (isDrawing(target) ? named.find((el) => el.propertyName?.text === 'ReactComponent' || el.name.text === 'ReactComponent')?.name.text : undefined)
        if (!first || !isDrawing(target)) both(loaded(target, spec))
        else {
          if (!spec.includes('?')) drawings.add(first)
          lines.push(`import ${first} from '${loaded(target, spec)}'`)
        }
        return lines
      }
      if (target) {
        if (/\.module\.(css|s[ac]ss)$/.test(target)) {
          const path = posix.join('src', slash(relative(base, target)).replace(/^src\//, ''))
          copies.set(path, target)
          both(link(out, path))
          return lines
        }
        if (/\.json$/.test(target)) {
          const path = posix.join('src', slash(relative(base, target)).replace(/^src\//, ''))
          copies.set(path, target)
          both(link(out, path))
          return [lines[0] + " with { type: 'json' }"]
        }
        if (/\.mdx?$/.test(target)) {
          both(link(out, placeOfText(target, where)))
          if (target.endsWith('.md') && !texts.some((item) => item.path === target)) copies.set(placeOfText(target, where), target)
          return lines
        }
        if (pictures.test(target)) {
          const own = slash(relative(base, target))
          const path = own.startsWith('public/') ? own : posix.join('src', own.replace(/^src\//, ''))
          copies.set(path, target)
          both(link(out, path))
          return lines
        }
        const path = 'public/' + basename(target)
        copies.set(path, target)
        report(node, 'imagem', 'Arquivo importado. Ele foi copiado para ' + path + ', e o nome importado é o endereço dele.')
        return [`const ${clause.name?.text ?? 'imagem'} = '/${basename(target)}'`]
      }
      // Packages
      if (spec === screens || spec === '@tessurix/runtime/docs') {
        both(views && spec === screens ? '@tessurix/runtime/docs-ui' : spec)
        return lines
      }
      const older = pagesImports(spec, clause, named)
      if (older && spec !== 'next') return older.lines
      if (spec === 'next/script' && clause.name) {
        for (const src of scriptSources(file, clause.name.text)) scripts.add(src)
        const as = clause.name.text === 'Script' ? 'Script' : 'Script as ' + clause.name.text
        if (!views) return [`import { ${as} } from '@tessurix/react/script'`]
        runtime.add(as)
        return []
      }
      if (spec === 'next') {
        const same = new Set(['Metadata', 'ResolvingMetadata', 'MetadataRoute', 'Viewport', 'ResolvingViewport'])
        const routed = named.find((el) => (el.propertyName ?? el.name).text === 'MetadataRoute')?.name.text
        if (routed) walk(file.source, (inner) => {
          if (!ts.isQualifiedName(inner) || inner.left.getText() !== routed) return
          const type = { Sitemap: 'Sitemap', Robots: 'Robots', Manifest: 'WebManifest' }[inner.right.text]
          runtime.add('type ' + type)
          edit.replace(inner, type)
        })
        for (const { name } of older.rest) if (same.has(name.text) && !/^(MetadataRoute|(Resolving)?Viewport)$/.test(name.text)) runtime.add('type ' + name.text)
        // The type has another name, because Viewport is the one of metadata.viewport.
        if (/\bgenerateViewport\b/.test(file.text)) for (const { name } of older.rest) {
          const own = { Viewport: 'PageViewport', ResolvingViewport: 'ResolvingMetadata' }[name.text]
          if (!own) continue
          runtime.add('type ' + own)
          walk(file.source, (inner) => { if (ts.isTypeReferenceNode(inner) && inner.typeName.getText() === name.text) edit.replace(inner.typeName, own) })
        }
        lines.push(...older.lines)
        if (older.rest.some((el) => !same.has((el.propertyName ?? el.name).text) && !(el.name.text === 'Instrumentation' && !/<\s*Instrumentation\b/.test(file.text)))) report(node, 'tipo', 'Tipos de "next" sem equivalente direto.')
        return lines
      }
      if (['next/link', 'next/image', 'next/legacy/image', 'next/form'].includes(spec)) {
        const name = { 'next/link': 'Link', 'next/image': 'Image', 'next/legacy/image': 'Image', 'next/form': 'Form' }[spec]
        const parts = values.filter((el) => el.name.text === 'getImageProps').map(text)
        if (parts.length && views) parts.forEach((part) => runtime.add(part))
        else if (parts.length) lines.push(`import { ${parts.join(', ')} } from '@tessurix/react/image'`)
        // The types of the props and of an imported image.
        for (const el of named) {
          const type = { StaticImageData: 'StaticImage', StaticImport: 'StaticImage', ImageProps: 'ImageProps', LinkProps: 'LinkProps', FormProps: 'FormProps', ImageLoader: 'ImageLoader' }[(el.propertyName ?? el.name).text]
          if (!type) continue
          const as = type === el.name.text ? type : type + ' as ' + el.name.text
          if (views || /^(StaticImage|ImageLoader)$/.test(type)) server ? runtime.add('type ' + as) : lines.push(`import type { ${as} } from '@tessurix/runtime'`)
          else lines.push(`import type { ${as} } from '@tessurix/react/${name.toLowerCase()}'`)
        }
        const status = values.filter((el) => (el.propertyName ?? el.name).text === 'useLinkStatus').map(text)
        if (status.length) lines.push(`import { ${status.join(', ')} } from '@tessurix/react/link'`)
        if (!clause.name) return lines
        const as = clause.name?.text ?? name
        if (name === 'Image') images.set(as, spec === 'next/legacy/image')
        else local[name.toLowerCase()] = as
        const id = as === name ? name : name + ' as ' + as
        if (views) runtime.add(id)
        else lines.push(`import { ${id} } from '@tessurix/react/${name.toLowerCase()}'`)
        return lines
      }
      if (spec === 'next/dynamic' && clause.name && !named.length) {
        const as = clause.name.text
        const id = as === 'dynamic' ? as : 'dynamic as ' + as
        if (views) {
          runtime.add(id)
          return []
        }
        return [`import { ${id} } from '@tessurix/react/dynamic'`]
      }
      if (spec === 'next/navigation') {
        const hooks = values.map(text).filter((name) => /^use(Pathname|SearchParams|Params|Router|SelectedLayoutSegments?|ServerInsertedHTML)\b/.test(name))
        const flow = values.map(text).filter((name) => /^(notFound|redirect|permanentRedirect|forbidden|unauthorized|unstable_rethrow)\b/.test(name))
        for (const el of values) if (![...hooks, ...flow].includes(text(el))) report(node, 'navegação', el.name.text + ' não existe no Tessurix.')
        if (hooks.length) lines.push(`import { ${hooks.join(', ')} } from '@tessurix/react/navigation'`)
        if (flow.length && server) flow.forEach((name) => runtime.add(name))
        else if (flow.length) report(node, 'navegação', flow.join(', ') + ' só existe no servidor. No navegador use useRouter().')
        return lines
      }
      if (spec === '@next/third-parties/google') {
        for (const el of values) google.add((el.propertyName ?? el.name).text)
        if (views) {
          values.forEach((el) => runtime.add(text(el)))
          return []
        }
        const tags = values.filter((el) => /^Google(Analytics|TagManager)$/.test((el.propertyName ?? el.name).text))
        if (tags.length) report(node, 'script', tags.map((el) => el.name.text).join(', ') + ' só funciona em páginas e layouts do servidor. Mova para o layout.')
        const rest = values.filter((el) => !tags.includes(el))
        return rest.length ? [`import { ${rest.map(text).join(', ')} } from '@tessurix/react/google'`] : []
      }
      if (spec === 'next/offline') return [`import { ${values.map(text).join(', ')} } from '@tessurix/react/navigation'`]
      if (spec === 'next/error' && !clause.name && values.every((el) => (el.propertyName ?? el.name).text === 'catchError'))
        return [`import { ${named.map((el) => (values.includes(el) ? '' : 'type ') + text(el)).join(', ')} } from '@tessurix/react/error'`]
      if (spec === 'next/cache' && server) return cacheImports(values, runtime, report, node)
      if (spec === 'next/root-params' && server && values.length) {
        runtime.add('useParams')
        return values.map((el) => `const ${el.name.text} = async () => useParams().get()['${(el.propertyName ?? el.name).text}'] as string`)
      }
      if (spec === 'next/cache') {
        report(node, 'cache', 'As funções de "next/cache" só existem em arquivos .server, em @tessurix/runtime.')
        return [`import ${node.importClause.getText()} from '${spec}'`]
      }
      if (/^next\/font\//.test(spec)) return []
      if (item.fonts) {
        fontPackages.add(spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/'))
        for (const [name, font] of item.fonts) extra.push(`const ${name} = ${fontText({ ...file, path: font.path }, font.node, node)}`)
        return []
      }
      if (spec === 'mdx/types') return [`type ${specText('', named.map((el) => el.name.text)).replace(/[{} ]/g, '')} = Record<string, unknown>`]
      if (spec === 'next/server') {
        const other = named.filter((el) => !['NextRequest', 'NextResponse', 'NextFetchEvent', 'after', 'connection', 'userAgent', 'ImageResponse'].includes((el.propertyName ?? el.name).text))
        for (const el of values) if (['after', 'connection', 'userAgent', 'ImageResponse'].includes(el.name.text)) runtime.add(text(el))
        if (other.length) report(node, 'servidor', other.map((el) => el.name.text).join(', ') + ' de "next/server" sem equivalente direto.')
        return []
      }
      if (spec === 'next/og' && server) {
        for (const el of values) if (el.name.text === 'ImageResponse') runtime.add(text(el))
        const other = named.filter((el) => el.name.text !== 'ImageResponse')
        if (other.length) report(node, 'imagem', other.map((el) => el.name.text).join(', ') + ' de "next/og" sem equivalente direto.')
        return []
      }
      if (spec === 'next/headers' && server && values.length && values.every((el) => ['draftMode', 'headers', 'cookies'].includes(el.name.text))) {
        values.forEach((el) => runtime.add(text(el)))
        return []
      }
      const login = authImports({ item, server, report })
      if (login) return login
      const apollo = apolloImports({ item, server })
      if (apollo) return apollo
      if (spec === 'styled-jsx/css' && clause.name) return [`import { css${clause.name.text === 'css' ? '' : ' as ' + clause.name.text} } from '@tessurix/runtime'`]
      // The build puts the CSS of <style jsx> in the style sheet, so nothing collects it while the page is drawn.
      if (spec === 'styled-jsx') {
        const parts = { StyleRegistry: '({ children }: { children?: any; registry?: unknown }) => children', createStyleRegistry: '() => ({ styles: () => null, flush() {} })' }
        for (const el of values) if (parts[(el.propertyName ?? el.name).text]) extra.push(`const ${el.name.text} = ${parts[(el.propertyName ?? el.name).text]}`)
        if (values.every((el) => parts[(el.propertyName ?? el.name).text])) return []
      }
      if (/^next\//.test(spec) || spec.startsWith('@auth/')) {
        const why = spec.startsWith('@auth/')
          ? spec + ' faz parte do Auth.js. Use @tessurix/runtime/auth.'
          : spec === 'next/headers'
            ? 'cookies() e headers() só existem em arquivos .server, em @tessurix/runtime.'
            : '"' + spec + '" não existe no Tessurix.'
        report(node, /auth/.test(spec) ? 'autenticação' : 'next', why)
        return [`import ${node.importClause.getText()} from '${spec}'`]
      }
      if (spec === 'react' && server) {
        // cache() of React has another name here, because cache() stores the result for everybody.
        const memo = values.filter((el) => (el.propertyName ?? el.name).text === 'cache')
        const react = clause.name?.text ?? whole
        let others = 0
        walk(file.source, (inner) => {
          if (!ts.isIdentifier(inner) || ts.isImportSpecifier(inner.parent) || ts.isImportClause(inner.parent) || ts.isNamespaceImport(inner.parent)) return
          const up = inner.parent
          if (react && inner.text === react) {
            if (ts.isPropertyAccessExpression(up) && up.name.text === 'cache') {
              runtime.add('remember')
              edit.replace(up, 'remember')
            } else others++
          } else if (memo.some((el) => el.name.text === inner.text) && !(ts.isPropertyAccessExpression(up) && up.name === inner)) {
            runtime.add('remember')
            edit.replace(inner, 'remember')
          }
        })
        if (!views && !(whole && others) && (memo.length || (react && !others))) {
          const rest = named.filter((el) => !memo.includes(el))
          if (rest.length || others) {
            const list = rest.map((el) => (values.includes(el) ? '' : 'type ') + text(el))
            lines.push(`import ${specText(others && !whole ? react : undefined, list)} from 'react'`)
          }
          return lines
        }
      }
      if (spec === 'react' && views) {
        for (const el of values) {
          if ((el.propertyName ?? el.name).text === 'cache') continue
          if (el.name.text === 'Suspense') local.suspense = 'Suspense'
          else if (el.name.text === 'Fragment') runtime.add('Fragment')
          else if (/^experimental_taint(ObjectReference|UniqueValue)$/.test((el.propertyName ?? el.name).text)) runtime.add((el.propertyName ?? el.name).text.replace('experimental_', '') + ' as ' + el.name.text)
          else if ((el.propertyName ?? el.name).text === 'use') continue
          else if (!(el.name.text in reactTypes) && !attrTypes.test(el.name.text))
            report(node, 'react', el.name.text + ' do React em um componente do servidor.')
        }
        return []
      }
      // Drawn without React, so the components of the text are the ones of the page.
      // Code that a compiler wrote, such as the texts of velite. The components are the ones of the page.
      if (spec === 'react/jsx-runtime' && server && !file.react && !file.client) {
        both('@tessurix/runtime/jsx-runtime')
        return lines
      }
      if (spec === 'next-mdx-remote/rsc' && (server || clause.isTypeOnly)) {
        both('@tessurix/runtime/mdx')
        remoteText = true
        if (/\bparseFrontmatter\b/.test(file.text)) frontmatter = true
        return lines
      }
      if (spec === 'next-mdx-remote' && !clause.isTypeOnly && !views && !evaluates) {
        evaluates = true
        report(node, 'conferir', 'next-mdx-remote executa o texto no navegador, e a CSP passou a aceitar unsafe-eval. MDXRemote de @tessurix/runtime/mdx, em uma página do servidor, não precisa disso.')
      }
      const i18next = clause.isTypeOnly ? undefined : i18nextNames(spec, values, { server, views, source: file.source })
      if (i18next?.hooks.length || i18next?.filled.length) {
        for (const el of i18next.hooks) values.splice(values.indexOf(el), 1)
        for (const el of i18next.filled) values.splice(values.indexOf(el), 1)
        if (i18next.hooks.length) i18nextParts.set('useT', true)
        if (i18next.filled.length) i18nextParts.set('I18nProvider', link(i18nextFile, island(spec, 'I18nProvider')))
        lines.push(`import { ${[...(i18next.hooks.length ? ['readT'] : []), ...i18next.filled.map(text)].join(', ')} } from '${link(out, i18nextFile)}'`)
        if (!values.length && !types.length && !clause.name && !whole) return lines
      }
      if (!views || clause.isTypeOnly || spec.startsWith('node:')) {
        both(spec)
        return lines
      }
      const parts = partsOf(file.source)
      // The own icons are not components of React.
      if (isIcons(spec)) {
        if (whole && hasIcons(spec, file.source, whole)) {
          both(spec)
          return lines
        }
        const icons = values.filter((el) => isIcon(spec, (el.propertyName ?? el.name).text))
        for (const el of icons) values.splice(values.indexOf(el), 1)
        const first = clause.name && isIcon(spec, 'default') ? clause.name.text : undefined
        if (first || icons.length) lines.push(`import ${specText(first, icons.map(text))} from '${spec}'`)
        if (first || (!values.length && !clause.name && !whole)) {
          if (types.length) lines.push(`import type { ${types.join(', ')} } from '${spec}'`)
          return lines
        }
      }
      const shown = (name) => /^[A-Z]/.test(name) && parts.has(name)
      const clerk = clerkNames(spec, values, views)
      for (const el of clerk?.guards ?? []) clerkGuards.add((el.propertyName ?? el.name).text)
      if (clerk?.guards.length) lines.push(`import { ${clerk.guards.map(text).join(', ')} } from '${link(out, clerkFile)}'`)
      const browsers = values.filter((el) => shown(el.name.text) && !clerk?.guards.includes(el) && (clerk?.provider.includes(el) || i18next?.islands.includes(el) || isClient(spec, (el.propertyName ?? el.name).text)))
      for (const el of browsers) lines.push(`import ${el.name.text} from '${link(out, island(spec, (el.propertyName ?? el.name).text))}'`)
      const first = clause.name?.text
      const alone = first && shown(first) && isClient(spec, 'default')
      if (alone) lines.push(`import ${first} from '${link(out, island(spec, 'default', first))}'`)
      // <Tabs.Root> of import * as Tabs.
      if (whole)
        for (const name of parts.get(whole) ?? []) {
          if (isClient(spec, name)) lines.push(`import ${tagOf(whole, name)} from '${link(out, island(spec, name, tagOf(whole, name)))}'`)
          else {
            extra.push(`const ${tagOf(whole, name)} = reactComponent(${whole}.${name})`)
            if (!heads.includes(reactHead)) heads.push(reactHead)
          }
        }
      const rest = values.filter((el) => !browsers.includes(el) && !clerk?.guards.includes(el))
      if (whole) {
        const members = [...(parts.get(whole) ?? [])]
        if (!members.length || members.some((name) => !isClient(spec, name)) || usesWhole(file.source, whole)) lines.push(`import * as ${whole} from '${spec}'`)
        for (const name of members) joined.set(whole + '.' + name, tagOf(whole, name))
      } else if ((first && !alone) || rest.length) lines.push(`import ${specText(alone ? undefined : first, rest.map(text))} from '${spec}'`)
      if (types.length) lines.push(`import type { ${types.join(', ')} } from '${spec}'`)
      for (const name of [alone ? undefined : first, ...rest.map((el) => el.name.text)]) if (name && /^[A-Z]/.test(name)) packages.add(name)
      return lines
    }

    const insideDocument = (node) => {
      for (let n = node; n; n = n.parent) if (ts.isJsxElement(n) && n.openingElement.tagName.getText() === 'html') return true
      return false
    }

    const isFont = (node) =>
      ts.isCallExpression(node) && ts.isIdentifier(node.expression) &&
      file.imports.some((i) => /^next\/font\//.test(i.spec) && i.node.importClause &&
        (i.node.importClause.name?.text === node.expression.text ||
          (i.node.importClause.namedBindings && ts.isNamedImports(i.node.importClause.namedBindings) &&
            i.node.importClause.namedBindings.elements.some((el) => el.name.text === node.expression.text))))

    // ---- imports and directives
    for (const s of file.source.statements)
      if (ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression) && /^use (client|server)$/.test(s.expression.text)) edit.remove(s)
    const importOf = file.imports.map((item) => {
      if (ts.isExportDeclaration(item.node)) {
        if (item.file) edit.replace(item.node.moduleSpecifier, `'${link(out, placeFor(item.file))}'`)
        else if (item.target && (pictures.test(item.target) || loaderOf(loading, base, item.target))) edit.replace(item.node.moduleSpecifier, `'${loaded(item.target, item.spec)}'`)
        if (server && item.file?.client) report(item.node, 'componente', 'Reexportação de um componente do cliente. Importe-o direto na página.')
        return undefined
      }
      return [item, importLines(item)]
    }).filter(Boolean)

    // Components of packages are drawn by React on the server, without JavaScript in the browser.
    if (packages.size) {
      const used = new Set()
      walk(file.source, (node) => {
        if (!ts.isIdentifier(node) || !packages.has(node.text)) return
        const up = node.parent
        if (ts.isJsxOpeningElement(up) || ts.isJsxSelfClosingElement(up)) used.add(node.text)
        else if ((ts.isPropertyAssignment(up) && up.initializer === node) || ts.isArrayLiteralExpression(up) || (ts.isJsxExpression(up) && up.expression === node)) used.add(node.text)
      })
      for (const name of used) wrapped.set(name, name + 'View')
    }
    for (const [item, lines] of importOf) {
      let text = lines.join('\n')
      for (const [name, view] of wrapped)
        if (!item.file && !item.target)
          text = text.replace(new RegExp('([{,] ?|^import )' + name + '(?=[ ,])(?! as)', 'm'), (_, before) => before + (before.startsWith('import') ? view : name + ' as ' + view))
      if (text) edit.replace(item.node, text)
      else edit.remove(item.node)
    }
    for (const [name, view] of wrapped) extra.push(`const ${name} = reactComponent(${view})`)
    if (wrapped.size && !heads.includes(reactHead)) heads.push(reactHead)

    for (const { node, file: other } of file.later) {
      // import('./x').then((m) => m.Name): each client component has its own file, with a default export.
      const call = node.parent?.parent
      const pick = ts.isPropertyAccessExpression(node.parent) && node.parent.name.text === 'then' && ts.isCallExpression(call) ? call : undefined
      const name = pick && /=>\s*\(?\s*(?:\{\s*default:\s*)?\w+\.(\w+)/.exec(pick.arguments[0]?.getText() ?? '')?.[1]
      if (server && other.client) edit.replace(name ? pick : node, `import('${link(out, island(other, name ?? 'default'))}')`)
      else edit.replace(node.arguments[0], `'${link(out, placeFor(other))}'`)
    }

    for (const { node, target, file: other } of file.beside) {
      const path = other ? placeFor(other) : posix.join('src', slash(relative(base, target)).replace(/^src\//, ''))
      if (!other) copies.set(path, target)
      edit.replace(node, `'${other ? link(out, path).replace(/\.js$/, extname(path)) : link(out, path)}'`)
    }

    // ---- import.meta.glob
    const inSrc = !slash(relative(base, app)).startsWith('src/')
    for (const { node, error, patterns, settings, matched } of file.globs) {
      if (error) {
        report(node, 'conferir', 'import.meta.glob ' + error)
        continue
      }
      let same = true
      const places = matched.map(({ key, target, file: other }) => {
        const name = slash(relative(base, target))
        if (name.includes('node_modules/')) return [key, '/' + name]
        const kept = (inSrc && !name.startsWith('src/') ? 'src/' : '') + name
        const text = settings.query === undefined && texts.some((item) => item.path === target)
        const path = other ? (server && other.client ? island(other, settings.import && settings.import !== '*' ? settings.import : 'default') : placeFor(other)) : text ? placeOfText(target, where) : kept
        if (!other && !text && !output.has(path)) copies.set(path, target)
        if (path !== kept) same = false
        return [key, path]
      })
      const { base: given, ...rest } = settings
      if (same) {
        const folder = posix.join('/', posix.dirname(file.name), given?.startsWith('/') ? posix.relative(posix.dirname(file.name), given.slice(1)) : (given ?? ''))
        const wanted = given !== undefined || posix.join(inSrc ? 'src' : '', posix.dirname(file.name)) !== posix.dirname(out)
        const absolute = [...patterns, folder].some((item) => /^!?\//.test(item))
        if (inSrc && absolute && (wanted || patterns.some((item) => /^!?\//.test(item)))) globRoot = 'src'
        if (wanted && patterns.some((item) => !/^!?\//.test(item))) {
          const options = { ...rest, base: folder }
          const [list] = node.arguments
          edit.replace(node, node.getText().slice(0, list.getStart() - node.getStart()) + list.getText() + ', ' + JSON.stringify(options).replace(/"(\w+)":/g, ' $1: ').replaceAll('"', "'").replace(/}$/, ' }') + ')')
        }
        continue
      }
      // A file has another name here, so the list is written.
      const query = typeof settings.query === 'object' ? '?' + new URLSearchParams(settings.query) : settings.query ? '?' + settings.query.replace(/^\?/, '') : ''
      const lines = places.map(([key, path], index) => {
        const alone = server && matched[index].file?.client
        const pick = !settings.import || settings.import === '*' ? '' : alone ? 'default' : settings.import
        const from = quote(link(out, path) + query)
        if (!settings.eager) return `${quote(key)}: () => import(${from})${pick ? `.then((all) => all.${pick})` : ''}`
        const local = 'glob' + file.globs.findIndex((item) => item.node === node) + '_' + index
        heads.push(`import ${pick ? `{ ${pick} as ${local} }` : '* as ' + local} from ${from}`)
        return `${quote(key)}: ${local}`
      })
      const [type] = node.typeArguments ?? []
      const kind = type ? ` as Record<string, ${settings.eager ? type.getText() : `() => Promise<${type.getText()}>`}>` : ''
      edit.replace(node, `({ ${lines.join(', ')} }${kind.replace(' as ', ' as unknown as ')})`)
      report(node, 'conferir', 'import.meta.glob virou uma lista, porque os arquivos mudaram de nome. Escreva nela os arquivos novos.')
    }

    // ---- values common to both sides
    walk(file.source, (node) => {
      // import('./texts/pt.json') and import(`./texts/${locale}.json`)
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0]) {
        const [from] = node.arguments
        const placed = (path) => posix.join('src', slash(relative(base, path)).replace(/^src\//, '')).replace(/\.po$/, '.json')
        const bring = (path) => {
          if (path.endsWith('.po')) output.set(placed(path), JSON.stringify(fromPo(readFileSync(path, 'utf8'), basename(path, '.po') === extracted?.sourceLocale), null, 2) + '\n')
          else copies.set(placed(path), path)
        }
        const textual = (name) => name.endsWith('.json') || (name.endsWith('.po') && extracted?.format === 'po')
        if (ts.isStringLiteralLike(from) && textual(from.text)) {
          const path = project.find(file.path, from.text)
          if (path) {
            bring(path)
            edit.replace(node, `import('${link(out, placed(path))}', { with: { type: 'json' } })`)
          }
        } else if (ts.isTemplateExpression(from) && textual(from.templateSpans.at(-1).literal.text)) {
          const start = from.head.text.slice(0, from.head.text.lastIndexOf('/') + 1)
          const folder = start && project.locate(file.path, start)
          if (folder && existsSync(folder)) {
            for (const entry of readdirSync(folder, { recursive: true })) if (textual(entry)) bring(join(folder, entry))
            const end = from.templateSpans.at(-1).literal
            if (end.text.endsWith('.po')) edit.replace(end, '}' + end.text.replace(/\.po$/, '.json') + '`')
            edit.replace(from.head, '`' + link(out, placed(folder)) + '/' + from.head.text.slice(start.length) + '${')
          }
        }
      }
      // import(`@/texts/${name}.mdx`)
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isTemplateExpression(node.arguments[0])) {
        const { head, templateSpans } = node.arguments[0]
        const end = templateSpans.at(-1).literal
        const folder = /\.mdx$/.test(end.text) && project.locate(file.path, head.text)
        if (folder) edit.replace(head, '`' + link(out, placeOfText(folder)) + (head.text.endsWith('/') ? '/' : '') + '${')
        if (folder && !server) edit.replace(end, '}' + end.text.replace(/\.mdx$/, '.react.mdx') + '`')
      } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0]) && /\.mdx?$/.test(node.arguments[0].text)) {
        const path = project.find(file.path, node.arguments[0].text)
        if (path) edit.replace(node.arguments[0], quote(link(out, placeOfText(path, where))))
      }
      // A module of both sides, such as the env.ts that lists every variable. The browser never had the private ones.
      if (ts.isPropertyAccessExpression(node) && !server && !file.client && /^process\.env\.(?!NEXT_PUBLIC_|NODE_ENV$|NEXT_RUNTIME$)\w+$/.test(node.getText()) && !(ts.isBinaryExpression(node.parent) && node.parent.operatorToken.kind === K.EqualsToken && node.parent.left === node) && !ts.isDeleteExpression(node.parent))
        edit.replace(node, `(typeof window === 'undefined' ? ${node.getText()} : undefined)`)
      if (ts.isPropertyAccessExpression(node) && /^process\.env\.NEXT_PUBLIC_\w+$/.test(node.getText())) edit.replace(node.name, node.name.text.replace('NEXT_', ''))
      if (ts.isVariableDeclaration(node) && node.initializer && isFont(node.initializer)) edit.replace(node.initializer, fontText(file, node))
      if (ts.isCallExpression(node) && /(^|\.)(join|resolve)$/.test(node.expression.getText()) && node.arguments[0]?.getText() === 'process.cwd()') {
        const first = node.arguments[1]
        if (first && ts.isStringLiteral(first)) {
          const name = first.text.replace(/^\.?\//, '').split('/')[0]
          if (/^[\w-][\w.-]*$/.test(name) && existsSync(join(base, name)) && !/^(public|src|app|node_modules)$/.test(name)) data.add(name)
        }
      }
    })
    /** place: where the file being written has it, for a font of a package. */
    function fontText(from, node, place = node) {
      const family = node.initializer.expression.getText().replaceAll('_', ' ')
      const options = objectOf(node.initializer.arguments[0])
      const variable = isProp(options, 'variable')?.initializer?.getText()
      const name = 'font-' + kebab(family === 'localFont' ? node.name.getText() : family)
      const weights = isProp(options, 'weight')?.initializer
      const spare = unwrap(isProp(options, 'fallback')?.initializer)
      const fallback = spare && ts.isArrayLiteralExpression(spare) && spare.elements.length && spare.elements.every(ts.isStringLiteralLike) ? spare.elements.map((el) => (/^[a-z-]+$/i.test(el.text) ? el.text : quote(el.text))).join(', ') : undefined
      fonts.set(name, { family: family === 'localFont' ? node.name.getText() : family, variable: variable?.slice(1, -1), fallback })
      const text = `{ className: '${name}'${variable ? `, variable: '${name}-variable'` : ''}, style: { fontFamily: ${quote(family === 'localFont' ? node.name.getText() : family)} } }`
      if (!webfont(from, node, family, options)) report(place, 'fonte', `Coloque o arquivo .woff2 de ${family}${weights ? ' (' + weights.getText().replace(/\s+/g, ' ') + ')' : ''} em public/fonts e declare localFont() em site.fonts, no arquivo _routes.server.ts. A classe ${name} já está em src/style.css.`)
      return text
    }

    // ---- React side
    if (!server) {
      walk(file.source, (node) => {
        if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === 'script')
          report(node, 'script', 'Script embutido é bloqueado pela CSP em páginas estáticas. Mova o conteúdo para public/ e use Script com src.')
      })
    } else if (!file.react) {
      serverCode()
    }
    function serverCode() {
      let fragment = false
      walk(file.source, (node) => {
        if (ts.isJsxFragment(node)) fragment = true
        if (ts.isTypeReferenceNode(node)) typeName(node)
        // interface Props extends React.HTMLAttributes<HTMLDivElement>
        if (ts.isExpressionWithTypeArguments(node) && ts.isInterfaceDeclaration(node.parent.parent)) extended(node)
        if (ts.isJsxElement(node)) element(node, node.openingElement, node)
        if (ts.isJsxSelfClosingElement(node)) element(node, node)
      })
      if (fragment) runtime.add('Fragment')
      function extended(node) {
        const name = node.expression.getText()
        if (!views || !attrTypes.test(name.replace(/^React\./, '')) || !(name.startsWith('React.') || file.imports.some((i) => i.spec === 'react'))) return
        runtime.add('type Attrs')
        edit.replace(node, 'Attrs')
        const { members } = node.parent.parent
        if (/\bclassName\b/.test(file.text) && !members.some((item) => item.name?.getText() === 'className')) edit.add(members.pos, members.pos, `\n  className?: string${members.length ? '' : '\n'}`)
      }
      function typeName(node) {
        if (!views) return
        const name = node.typeName.getText()
        const short = name.replace(/^React\./, '')
        if (name === 'JSX.Element' || name === 'React.JSX.Element') return edit.replace(node, 'HTMLElement')
        if (reactTypes[short]) {
          if (/^(Child|CSSProperties)$/.test(reactTypes[short])) runtime.add('type ' + reactTypes[short])
          return edit.replace(node, reactTypes[short])
        }
        if (short === 'PropsWithChildren') {
          runtime.add('type Child')
          return edit.replace(node, (node.typeArguments ? edit.result(node.typeArguments[0].getStart(), node.typeArguments[0].end) + ' & ' : '') + '{ children?: Child }')
        }
        if (short === 'FC' || short === 'FunctionComponent') return edit.replace(node, `(props: ${node.typeArguments?.[0]?.getText() ?? 'object'}) => HTMLElement`)
        if (short === 'ComponentType' && (name.startsWith('React.') || file.imports.some((i) => i.spec === 'react'))) {
          // A list by name, such as the components of a text, has components with different props.
          const listed = ts.isTypeReferenceNode(node.parent) && node.parent.typeName.getText() === 'Record'
          return edit.replace(node, listed ? '(props: never) => unknown' : `((props: ${node.typeArguments?.[0]?.getText() ?? 'object'}) => HTMLElement)`)
        }
        if (attrTypes.test(short) && (name.startsWith('React.') || file.imports.some((i) => i.spec === 'react'))) {
          runtime.add('type Attrs')
          // The component still receives className, and gives it to the class of its element.
          const more = /\bclassName\b/.test(file.text) && !(ts.isIntersectionTypeNode(node.parent) && /\bclassName\?\s*:/.test(node.parent.getText()))
          return edit.replace(node, more ? (ts.isArrayTypeNode(node.parent) ? '(Attrs & { className?: string })' : 'Attrs & { className?: string }') : 'Attrs')
        }
      }
      function element(node, opening, whole) {
        const tag = opening.tagName.getText()
        if (tag === local.suspense || tag === 'React.Suspense') return suspense(node, opening, whole)
        const joint = joined.get(tag)
        if (joint) for (const end of [opening, whole?.closingElement]) if (end) edit.replace(end.tagName, joint)
        const intrinsic = /^[a-z][^.]*$/.test(tag)
        const raw = opening.attributes.properties.find((p) => p.name?.getText() === 'dangerouslySetInnerHTML')
        if (tag === 'script' || (raw && file.imports.some((item) => item.spec === 'next/script' && item.node.importClause?.name?.text === tag))) return scriptOf(node, opening, whole, raw)
        if (intrinsic && /^(style|link|meta|base|object|embed|template|iframe)$/.test(tag) && tag !== 'iframe' && !(tag === 'style' && opening.attributes.properties.some((p) => p.name?.getText() === 'jsx')) && !insideDocument(node))
          report(node, 'html', `<${tag}> não é aceito no TSX. Scripts usam Script, metadados usam metadata e estilos ficam em src/style.css.`)
        if (intrinsic && raw) {
          const name = 'Raw' + tag[0].toUpperCase() + tag.slice(1)
          if (!extra.some((line) => line.startsWith('const ' + name + ' '))) {
            extra.push(`/** HTML pronto. Limpe conteúdo de visitantes antes de usar. */\nconst ${name} = reactComponent('${tag}')`)
            if (!heads.length) heads.push(`import { reactComponent } from '@tessurix/react'`)
          }
          edit.replace(opening.tagName, name)
          if (whole) edit.replace(whole.closingElement.tagName, name)
          return
        }
        const known = tag === local.link || images.has(tag) || tag === local.form
        const look = images.has(tag) ? oldImage({ opening, legacy: images.get(tag), edit, report }) : []
        if (look.length && !opening.attributes.properties.some((prop) => prop.name?.getText() === 'style')) edit.add(opening.tagName.end, opening.tagName.end, ' ' + styleText(look))
        for (const prop of opening.attributes.properties) {
          if (ts.isJsxSpreadAttribute(prop)) continue
          const name = prop.name.getText()
          if (name === 'key') { edit.remove(prop); continue }
          if (name === 'suppressHydrationWarning') { edit.remove(prop); continue }
          if (known) {
            if (name === 'className') edit.replace(prop.name, 'class')
            if (images.has(tag)) {
              // Options that Next.js itself removed.
              if (/^(layout|objectFit|objectPosition|lazyBoundary|lazyRoot)$/.test(name)) continue
              if (name === 'style') style(prop, look)
              else if (/^on[A-Z]/.test(name)) report(prop, 'evento', name + ' em um componente do servidor não funciona. Mova-o para um componente do cliente.')
              else if (name !== 'className' && !/^(overrideSrc|blurDataURL)$/.test(name) && attribute(name) !== name) edit.replace(prop.name, attribute(name))
            }
            if (tag === local.link && name === 'prefetch') {
              const value = prop.initializer?.getText() ?? 'true'
              if (/auto|shell|null/.test(value)) edit.remove(prop)
              else edit.replace(prop, /false/.test(value) ? 'prefetch="none"' : 'prefetch="full"')
            }
            if (tag === local.link && /^(passHref|legacyBehavior|as|shallow)$/.test(name)) {
              edit.remove(prop)
            }
            if (tag === local.link && name === 'onNavigate') report(prop, 'evento', 'onNavigate em um componente do servidor não funciona. Mova-o para um componente do cliente.')
            continue
          }
          if (!intrinsic && !drawings.has(tag)) continue
          if (name === 'style') style(prop)
          else if (/^on[A-Z]/.test(name)) report(prop, 'evento', name + ' em um componente do servidor não funciona. Mova-o para um componente do cliente.')
          else if (attribute(name) !== name) edit.replace(prop.name, attribute(name))
        }
      }
      /** The code of a script goes as its child, and the policy of the page accepts it by its hash. */
      function scriptOf(node, opening, whole, raw) {
        const name = opening.tagName.getText() === 'script' ? 'Script' : opening.tagName.getText()
        if (name === 'Script') runtime.add('Script')
        for (const prop of opening.attributes.properties) {
          const own = prop.name?.getText()
          if (!own || prop === raw) continue
          if (own === 'src') {
            const text = ts.isStringLiteral(prop.initializer) ? prop.initializer.text : ''
            if (/^https:\/\//.test(text)) scripts.add(new URL(text).origin)
          } else if (own === 'crossOrigin') edit.replace(prop, `crossorigin=${prop.initializer?.getText() ?? '"anonymous"'}`)
          else if (!/^(type|nonce|async|defer|id|integrity|strategy|data-.+)$/.test(own)) edit.remove(prop)
        }
        if (name !== opening.tagName.getText()) {
          edit.replace(opening.tagName, name)
          if (whole) edit.replace(whole.closingElement.tagName, name)
        }
        const html = raw && isProp(objectOf(raw.initializer?.expression), '__html')
        if (!raw) return
        if (!html) return report(node, 'script', 'Escreva o código do script como filho de Script.')
        const code = ts.isShorthandPropertyAssignment(html) ? '__html' : edit.result(html.initializer.getStart(), html.initializer.end)
        const attributes = opening.attributes.properties.filter((prop) => prop !== raw).map((prop) => ' ' + edit.result(prop.getStart(), prop.end)).filter((text) => text.trim()).join('')
        edit.replace(node, `<${name}${attributes}>{${code}}</${name}>`)
      }
      function styleText(list) {
        const dynamic = list.some(([, value]) => !ts.isStringLiteralLike(value))
        const parts = list.map(([name, value]) => name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()) + ':' + (ts.isStringLiteralLike(value) ? value.text : '${' + value.getText() + '}'))
        return dynamic ? 'style={`' + parts.join(';') + '`}' : 'style="' + parts.join(';') + '"'
      }
      function style(prop, before = []) {
        const object = prop.initializer && ts.isJsxExpression(prop.initializer) && objectOf(prop.initializer.expression)
        // Written values become text. The others stay as the object, which has the same rules.
        if (!object?.properties.every((p) => ts.isPropertyAssignment(p) && !ts.isComputedPropertyName(p.name) && (ts.isStringLiteralLike(p.initializer) || ts.isNumericLiteral(p.initializer))) || !before.every(([, value]) => ts.isStringLiteralLike(value))) {
          const value = prop.initializer?.expression
          if (!value || !before.length) return
          edit.add(value.getStart(), value.getStart(), '{ ' + before.map(([name, own]) => name + ': ' + (own.pos < 0 ? quote(own.text) : own.getText())).join(', ') + ', ...(')
          return edit.add(value.end, value.end, ') }')
        }
        const parts = object.properties.map((p) => {
          const name = ts.isStringLiteral(p.name) ? p.name.text : p.name.text
          const css = name.startsWith('--') ? name : name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
          const value = p.initializer
          if (ts.isStringLiteralLike(value)) return css + ':' + value.text
          return css + ':' + value.text + (value.text === '0' || unitless.test(name) ? '' : 'px')
        })
        parts.unshift(...before.map(([name, value]) => name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()) + ':' + value.text))
        edit.replace(prop, 'style="' + parts.join(';').replaceAll('"', "'") + '"')
      }
      function suspense(node, opening, whole) {
        if (!whole) return edit.replace(node, 'null')
        const fallback = opening.attributes.properties.find((p) => p.name?.getText() === 'fallback')
        const children = whole.children.filter((child) => !(ts.isJsxText(child) && child.containsOnlyTriviaWhiteSpaces))
        const nested = ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent)
        if (!fallback) {
          if (children.length !== 1 || (ts.isJsxExpression(children[0]) && !nested)) {
            runtime.add('Fragment')
            edit.replace(opening, '<>')
            return edit.replace(whole.closingElement, '</>')
          }
          edit.add(opening.getStart(), children[0].getStart(), '')
          return edit.add(children[0].end, whole.end, '')
        }
        runtime.add('Defer')
        let waits = false
        for (const child of children) walk(child, (n) => { if (ts.isAwaitExpression(n)) waits = true })
        const single = children.length === 1 && !ts.isJsxExpression(children[0]) && !ts.isJsxText(children[0])
        if (!single) runtime.add('Fragment')
        for (const prop of opening.attributes.properties) if (prop.name?.getText() === 'key') edit.remove(prop)
        edit.replace(opening.tagName, 'Defer')
        edit.add(opening.end, opening.end, `{${waits ? 'async ' : ''}() => ` + (single ? '(' : '(<>'))
        edit.add(whole.closingElement.getStart(), whole.closingElement.getStart(), (single ? ')' : '</>)') + '}')
        edit.replace(whole.closingElement.tagName, 'Defer')
      }
    }
    // ---- pages, layouts and handlers
    walk(file.source, (node) => { if (onlyEdge(node)) edit.remove(node) })
    if (title) title({ edit, runtime, heads, extra, report, where })
    const wanted = new Set()
    if (intl.used) intlRules({ file, edit, heads, runtime, intl, needs: wanted, report })
    if (server) {
      const kind = file === project.middleware ? 'middleware' : routes.find((route) => route.file === file)?.kind
      cacheRules({ file, edit, runtime, report, kind, place: placeOf(file).replace(/^src\//, '') })
      const login = authRules({ file, edit, heads, runtime, report, kind, auth, link: (other) => link(out, outOf(other, 'server')) })
      serverRules({ file, edit, heads, report, kind, rich: richServer(file, kind === 'middleware' || login.needs.size + wanted.size > 0 || login.rich), done: login.done, needs: new Set([...login.needs, ...wanted]) })
      apolloRules({ file, edit, runtime, report })
      if (views) clerkRules({ file, edit, runtime, heads })
      workerRules({ file, edit, worker: project.worker })
      i18nextRules({ file, edit, report })
      veliteRules({ file, edit, velite: project.velite, ts })
      cookieRules({ file, edit, heads, runtime, report })
      useRules({ file, edit, report, entries: kind ? entriesOf(file) : [] })
      formRules({ file, edit, runtime, extra, report, place: placeOf(file).replace(/^src\//, '') })
    }
    else {
      authClient({ file, edit, report })
      oldImages({ file, edit, report, images })
    }
    let drawn = false
    if (views) walk(file.source, (node) => { if (ts.isJsxOpeningLikeElement(node) || ts.isJsxFragment(node)) drawn = true })
    if (drawn) runtime.add('h')
    if (runtime.size) {
      const order = [...runtime].sort((a, b) => Number(a.startsWith('type ')) - Number(b.startsWith('type ')) || (a === 'h' ? -1 : b === 'h' ? 1 : a.localeCompare(b)))
      heads.unshift(`import { ${order.join(', ')} } from '@tessurix/runtime'`)
    }
    const lastImport = file.source.statements.filter(ts.isImportDeclaration).at(-1)
    if (extra.length) {
      if (lastImport) {
        let end = lastImport.end
        while (/[ \t;]/.test(file.text[end] ?? '')) end++
        edit.add(end, end, '\n\n' + extra.join('\n'))
      } else heads.push('', ...extra)
    }
    const text = edit.result().replace(/^\s+/, '')
    const pragmas = (!server || file.react) && file.tsx ? `/** @jsxRuntime automatic */\n/** @jsxImportSource ${elements && (elements !== '@emotion/react' || /\bcss\b/.test(file.text)) ? elements : 'react'} */\n` : ''
    return prune(pragmas + heads.map((line) => line + '\n').join('') + text, out).replace(/\n{3,}/g, '\n\n')
  }
  /** Some imports lose their use, such as the ones of the metadata of the root layout. */
  function prune(text, path) {
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const used = new Set()
    walk(source, (node) => {
      if (!ts.isIdentifier(node) || ts.isImportSpecifier(node.parent) || ts.isImportClause(node.parent) || ts.isNamespaceImport(node.parent)) return
      used.add(node.text)
    })
    if (/<[>A-Za-z]/.test(text)) used.add('h').add('Fragment').add('React')
    for (const node of source.statements.filter((s) => ts.isImportDeclaration(s) && s.importClause).reverse()) {
      const { name, namedBindings } = node.importClause
      const names = namedBindings && ts.isNamedImports(namedBindings) ? namedBindings.elements : []
      if (namedBindings && ts.isNamespaceImport(namedBindings)) continue
      const first = name && used.has(name.text) ? name.text : undefined
      const kept = names.filter((el) => used.has(el.name.text)).map((el) => el.getText())
      if ((!name || first) && kept.length === names.length) continue
      const line = first || kept.length ? `import ${node.importClause.isTypeOnly ? 'type ' : ''}${specText(first, kept)} from ${node.moduleSpecifier.getText()}` : ''
      text = text.slice(0, node.getStart()) + line + text.slice(node.end + (line || text[node.end] !== '\n' ? 0 : 1))
    }
    return text
  }

  // ---------------------------------------------------------------- metadata
  /** Text of the object with the shape of Tessurix, which has the same keys. The origin comes from site.origin. */
  function metadata(file, object, view) {
    const lines = view ? viewportLines(file, view) : []
    for (const prop of object.properties) if (prop.name?.getText() !== 'metadataBase') lines.push(prop.getText())
    return '{\n' + lines.map((line) => '  ' + line + ',\n').join('') + '}'
  }
  /** Lines of `export const viewport` inside metadata. */
  function viewportLines(file, object) {
    const own = []
    const view = []
    for (const prop of object.properties) {
      const name = prop.name?.getText()
      if (/^(themeColor|colorScheme)$/.test(name)) own.push(prop.getText())
      else if (/^(width|height|(initial|minimum|maximum)Scale|userScalable|viewportFit|interactiveWidget)$/.test(name)) view.push(prop.getText())
      else note(file, prop, 'metadados', 'viewport: ' + (name ?? prop.getText()) + ' não foi convertido.')
    }
    return [...own, ...(view.length ? [`viewport: { ${view.join(', ')} }`] : [])]
  }
  const exported = (file, name) => {
    for (const s of file.source.statements)
      if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) if (d.name.getText() === name && objectOf(d.initializer)) return objectOf(d.initializer)
  }
  const metadataOf = (file) => {
    for (const s of file.source.statements)
      if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) if (d.name.getText() === 'metadata' && objectOf(d.initializer)) return { statement: s, object: objectOf(d.initializer), declaration: d }
  }
  const layouts = routes.filter((r) => r.kind === 'layout')
  /** The page and the layouts around it that read the request in their own file. */
  const readers = (route) =>
    [...layouts.filter((item) => item.parts.every((part, i) => part === route.parts[i])), route].filter(({ file }) => {
      const names = new Set()
      for (const { node, spec } of file.imports) {
        const list = spec === 'next/headers' && node.importClause?.namedBindings
        if (list && ts.isNamedImports(list)) for (const el of list.elements) if (/^(headers|cookies)$/.test((el.propertyName ?? el.name).text)) names.add(el.name.text)
      }
      let reads = false
      if (names.size) walk(file.source, (node) => { if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && names.has(node.expression.text)) reads = true })
      return reads
    })

  // ---------------------------------------------------------------- route files
  const site = { imports: [], meta: undefined, origin: undefined, lang: undefined, icons: {} }
  const settings = new Set(['runtime', 'dynamic', 'fetchCache', 'preferredRegion', 'maxDuration', 'experimental_ppr', 'unstable_instant', 'prefetch'])
  function pageRules(route) {
    const { file, kind, parts } = route
    // The metadata of the first layout becomes site.metadata.
    const own = kind === 'page' || kind === 'global-not-found' || (kind === 'layout' && parts.length > 0)
    const picture = /-image$|icon$/.test(kind)
    return ({ edit, report, runtime }) => {
      for (const s of file.source.statements) {
        if (ts.isVariableStatement(s) && s.declarationList.declarations.length === 1) {
          const [d] = s.declarationList.declarations
          const name = d.name.getText()
          const value = d.initializer?.getText()
          if (['maxDuration', 'preferredRegion'].includes(name) && ['page', 'layout', 'route'].includes(kind) && !/global/.test(value)) continue
          if (['prefetch', 'ensureStatic', 'instant'].includes(name) && ['page', 'layout'].includes(kind)) continue
          if (settings.has(name)) {
            if (name === 'runtime' && /edge/.test(d.initializer?.getText() ?? '')) note(file, s, 'conferir', "runtime = 'edge': a rota roda no Node.js, que tem as mesmas funções da Web.")
            edit.remove(s)
            if (route.meta) continue
            if (name === 'dynamic' && /force-static|error/.test(value) && ['page', 'route'].includes(kind)) edit.add(s.getStart(), s.getStart(), 'export const prerender = true\n')
            if (['page', 'layout'].includes(kind) && ((name === 'dynamic' && /force-dynamic/.test(value)) || (name === 'fetchCache' && /no-store/.test(value))) && !/\brevalidate\s*(:[^=]*)?=\s*0\b/.test(file.text)) edit.add(s.getStart(), s.getStart(), 'export const prerender = false\n')
          } else if (name === 'viewport') {
            const object = objectOf(d.initializer)
            // With metadata, the fields go into it. The ones of the first layout go to site.metadata.
            if (own && object && !metadataOf(file)) {
              runtime.add('type Metadata')
              edit.replace(s, 'export const metadata: Metadata = { ' + viewportLines(file, object).join(', ') + ' }')
            } else {
              edit.remove(s)
              if (!object) report(s, 'metadados', 'Mova viewport para metadata nas páginas ou para site.metadata.')
            }
          } else if (route.meta && name === 'revalidate' && /^(0|false)$/.test(value)) edit.remove(s)
          else if (name === 'revalidate' && ['page', 'layout'].includes(kind) && /^(0|false)$/.test(value)) value === '0' ? edit.replace(s, 'export const prerender = false') : edit.remove(s)
          else if (name === 'revalidate' && kind === 'route' && /^(0|false)$/.test(value)) value === '0' || /\bprerender\b|\bdynamic\s*=/.test(file.text) ? edit.remove(s) : edit.replace(s, 'export const prerender = true')
          else if (name === 'revalidate' && kind === 'page' && readers(route).length) {
            // As in Next.js, the page answers each visit, and the number has no effect.
            edit.remove(s)
            note(file, s, 'cache', 'revalidate não tem efeito, como no Next.js: ' + readers(route)[0].file.name + ' lê o visitante, com headers() ou cookies(). A página responde a cada visita.')
          } else if (name === 'revalidate' && !ts.isNumericLiteral(d.initializer)) {
            edit.remove(s)
            report(s, 'cache', 'revalidate aceita só um número de segundos.')
          }
        }
      }
      if (route.meta) {
        // In the build, unless the file reads the visitor or asks for a new answer each time.
        const fresh = /\bdynamic\s*(:[^=]*)?=\s*['"]force-dynamic|\brevalidate\s*(:[^=]*)?=\s*0\b|\brevalidate:\s*0\b|['"]no-store['"]|\b(connection|unstable_noStore)\(|from\s+['"]next\/headers['"]/.test(file.text)
        if (fresh && !/\bdynamic\s*(:[^=]*)?=\s*['"](force-static|error)/.test(file.text)) edit.add(file.text.trimEnd().length, file.text.length, '\n\nexport const prerender = false\n')
        const [props] = mainOf(file)?.parameters ?? []
        // The id is a value, and not a promise.
        if (props?.type) walk(props.type, (node) => { if (ts.isPropertySignature(node) && node.name.getText() === 'id' && node.type && ts.isTypeReferenceNode(node.type) && node.type.typeName.getText() === 'Promise' && node.type.typeArguments?.[0]) edit.replace(node.type, node.type.typeArguments[0].getText()) })
      }
      const meta = metadataOf(file)
      if (meta && own) edit.replace(meta.object, metadata(file, meta.object, exported(file, 'viewport')))
      else if (meta && kind === 'layout') edit.remove(meta.statement)
      /** PageProps<'/blog/[slug]'> */
      function routeType(node, promises) {
        const name = node.typeName.getText() !== 'PageProps' ? 'LayoutProps' : promises ? 'PromisedProps' : 'ServerProps'
        runtime.add('type ' + name)
        const route = node.typeArguments?.[0] && ts.isLiteralTypeNode(node.typeArguments[0]) ? node.typeArguments[0].literal.text : undefined
        const values = [...(route ?? '').matchAll(/(\[?)\[(\.\.\.)?([\w-]+)\]/g)].map(([, open, many, key]) => `${/\W/.test(key) ? `'${key}'` : key}${open ? '?' : ''}: string${many ? '[]' : ''}`)
        return name + (values.length ? '<{ ' + values.join('; ') + ' }>' : '')
      }
      const routeTypes = (type) => (ts.isTypeReferenceNode(type) && type.typeName.getText() === 'PageProps' && !file.imports.some((i) => i.node.importClause?.getText().includes('PageProps')) ? routeType(type, true) : type.getText())
      if (kind === 'route')
        walk(file.source, (node) => {
          if (!ts.isTypeReferenceNode(node) || node.typeName.getText() !== 'RouteContext' || file.imports.some((i) => i.node.importClause?.getText().includes('RouteContext'))) return
          const route = node.typeArguments?.[0]?.getText() ?? ''
          const values = [...route.matchAll(/(\[?)\[(\.\.\.)?([\w-]+)\]/g)].map(([, open, many, key]) => `${/\W/.test(key) ? `'${key}'` : key}${open ? '?' : ''}: string${many ? '[]' : ''}`)
          edit.replace(node, `{ params: { ${values.join('; ')} } }`)
        })
      // Pages and layouts: only they receive values. Their children keep the promises.
      const entries = picture || kind === 'route' ? [] : entriesOf(file)
      const whole = entries.length > 0 && entryRules({ file, edit, runtime, entries, routeTypes, page: kind === 'page' })
      walk(file.source, (node) => {
        if (ts.isFunctionDeclaration(node) && node.name?.text === 'generateMetadata')
          walk(node.body, (inner) => {
            const props = ts.isReturnStatement(inner) ? (objectOf(inner.expression)?.properties ?? []) : []
            props.forEach((prop, i) => {
              if (prop.name?.getText() === 'metadataBase') edit.add(prop.getStart(), props[i + 1]?.getStart() ?? prop.end, '')
            })
          })
        // params and searchParams are values here, not promises.
        if (ts.isJsxAttribute(node) && node.name.getText() === 'tw') report(node, 'imagem', 'tw não existe em imagens. Escreva o CSS em style.')
        if (!entries.length && ts.isPropertySignature(node) && (picture ? /^(params|id)$/ : /^(params|searchParams)$/).test(node.name.getText()) && node.type) {
          const promise = ts.isTypeReferenceNode(node.type) && node.type.typeName.getText() === 'Promise'
          if (node.name.getText() === 'searchParams') edit.replace(node, 'query: URLSearchParams')
          else if (promise) edit.replace(node.type, node.type.typeArguments[0].getText())
        }
        if (!entries.length && ts.isPropertyAccessExpression(node) && node.name.text === 'searchParams' && ts.isIdentifier(node.expression)) {
          const target = ts.isAwaitExpression(node.parent) ? node.parent : node
          runtime.add('searchValues')
          edit.replace(target, `searchValues(${node.expression.text}.query)`)
        }
        if (!entries.length && ts.isBindingElement(node) && node.name.getText() === 'searchParams' && ts.isParameter(node.parent.parent)) {
          edit.replace(node, 'query')
          walk(node.parent.parent.parent, (use) => {
            if (!ts.isIdentifier(use) || use.text !== 'searchParams' || use.parent === node) return
            if (ts.isVariableDeclaration(use.parent) && use.parent.name === use) return
            if (!ts.isAwaitExpression(use.parent)) return
            runtime.add('searchValues')
            edit.replace(use.parent, searchText(file, node.parent.parent))
          })
        }
        if (ts.isTypeReferenceNode(node) && /^(PageProps|LayoutProps)$/.test(node.typeName.getText()) && !file.imports.some((i) => i.node.importClause?.getText().includes(node.typeName.getText()))) {
          edit.replace(node, routeType(node, whole))
        }
        if (kind === 'layout' && ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'html') documentOf(node)
        if (kind === 'global-not-found' && ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'html') ownDocument(node)
      })
      /** The document is the one of the site, so only the classes of this one go with the page. */
      function ownDocument(html) {
        const child = (name) => html.children.find((c) => ts.isJsxElement(c) && c.openingElement.tagName.getText() === name)
        const [head, body] = [child('head'), child('body')]
        if (!body) return report(html, 'layout', 'global-not-found sem <body>. Converta à mão.')
        if (head?.children.some((c) => !ts.isJsxText(c) || c.text.trim())) report(head, 'metadados', 'Leve o que está no <head> de global-not-found para metadata, no mesmo arquivo.')
        const classOf = (el) => el.openingElement.attributes.properties.find((p) => p.name?.getText() === 'className')?.initializer?.getText()
        const [outer, inner] = [classOf(html), classOf(body)]
        edit.add(html.getStart(), body.getStart(), outer ? `<div class=${outer}>` : '')
        edit.replace(body.openingElement, inner ? `<div class=${inner} style="${bodyStyle(inner)}">` : '<div>')
        edit.replace(body.closingElement, '</div>')
        edit.add(body.end, html.end, outer ? '</div>' : '')
      }
      function documentOf(html) {
        const attr = (el, name) => el.openingElement.attributes.properties.find((p) => p.name?.getText() === name)
        const lang = attr(html, 'lang')?.initializer
        if (lang && ts.isStringLiteral(lang)) site.lang ??= lang.text
        else if (lang) site.param ??= parts.map((part) => /^\[(\w+)\]$/.exec(part)?.[1]).find((name) => name && new RegExp('\\b' + name + '\\b').test(lang.getText())) ?? parts.map((part) => /^\[(\w+)\]$/.exec(part)?.[1]).find(Boolean)
        for (const prop of html.openingElement.attributes.properties) {
          // {...mantineHtmlProps}
          if (ts.isJsxSpreadAttribute(prop) && ts.isIdentifier(prop.expression)) {
            const from = file.imports.find((item) => !item.file && item.node.importClause?.namedBindings?.elements?.some((el) => el.name.text === prop.expression.text))
            const el = from?.node.importClause.namedBindings.elements.find((el) => el.name.text === prop.expression.text)
            const list = el && packageObject(folders, from.spec, (el.propertyName ?? el.name).text)?.properties.map((item) => [item.name?.text, item.initializer && ts.isStringLiteralLike(item.initializer) ? item.initializer.text : undefined]).filter(([name]) => name !== 'suppressHydrationWarning')
            if (list?.every(([name, value]) => value !== undefined && /^data-[\w-]+$/.test(name))) {
              if (list.length) Object.assign((site.html ??= {}), Object.fromEntries(list))
              continue
            }
          }
          const name = prop.name?.getText()
          if (/^(lang|suppressHydrationWarning)$/.test(name)) continue
          const text = !prop.name ? undefined : prop.initializer ? textOf(file, ts.isJsxExpression(prop.initializer) ? prop.initializer.expression : prop.initializer) : ''
          if (text === undefined || !/^(className|dir|id|translate|prefix|data-[\w-]+)$/.test(name)) report(prop, 'layout', (name ?? 'Um atributo') + ' de <html> não é um valor escrito. Escreva-o em site.html, no arquivo _routes.server.ts.')
          else if (name === 'dir') site.dir = text
          else if (text || name !== 'className') (site.html ??= {})[name === 'className' ? 'class' : name] = text
        }
        const child = (name) => html.children.find((c) => ts.isJsxElement(c) && c.openingElement.tagName.getText() === name)
        const body = child('body')
        const head = child('head')
        const first = head ? headOf(head) : ''
        if (!body) return report(html, 'layout', 'Layout raiz sem <body>. Converta à mão.')
        const cls = attr(body, 'className')
        edit.add(html.getStart(), body.getStart(), '')
        // The background of <body> covers the whole window, and margins inside it do not leave it.
        edit.replace(body.openingElement, cls ? `<div class=${cls.initializer.getText()} style="${bodyStyle(cls.initializer.getText())}">${first}` : '<div>' + first)
        // Components beside <body>, such as GoogleAnalytics, go to its end.
        const beside = [...html.children.filter((c) => c !== body && c !== head), ...(head?.children ?? []).filter(isGoogle)].filter((c) => ts.isJsxElement(c) || ts.isJsxSelfClosingElement(c))
        edit.replace(body.closingElement, beside.map((c) => c.getText()).join('') + '</div>')
        edit.add(body.end, html.end, '')
      }
      function headOf(head) {
        // The scripts go before all that is visible, so they still run before the first paint.
        const isScript = (node) => (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && (node.tagName.getText() === 'script' || file.imports.some((item) => item.spec === 'next/script' && item.node.importClause?.name?.text === node.tagName.getText()))
        const isDrawn = (node) => ts.isJsxSelfClosingElement(node) && /^[A-Z]/.test(node.tagName.getText())
        const first = head.children.filter((child) => {
          let found = false
          walk(child, (node) => { if (isScript(node)) found = true })
          // <ColorSchemeScript /> of a package draws one.
          return found || (isDrawn(child) && !isGoogle(child))
        })
        walk(head, (node) => {
          if (!ts.isJsxSelfClosingElement(node) && !ts.isJsxElement(node)) return
          if (node === head || isGoogle(node) || first.some((child) => child.pos <= node.pos && node.end <= child.end)) return
          const opening = ts.isJsxElement(node) ? node.openingElement : node
          const get = (name) => {
            const init = opening.attributes.properties.find((p) => p.name?.getText() === name)?.initializer
            return init && ts.isStringLiteral(init) ? init.text : undefined
          }
          const tag = opening.tagName.getText()
          const values = {}
          for (const prop of opening.attributes.properties) {
            const name = prop.name?.getText()
            const value = !prop.initializer ? true : textOf(file, ts.isJsxExpression(prop.initializer) ? prop.initializer.expression : prop.initializer)
            if (!name || value === undefined) values.unknown = true
            else if (name !== 'key') values[name] = value
          }
          if (tag === 'meta' && (values.charSet || values.name === 'viewport' && /^width=device-width,\s*initial-scale=1(\.0)?$/.test(values.content))) return
          if (tag === 'title' && ts.isJsxElement(node) && node.children.length === 1 && ts.isJsxText(node.children[0])) return void (site.title = node.children[0].text.trim())
          if (tag === 'link' && get('rel') === 'icon' && get('href')) site.icons.icon ??= get('href')
          else if (tag === 'link' && get('rel') === 'apple-touch-icon' && get('href')) site.icons.apple ??= get('href')
          else if (tag === 'meta' && get('name') === 'theme-color') site.themeColor = get('content')
          else if (tag === 'meta' && get('name') && get('content')) (site.other ??= {})[get('name')] = get('content')
          else if (tag === 'link' && values.rel && values.href && !values.unknown) {
            ;(site.links ??= []).push(values)
            if (/\bstylesheet\b/.test(values.rel)) sheets.push(['link', values.href])
          } else report(node, 'metadados', `<${tag}${get('rel') ? ' rel="' + get('rel') + '"' : ''}> do <head> não tem equivalente em metadata.`)
        })
        return first.map((child) => edit.result(child.getStart(), child.end)).join('')
      }
    }
  }
  // Each router has its own root layout, so each one has its own group.
  const folder = (parts, group = '(app)') => ['src/pages', ...(project.mixed ? [group] : []), ...parts.map((part) => part.replace(/^@/, '_slot-'))].join('/')
  /** Folders with parallel routes, where default.tsx has a meaning. */
  const parallel = new Set(routes.flatMap(({ parts }) => parts.flatMap((part, i) => (part.startsWith('@') ? [parts.slice(0, i).join('/')] : []))))
  for (const route of routes) {
    const { kind, parts, file } = route
    const shows = parts.some((part) => /^\(\.+\)/.test(part))
    if (shows && !['page', 'layout', 'error', 'loading'].includes(kind)) {
      note(file, undefined, 'rota', 'Uma rota interceptada aceita páginas, layout, error e loading. Mova o conteúdo de ' + kind + ' para a página.')
      continue
    }
    const region = parts.findIndex((part) => part.startsWith('@'))
    if (region >= 0 && (!['page', 'default', 'layout', 'error', 'loading'].includes(kind) || (kind === 'default' && region < parts.length - 1) || parts.lastIndexOf(parts.findLast((part) => part.startsWith('@'))) !== region)) {
      note(file, undefined, 'rota', 'Uma região _slot-<nome> aceita páginas, layout, error, loading e, na raiz dela, default. Mova o conteúdo de ' + kind + ' para as páginas.')
      continue
    }
    if (kind === 'global-error') {
      // The error page of the root also appears when the root layout fails.
      if (routes.some((other) => other.kind === 'error' && !other.parts.length)) {
        note(file, undefined, 'conferir', 'global-error não foi copiado, porque app/error já vira o _error da raiz, que também aparece quando o layout falha.')
        separated.add(file)
        continue
      }
      if (!file.client) {
        note(file, undefined, 'rota', 'global-error precisa de "use client" para virar o _error da raiz.')
        continue
      }
    }
    if (kind === 'default' && region < 0 && !parallel.has(parts.join('/'))) continue
    if (kind === 'layout' && file.client && parallel.has(parts.join('/')))
      note(file, undefined, 'layout', 'Um layout com "use client" não recebe as regiões, que aparecem depois da página. Coloque-as em um layout do servidor.')
    usedFiles.add(file)
    if (route.meta) {
      const out = folder(parts) + '/_' + kind + '.server.ts'
      output.set(out, transform({ ...file, tsx: false }, 'server', out, pageRules(route)))
      continue
    }
    if (kind === 'route') {
      const out = (route.pages ? 'src/pages/' + parts.join('/') : folder(parts)) + '/route.server.ts' + (file.tsx ? 'x' : '')
      const rules = pageRules(route)
      output.set(out, transform(file, 'server', out, (tools) => {
        rules(tools)
        if (route.node) tools.heads.push(`import { nodeHandlers } from '@tessurix/runtime/node'`)
        if (route.edge) tools.heads.push(`import { handler as withRequest } from '@tessurix/runtime/server'`)
      }))
      continue
    }
    const out = (kind === 'global-not-found' ? 'src/pages' : folder(parts)) + '/' + (kind === 'page' ? 'index' : '_' + (kind === 'global-error' ? 'error' : kind) + (route.number ?? '')) + '.server.tsx'
    if (!file.client) {
      output.set(out, transform(file, 'server', out, pageRules(route)))
      continue
    }
    if (kind === 'error' || kind === 'global-error') {
      const view = `src/pages/react/${kebab([...parts, 'error'].join('-'))}.client.tsx`
      output.set(view, `import { reactComponent } from '@tessurix/react'
import { navigate } from '@tessurix/runtime'
import { createElement } from 'react'
import View from '${link(view, outOf(file, 'browser'))}'

// A causa fica no registro do servidor e não chega ao navegador.
export default reactComponent(({ errorId }: { errorId: string }) => {
  // Pede a página de novo e troca só o que falhou. Os layouts continuam como estão.
  const again = () => navigate()
  const props = { error: Object.assign(new Error('Falha ao carregar a página'), { digest: errorId }), reset: again, retry: again }
  return createElement(View, props)
})
`)
      output.set(out, `import { h, type ErrorProps } from '@tessurix/runtime'\nimport ErrorView from '${link(out, view)}'\n\nexport default function ErrorPage({ errorId }: ErrorProps) {\n  return <ErrorView errorId={errorId} />\n}\n`)
      continue
    }
    const slot = kind === 'layout'
    // Written in the props of the page: its type or its names.
    const [asked] = mainOf(file)?.parameters ?? []
    const wide = asked && (ts.isIdentifier(asked.name) || asked.name.elements.some((item) => item.dotDotDotToken))
    const reads = (name) => (slot || kind === 'page') && asked && (new RegExp('\\b' + name + '\\b').test(asked.getText()) || (wide && new RegExp('\\b' + name + '\\b').test(file.text)))
    const given = [reads('params') && 'params', !slot && reads('searchParams') && 'query'].filter(Boolean)
    const view = link(out, island(file, 'default', undefined, given.length ? 'pageView' : undefined))
    if (slot && !parts.length) note(file, undefined, 'layout', 'Layout raiz marcado com "use client". Separe <html> e <body> em um layout do servidor.')
    const props = given.map((name) => (name === 'query' ? ' query={searchValues(query)}' : ' params={params}')).join('')
    output.set(out, `import { h, ${given.includes('query') ? 'searchValues, ' : ''}type ${slot ? 'LayoutProps' : 'ServerProps'} } from '@tessurix/runtime'\nimport View from '${view}'\n\nexport default function ${slot ? `Layout({ ${['children', ...given].join(', ')} }: LayoutProps` : `Page(${given.length ? '{ ' + given.join(', ') + ' }' : '_'}: ServerProps`}) {\n  return ${slot ? `<View${props}>{children}</View>` : `<View${props} />`}\n}\n`)
  }

  /** An import of Next.js in a text of React. */
  function reactLine(line, spec) {
    const [node] = ts.createSourceFile('texto.ts', line, ts.ScriptTarget.Latest, true).statements
    const clause = node?.importClause
    const named = clause?.namedBindings?.elements ?? []
    const own = { 'next/link': ['Link', 'link'], 'next/image': ['Image', 'image'], 'next/legacy/image': ['Image', 'image'], 'next/form': ['Form', 'form'], 'next/script': ['Script', 'script'], 'next/dynamic': ['dynamic', 'dynamic'] }[spec]
    if (own && clause?.name) return `import { ${clause.name.text === own[0] ? own[0] : own[0] + ' as ' + clause.name.text} } from '@tessurix/react/${own[1]}'`
    if (spec === 'next/navigation') return line.replace(/(['"])next\/navigation\1/, "'@tessurix/react/navigation'")
    return clause && pagesImports(spec, clause, named)?.lines.join('\n')
  }
  function writePages() {
    const { special, languages, document: around, views } = pages
    for (const [file, line, kind, text] of pages.review) review.push({ file, line, kind, text })
    const whole = [...pages.pages]
    const app = special._app
    const lang = languages && ['locale', 'lang', 'idioma'].find((name) => !whole.some(({ route }) => route.includes('[' + name + ']')))
    const place = (parts) => folder([...(lang ? ['[' + lang + ']'] : []), ...parts], '(pages)')
    const client = 'src/pages/react/pages.client.tsx'
    const isDynamic = !!app?.initial
    const code = (from, page) => link(from, outOf(page.file, 'browser'))
    const map = whole.map((page) => [page.address, `() => import('${code(client, page)}')`])

    // ---- the pages for errors, which Next.js always has
    const taken = (kind) => routes.some((route) => route.kind === kind && !route.parts.length)
    for (const [name, kind, status, skip] of [['404', 'not-found', 404, taken('not-found')], ['500', 'error', 500, taken('error')]]) {
      const page = special[name] ?? special._error
      const address = special[name] ? '/' + name : '/_error'
      if (skip && project.mixed) continue
      if (page?.data) note(page.data, undefined, 'rota', 'Os dados de ' + page.name + ' não são convertidos. Leia-os em src/pages/_' + kind + '.server.tsx.')
      if (page?.data) separated.add(page.data)
      const out = folder([], '(pages)') + '/_' + kind + '.server.tsx'
      if (!map.some(([key]) => key === address)) map.push([address, page ? `() => import('${code(client, page)}')` : `async () => ({ default: (await import('@tessurix/react/error')).StatusPage })`])
      output.set(out, `import { servePage } from '@tessurix/react/pages-server'
${page ? `import Page from '${code(out, page)}'` : `import { StatusPage as Page } from '@tessurix/react/error'`}
import Pages from '${link(out, client)}'
${isDynamic ? `import App from '${code(out, app)}'\n` : ''}
export default servePage({ page: '${address}', Pages, Page, ${isDynamic ? 'App, ' : ''}status: ${status} })
`)
    }

    // ---- what _document has around every page
    const head = around?.head ?? []
    const common = views + '/_document.tsx'
    for (const [line, kind, text] of around?.review ?? []) review.push({ file: around.name, line, kind, text })
    if (head.length)
      output.set(common, `/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { Head } from '@tessurix/react/head'

/** O que todas as páginas têm no <head>. */
export const Common = () => (
  <Head>
${head.map((text) => '    ' + text.replace(/^<Script\b/, '<script').replace(/<\/Script>$/, '</script>').replace(/\sstrategy=("[^"]*"|\{[^}]*\})/, '')).join('\n')}
  </Head>
)
`)
    if (around?.look || around?.around.length) {
      const beside = (after) => around.around.filter(([place]) => place === after).map(([, text]) => '\n      ' + text).join('')
      output.set(folder([], '(pages)') + '/_layout.server.tsx', `import { h, type LayoutProps } from '@tessurix/runtime'

export default function Layout({ children }: LayoutProps) {
  return (
    <div${around.look ? ` class=${JSON.stringify(around.look)}` : ''} style="${bodyStyle(JSON.stringify(around.look ?? ''))}">${beside(false)}
      {children}${beside(true)}
    </div>
  )
}
`)
    }
    output.set(client, `import { reactComponent } from '@tessurix/react'
import { pagesApp } from '@tessurix/react/pages'
${app ? `import App from '${code(client, app)}'\n` : ''}${head.length ? `import { Common } from '${link(client, common)}'\n` : ''}
// Uma só aplicação de React para todas as páginas, como em pages/. O navegador carrega o código de cada uma quando ela abre.
const app = pagesApp({
${app ? '  App,\n' : ''}${head.length ? '  Common,\n' : ''}  pages: {
${map.map(([address, load]) => `    ${quote(address)}: ${load},\n`).join('')}  },
})

export const persist = true
export const prepare = app.prepare
export default reactComponent(app.Pages)
`)

    // ---- each page
    for (const page of whole) {
      const { address, parts, file, data, names } = page
      const out = place(parts) + '/index.server.tsx'
      const lines = []
      const say = (kind, text) => note(file, undefined, kind, text)
      const dynamic = address.includes('[')
      if (names.has('getStaticProps')) {
        lines.push('export const prerender = true')
        if (page.times.length) lines.push('export const revalidate = ' + Math.min(...page.times))
        if (page.unknown || new Set(page.times).size > 1) say('cache', 'revalidate de getStaticProps muda com o resultado. ' + out + ' usa um só valor: confira.')
      } else if (!names.has('getServerSideProps') && !dynamic && !page.initial && !isDynamic) lines.push('export const prerender = true')
      if (names.has('getStaticPaths')) {
        lines.push(`export const generateStaticParams = () => pathsOf('${address}', getStaticPaths${lang && lang !== 'locale' ? `, '${lang}'` : ''})`)
        if (page.fallback === 'false') lines.push('export const dynamicParams = false')
        else if (!/^(true|'blocking')$/.test(page.fallback ?? '')) say('rota', 'fallback de getStaticPaths não é um valor escrito. Exporte dynamicParams = false para responder 404 aos outros endereços.')
      }
      if (page.config?.maxDuration) lines.push('export const maxDuration = ' + page.config.maxDuration)
      if (page.config?.amp) say('rota', 'AMP não existe no Tessurix.')
      const tools = ['servePage', ...(names.has('getStaticPaths') ? ['pathsOf'] : [])]
      const given = ['getStaticProps', 'getServerSideProps'].filter((name) => names.has(name))
      const heads = [`import { ${tools.sort().join(', ')} } from '@tessurix/react/pages-server'`, `import Page from '${code(out, page)}'`, `import Pages from '${link(out, client)}'`, ...(isDynamic ? [`import App from '${code(out, app)}'`] : [])]
      const end = [...lines, `export default servePage({ page: '${address}', Pages, Page${[...(isDynamic ? ['App'] : []), ...given].map((name) => ', ' + name).join('')} })`].join('\n') + '\n'
      if (!data) {
        output.set(out, heads.join('\n') + '\n\n' + end)
        continue
      }
      separated.add(data)
      let jsx = false
      walk(data.source, (node) => { if (ts.isJsxOpeningLikeElement(node) || ts.isJsxFragment(node)) jsx = true })
      if (jsx) say('react', 'Os dados desta página usam JSX. Mova esse trecho para um componente de React.')
      for (const { node, file: other } of data.imports) if (ts.isExportDeclaration(node) && other) say('rota', 'Os dados vêm de outra página. Importe a função de ' + other.name + ' em um módulo comum às duas.')
      output.set(out, transform({ ...data, tsx: false }, 'server', out, (tools) => {
        tools.heads.push(...heads)
        tools.edit.add(data.text.trimEnd().length, data.text.length, '\n\n' + end)
      }))
      if (/\btypeof (getStaticProps|getServerSideProps)\b/.test(file.text)) borrowed.set(file, out)
    }
  }

  if (pages) writePages()
  /** onRequestError receives three values in Next.js. */
  const errorsOf = (file) => ({ edit, heads }) => {
    const wrap = () => heads.push(`import { requestErrors } from '@tessurix/runtime/server'`)
    for (const s of file.source.statements) {
      if (ts.isVariableStatement(s)) {
        for (const d of s.declarationList.declarations)
          if (d.name.getText() === 'onRequestError' && d.initializer) {
            wrap()
            if (d.type) edit.add(d.name.end, d.type.end, '')
            edit.add(d.initializer.getStart(), d.initializer.getStart(), 'requestErrors(')
            edit.add(d.initializer.end, d.initializer.end, ')')
          }
      } else if (ts.isFunctionDeclaration(s) && s.name?.text === 'onRequestError') {
        wrap()
        const own = s.modifiers.find((item) => item.kind === K.ExportKeyword)
        edit.replace(own, 'export const onRequestError = requestErrors(')
        edit.add(s.end, s.end, ')')
      } else if (ts.isExportDeclaration(s) && s.moduleSpecifier && s.exportClause && ts.isNamedExports(s.exportClause)) {
        const found = s.exportClause.elements.find((el) => el.name.text === 'onRequestError')
        if (!found) continue
        wrap()
        heads.push(`import { ${(found.propertyName ?? found.name).text} as sendError } from ${quote(s.moduleSpecifier.text)}`)
        const rest = s.exportClause.elements.filter((el) => el !== found).map((el) => el.getText())
        edit.replace(s, (rest.length ? `export { ${rest.join(', ')} } from ${quote(s.moduleSpecifier.text)}\n` : '') + 'export const onRequestError = requestErrors(sendError)')
      }
    }
  }
  /** global-error draws the whole document. Here the page of the error goes inside it. */
  const withoutDocument = (file) => ({ edit }) => walk(file.source, (node) => {
    if (!ts.isJsxElement(node)) return
    const tag = node.openingElement.tagName.getText()
    const inside = ts.isJsxElement(node.parent) && node.parent.openingElement.tagName.getText() === 'html'
    if (tag === 'head') edit.replace(node, '')
    else if (tag === 'html' || tag === 'body') {
      const props = tag === 'body' ? node.openingElement.attributes.getText() : ''
      edit.replace(node.openingElement, props ? '<div ' + props + '>' : inside ? '' : '<>')
      edit.replace(node.closingElement, props ? '</div>' : inside ? '' : '</>')
    }
  })
  const navigationsOf = (file) => ({ edit }) => {
    for (const s of file.source.statements) {
      const names = ts.isVariableStatement(s) ? s.declarationList.declarations.map((d) => d.name) : ts.isFunctionDeclaration(s) ? [s.name] : ts.isExportDeclaration(s) && s.exportClause && ts.isNamedExports(s.exportClause) ? s.exportClause.elements.map((el) => el.name) : []
      for (const name of names) if (name?.getText() === 'onRouterTransitionStart') edit.replace(name, 'onNavigationStart')
    }
  }
  // ---------------------------------------------------------------- other files
  for (const file of files.values()) {
    if (routes.some((r) => r.file === file) && !file.client) continue
    if (separated.has(file)) continue
    usedFiles.add(file)
    if (intl.dropped.has(file) || (project.docs?.onlyLanguage && file === project.middleware)) continue
    if (file === project.instrumentation.server || file === project.instrumentation.browser) {
      const where = file === project.instrumentation.server ? 'server' : 'browser'
      const target = `src/pages/_instrumentation.${where === 'server' ? 'server' : 'client'}.ts`
      output.set(target, transform(file, where, target, where === 'server' ? errorsOf(file) : navigationsOf(file)))
      continue
    }
    if (file === project.worker?.route) continue
    if (file === project.worker?.file) {
      output.set('src/pages/_service-worker.ts', '/// <reference lib="webworker" />\n' + asModule(transform(file, 'browser', 'src/pages/_service-worker.ts')))
      continue
    }
    if (file === project.middleware) {
      const target = 'src/pages/_middleware.server.ts'
      output.set(target, transform(file, 'server', target))
      continue
    }
    if (file.actions) {
      const target = outOf(file, 'server')
      output.set(target, transform(file, 'server', target))
      const names = [...file.exports].filter(([name, kind]) => kind === 'value' && name !== 'default').map(([name]) => name)
      const types = [...file.exports].filter(([, kind]) => kind === 'type').map(([name]) => name)
      const slug = kebab(placeOf(file).replace(/^src\/(app\/)?/, ''))
      const stub = outOf(file, 'browser')
      output.set(stub, `import { serverAction } from '@tessurix/react/actions'
import type * as actions from '${link(stub, target)}'

// O navegador chama src/pages/api/actions/${slug}.server.ts.
const url = '/api/actions/${slug}'
${names.map((name) => `export const ${name} = serverAction<typeof actions.${name}>(url, '${name}')\n`).join('')}${types.length ? `export type { ${types.join(', ')} } from '${link(stub, target)}'\n` : ''}`)
      const route = `src/pages/api/actions/${slug}.server.ts`
      output.set(route, `import { actionHandler } from '@tessurix/react/actions-server'
import * as actions from '${link(route, target)}'

export const POST = actionHandler(actions, {
  // Cada função é um endereço público. Decida quem pode chamar cada uma, pelo nome e pelo contexto.
  authorize: () => false,
})
`)
      usesActions = true
      note(file, undefined, 'autorização', `Todas as ações estão bloqueadas até você escrever authorize em ${route}.`)
      continue
    }
    const sides = isDouble(file) ? ['server', 'browser'] : iconSides.get(file)?.size ? [iconSides.get(file).has('browser') ? 'browser' : 'server'] : sidesOf(file)
    for (const where of sides) {
      const out = outOf(file, where)
      const from = borrowed.get(file)
      const whole = routes.some((route) => route.file === file && route.kind === 'global-error')
      output.set(out, transform(file, where, out, whole ? withoutDocument(file) : from && ((tools) => {
        const names = ['getStaticProps', 'getServerSideProps'].filter((name) => file.text.includes('typeof ' + name))
        tools.heads.push(`import type { ${names.join(', ')} } from '${link(out, from)}'`)
      })))
    }
    if (file.promoted) note(file, undefined, 'conferir', 'Convertido em componente do cliente, porque envia uma ação do servidor.')
  }

  // Texts that the project reads from the disk stay where they are, as data.
  const imported = texts.filter((item) => item.asked || !data.has(item.name.split('/')[0]))
  for (const { path, name, text, imports, parts, where } of imported.flatMap((text) => ['server', 'browser'].filter((where) => text[where]).map((where) => ({ ...text, where })))) {
    const react = where === 'browser'
    const page = parts && !react
    const out = page ? folder(parts) + '/index' + extname(path) : placeOfText(path, where)
    let code = text
    for (const { start, end, line, spec, target, file } of imports.toReversed()) {
      let next = line
      if (react && /^(next|@next)\//.test(spec)) next = reactLine(line, spec) ?? line
      else if (react && (file || target)) next = line.replace(/(['"])[^'"]+\1(?=;?$)/, () => quote(link(out, file ? outOf(file, 'browser') : placeOfText(target, 'browser'))))
      else if (['next/link', 'next/image', 'next/form'].includes(spec)) {
        const id = { 'next/link': 'Link', 'next/image': 'Image', 'next/form': 'Form' }[spec]
        const as = /^import\s+(\w+)/.exec(line)?.[1] ?? id
        next = `import { ${as === id ? id : id + ' as ' + as} } from '@tessurix/runtime'`
      } else if (file?.client) {
        const [, first, list = ''] = /^import\s+(\w+)?\s*,?\s*(?:\{([^}]*)\})?/.exec(line)
        const items = list.split(',').map((item) => item.trim().split(/\s+as\s+/)).filter(([item]) => item)
        next = [...(first ? [['default', first]] : []), ...items].map(([item, as = item]) => `import ${as} from '${link(out, island(file, item))}'`).join('\n')
      } else if (file || target) next = line.replace(/(['"])[^'"]+\1(?=;?$)/, () => quote(link(out, file ? outOf(file, 'server') : placeOfText(target))))
      code = code.slice(0, start) + next + code.slice(end)
    }
    if (!react) code = code.replaceAll(`from '${screens}'`, "from '@tessurix/runtime/docs-ui'")
    if (page && path.endsWith('.md')) markdown = true
    output.set(out, code)
    if (!react) drawnHere.add(out)
    if (!project.docs && !(react && texts.some((item) => item.path === path && item.server))) general(name, 'conferir', 'Confira os componentes usados no texto. Plugins de remark e rehype vão em "tessurix.mdx", no package.json.')
  }

  const textTypes = intlTypes([...files.values(), ...project.declarations()], {
    place(from, spec) {
      const path = project.find(from, spec)
      const file = path && files.get(path)
      if (file) return link('src/intl-types.d.ts', outOf(file, 'server'))
      if (!path?.endsWith('.json')) return
      copies.set(placeOfText(path), path)
      return link('src/intl-types.d.ts', placeOfText(path))
    },
    report: (name, source, node, text) => review.push({ file: name, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, kind: 'idioma', text }),
  })
  if (textTypes) output.set('src/intl-types.d.ts', textTypes)
  const typed = authTypes([...files.values(), ...project.declarations()], (name, source, node, text) => review.push({ file: name, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, kind: 'autenticação', text }))
  if (typed) output.set('src/auth-types.d.ts', typed)
  for (const own of project.declarations()) {
    const out = posix.join('src', own.name.replace(/^src\//, ''))
    if (!own.name.endsWith('.d.ts') || output.has(out) || output.has(out.replace(/\.d\.ts$/, '.ts')) || output.has(out.replace(/\.d\.ts$/, '.tsx'))) continue
    const text = projectTypes(own, (spec) => {
      const path = project.find(own.path, spec)
      const file = path && files.get(path)
      return file ? link(out, outOf(file, 'server')) : path || /^\.|^@\/|^~/.test(spec) ? undefined : spec
    })
    if (text) output.set(out, text)
  }
  if (clerkGuards.size) output.set(clerkFile, clerkText(clerkGuards))
  const i18nextFiles = pages && project.dependencies['next-i18next'] ? i18nextConfig(base, (text) => general('next-i18next.config', 'conferir', text)) : undefined
  if (i18nextFiles) {
    output.set(i18nextFiles.name, i18nextFiles.text)
    for (const path of i18nextFiles.files) data.add(path)
  }
  if (i18nextParts.size) output.set(i18nextFile, i18nextText(i18nextParts))
  if (auth.results.size || auth.options) general('.env', 'autenticação', 'Defina AUTH_SECRET, com 32 caracteres ou mais, as chaves dos provedores e, em produção, TESSURIX_ORIGIN.')

  // ---------------------------------------------------------------- project files
  if (project.worker?.pwa) {
    output.set('src/pages/_service-worker.ts', ownWorker(project.worker.offline))
    general('next.config', 'conferir', 'next-pwa saiu. O service worker está em src/pages/_service-worker.ts. Confira se ele guarda o que o seu runtimeCaching guardava.')
  }
  const map = sitemapOf(base)
  if (map) {
    for (const { kind, parts } of routes) {
      const path = folder(parts) + '/index.server.tsx'
      const address = '/' + parts.filter((part) => !/^(\(.*\)|@.*)$/.test(part)).join('/')
      if (kind === 'page' && output.has(path) && map.excluded(address)) output.set(path, output.get(path).trimEnd() + '\nexport const sitemap = false\n')
    }
    if (map.others.length) general(map.name, 'conferir', map.others.join(', ') + ': use src/pages/_sitemap.server.ts e site.robots.')
  }
  const rootLayout = layouts.find((l) => !l.parts.length)?.file
  const meta = rootLayout && metadataOf(rootLayout)
  const routesFile = 'src/pages/_routes.server.ts'
  const metaText = meta ? metadata(rootLayout, meta.object) : '{\n}'
  const originNode = meta && isProp(meta.object, 'metadataBase')?.initializer
  const originText = originNode && ts.isNewExpression(originNode) && ts.isStringLiteralLike(originNode.arguments?.[0]) ? new URL(originNode.arguments[0].text).origin : undefined
  const addressNode = originNode && ts.isNewExpression(originNode) ? originNode.arguments?.[0] : originNode
  // An address of development would be the canonical one of the published site.
  const nearby = /^https?:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(originText ?? '')
  if (nearby) note(rootLayout, originNode, 'metadados', 'metadataBase aponta para ' + originText + '. O site publicado usa TESSURIX_ORIGIN, no build e no servidor: defina essa variável com o endereço dele.')
  const originCode = nearby ? 'process.env.TESSURIX_ORIGIN ?? ' + quote(originText) : originText ? quote(originText) : addressNode && `new URL(${addressNode.getText()}).origin`
  const names = new Set()
  if (meta) walk(meta.object, (node) => { if (ts.isIdentifier(node)) names.add(node.text) })
  const screenNode = rootLayout && exported(rootLayout, 'viewport')
  if (screenNode) walk(screenNode, (node) => { if (ts.isIdentifier(node)) names.add(node.text) })
  // The constants that the metadata uses go with it.
  const constants = new Set()
  for (let size = -1; size !== constants.size; ) {
    size = constants.size
    for (const s of rootLayout?.source.statements ?? []) {
      if (!ts.isVariableStatement(s) || constants.has(s) || s.declarationList.declarations.some((d) => /^(metadata|viewport)$/.test(d.name.getText()) || !names.has(d.name.getText()) || (d.initializer && ts.isCallExpression(d.initializer) && rootLayout.imports.some((item) => /^next\/font\//.test(item.spec) && item.node.importClause?.getText().includes(d.initializer.expression.getText()))))) continue
      constants.add(s)
      walk(s, (node) => { if (ts.isIdentifier(node)) names.add(node.text) })
    }
  }
  const constantText = (rootLayout?.source.statements ?? []).filter((s) => constants.has(s)).map((s) => s.getText().replace(/^export\s+/, '') + '\n').join('')
  for (const item of rootLayout?.imports ?? []) {
    const bindings = item.node.importClause?.namedBindings
    const list = bindings && ts.isNamedImports(bindings) ? bindings.elements.filter((el) => names.has(el.name.text)) : []
    if (list.length && item.file) site.imports.push(`import { ${list.map((el) => el.getText()).join(', ')} } from '${link(routesFile, outOf(item.file, 'server'))}'`)
  }
  // The icons that @tailwindcss/forms draws inside fields are data: images.
  const csp = googleSources(google)
  for (const [name, list] of Object.entries(sourcesOf(scripts, [...(pages?.document?.scripts ?? []), ...sheets]))) csp[name] = [...new Set([...(csp[name] ?? []), ...list])]
  const embedded = !!(project.dependencies['@tailwindcss/forms'] || [...styles].some((path) => /url\(\s*['"]?data:image/.test(readFileSync(path, 'utf8'))))
  const services = servicesOf([...usedFiles])
  for (const [name, list] of Object.entries(services.csp)) csp[name] = [...new Set([...(csp[name] ?? []), ...list])]
  if (services.packages.length) general('csp', 'conferir', 'O Tessurix só deixa o navegador acessar as origens de csp, em src/pages/_routes.server.ts. Confira as que estes pacotes usam: ' + services.packages.join(', ') + '.')
  if (/\bwithSentryConfig\(/.test(nextText(base))) general('next.config', 'conferir', 'withSentryConfig não é usado. O SDK funciona sem ele. Para enviar os source maps, use sentry-cli depois do build. tunnelRoute precisa de um handler seu, que repasse os eventos.')
  if (services.dynamic) note(services.dynamic.file, services.dynamic.node, 'conferir', '<img> com um endereço que só o código sabe. Se ele for de outro site, escreva a origem em csp["img-src"], em src/pages/_routes.server.ts.')
  if (evaluates) (csp['script-src'] ??= []).push("'unsafe-eval'")
  if (embedded && !csp['img-src']?.includes('data:')) (csp['img-src'] ??= []).push('data:')
  const icon = project.other.find((o) => /^favicon\.ico$/.test(o.inside))
  for (const { path, name, inside } of project.other) {
    const written = /^(?:(.*)\/)?((?:robots\.txt|sitemap\.xml)|manifest\.(?:json|webmanifest))$/.exec(inside)
    if (written) {
      const to = [...(written[1] ?? '').split('/').filter((part) => part && !/^\(.*\)$/.test(part)), written[2]].join('/')
      copies.set('public/' + to, path)
      if (/^manifest/.test(to) && !(meta && isProp(meta.object, 'manifest'))) site.manifest = '/' + to
      continue
    }
    if (/^((opengraph-image|twitter-image|apple-icon|icon)\d*\.(ico|png|jpe?g|gif|svg)|(opengraph|twitter)-image\d*\.alt\.txt)$/.test(basename(path))) {
      // Next.js also answers at /icon.svg, and the project may write that address.
      if (/^(apple-)?icon\d*\.\w+$/.test(inside) && !existsSync(join(base, 'public', inside))) copies.set('public/' + inside, path)
      copies.set(folder(inside.split('/').slice(0, -1)) + '/_' + basename(path), path)
    } else if (/\.(ico|png|jpe?g|svg|webp)$/.test(name) && !inside.includes('/')) copies.set('public/' + basename(path), path)
    else general(name, 'metadados', /\d\.[jt]sx?$/.test(name) ? 'Junte os arquivos numerados em um só, com generateImageMetadata.' : 'Arquivo de metadados sem conversão.')
  }
  if (icon) site.icons.icon ??= '/' + icon.inside
  const extras = []
  if (Object.keys(site.icons).length && !(meta && isProp(meta.object, 'icons'))) extras.push(`  icons: ${JSON.stringify(site.icons)},`)
  const screen = rootLayout && exported(rootLayout, 'viewport')
  if (screen) extras.push(...viewportLines(rootLayout, screen).map((line) => `  ${line},`))
  if (site.themeColor && !(screen && isProp(screen, 'themeColor'))) extras.push(`  themeColor: ${quote(site.themeColor)},`)
  if (site.title && !(meta && isProp(meta.object, 'title'))) extras.push(`  title: ${quote(site.title)},`)
  if (site.dir) extras.push(`  dir: ${quote(site.dir)},`)
  if (site.links) extras.push(`  links: [\n${site.links.map((item) => `    { ${Object.entries(item).map(([name, value]) => `${/^\w+$/.test(name) ? name : quote(name)}: ${value === true ? 'true' : quote(value)}`).join(', ')} },\n`).join('')}  ],`)
  if (site.manifest) extras.push(`  manifest: ${quote(site.manifest)},`)
  if (site.other) extras.push(`  other: ${JSON.stringify(site.other)},`)
  const metaBlock = metaText.slice(0, -1) + extras.map((line) => line + '\n').join('') + '}'
  const rules = nextRules(base, general, loading.seen)
  // import './src/env' in next.config checks the variables in the build and when the server starts. The new configuration does the same.
  for (const [, spec] of nextText(base).matchAll(/['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const path = resolve(base, spec)
    const file = [...project.files.values()].find((item) => [path, ...['.ts', '.js', '.mjs', '/index.ts', '/index.js'].map((end) => path.replace(/\.m?js$/, '') + end)].includes(item.path))
    if (file && /\bcreateEnv\(/.test(file.text)) site.imports.push(`import '${link(routesFile, outOf(file, 'server'))}'`)
  }
  let languages = pages?.languages?.text ?? ''
  if (intl.routing) {
    const { file, name, exported: shared } = intl.routing
    const result = routingText(intl.routing, intl.folder, shared ? () => {} : note)
    if (result?.possible && shared) {
      site.imports.push(`import { ${name} } from '${link(routesFile, outOf(file, 'server'))}'`)
      languages = `export const i18n = ${name}\n`
    } else if (result?.possible) {
      languages = `export const i18n: I18n = ${result.text}\n`
      site.imports.push(`import type { I18n } from '@tessurix/runtime'`)
      note(file, intl.routing.object, 'conferir', 'i18n foi copiado para _routes.server.ts. Confira se ele não usa outros valores do arquivo.')
    }
    if (languages) site.param = undefined
  }
  const docsLanguage = project.docs?.language
  if (docsLanguage && !languages) {
    const [folder] = routes.map(({ parts }) => /^\[(\w+)\]$/.exec(parts?.find((part) => !/^\(.*\)$/.test(part)) ?? '')?.[1]).filter(Boolean)
    const prefix = { never: 'always', 'default-locale': 'as-needed', always: 'never' }[docsLanguage.hide]
    if (folder) {
      languages = `export const i18n = { locales: [${docsLanguage.languages.map(quote).join(', ')}], defaultLocale: ${quote(docsLanguage.first)}, param: ${quote(folder)}, prefix: ${quote(prefix)}, cookie: 'FD_LOCALE' }\n`
      site.param = undefined
    }
  }
  const fontNames = ['googleFont', 'localFont'].filter((name) => webfonts.some((line) => line.startsWith(name)))
  if (fontNames.length) site.imports.unshift(`import { ${fontNames.join(', ')} } from '@tessurix/runtime'`)
  output.set(routesFile, `${site.imports.join('\n')}${site.imports.length ? '\n\n' : ''}${constantText ? constantText.replaceAll('process.env.NEXT_PUBLIC_', 'process.env.PUBLIC_') + '\n' : ''}export const site = {
  ${originCode ?? map ? `origin: ${(originCode ?? `new URL(${map.origin}).origin`).replaceAll('process.env.NEXT_PUBLIC_', 'process.env.PUBLIC_')},\n  ` : ''}defaultLocale: '${site.lang ?? pages?.languages?.first ?? pages?.document?.lang ?? 'en'}',${site.html ? `\n  html: { ${Object.entries(site.html).map(([name, value]) => `${/^\w+$/.test(name) ? name : quote(name)}: ${quote(value)}`).join(', ')} },` : ''}${site.param ? `\n  // The language of <html> comes from this folder.\n  localeParam: '${site.param}',` : ''}
  metadata: ${metaBlock.replaceAll('process.env.NEXT_PUBLIC_', 'process.env.PUBLIC_').replaceAll('\n', '\n  ')},
${webfonts.length ? '  fonts: [\n' + [...new Set(webfonts)].map((line) => '    ' + line + ',\n').join('') + '  ],\n' : ''}}
${languages}// The site has its own login, so /login, /conta, /auth and /api/me are common addresses.
export const accounts = false
${project.worker ? workerText(project.worker) : ''}${app && !/\bcacheComponents:\s*true/.test(nextText(base)) ? "// Each page is made in the build when it reads nothing of the visitor.\nexport const prerender = 'auto'\n" : ''}${/\btypedRoutes:\s*true/.test(nextText(base)) ? 'export const typedRoutes = true\n' : ''}${cspText(csp, services.variables, quote, services.packages.some((name) => name.startsWith('@clerk/')))}${rules.text}`)

  const { pkg, dependencies: deps } = project
  const old = /^\D*3/.test(deps.tailwindcss ?? '')
  const config = ['ts', 'js', 'mjs', 'cjs'].map((ext) => 'tailwind.config.' + ext).find((name) => existsSync(join(base, name)))
  let css = ''
  const around = ':is([data-tx-layout], [data-tx-outlet], [data-tx-page]):not([hidden]) { display: contents; }'
  for (const path of styles) {
    if (/node_modules/.test(path)) continue
    css += readFileSync(path, 'utf8').trim() + '\n'
  }
  if (packageStyles.size) css = [...packageStyles].filter((spec) => !css.includes(spec)).map((spec) => `@import '${spec}';\n`).join('') + css
  const moved = ownAnimations(css, config && readFileSync(join(base, config), 'utf8'))
  // Another sheet of the project may have the classes too.
  const animations = moved.gone.filter((name) => !project.sheets.some((path) => existsSync(path) && readFileSync(path, 'utf8').includes(name)))
  if (animations.length === moved.gone.length) css = moved.css
  const tailwind = /@tailwind\s|@import\s+['"]tailwindcss/.test(css)
  if (tailwind) {
    css = css.replace(/@tailwind\s+\w+;?[ \t]*\n?/g, '').replace(/@import\s+['"]tailwindcss['"][^;]*;\n?/g, '').replace(/@config\s[^;]*;\n?/g, '').replace(/@source\s[^;]*;\n?/g, '').trim()
    const imports = css.match(/^@import[^;]*;/gm) ?? []
    css = css.replace(/^@import[^;]*;\n?/gm, '').trim()
    if (config) data.add(config)
    if (config && imports.some((line) => line.includes('@tessurix/runtime/animate'))) output.set(config, moved.config)
    css = [
      "@import 'tailwindcss' source(none);",
      ...imports,
      "@source './**/*.{ts,tsx}';",
      "@source inline('contents');",
      ...(config ? [`@config '../${config}';`] : []),
      ...(old ? ['', '/* No Tailwind 3 a borda padrão era cinza. */', '@layer base {', '  *,', '  ::after,', '  ::before {', '    border-color: var(--color-gray-200, currentcolor);', '  }', '}'] : []),
      '', '/* O que o roteador põe em volta da página não conta no layout. */', '@layer base {', `  ${around}`, '}', '', css, '',
    ].join('\n')
    if (old) general('package.json', 'estilo', 'Tailwind 3 passou para 4. Algumas classes mudaram de tamanho, como shadow-sm, rounded e ring. Confira com npx @tailwindcss/upgrade.')
  } else css += `\n.contents {\n  display: contents;\n}\n${around}\n`
  for (const [name, { family, variable, fallback = 'ui-sans-serif, system-ui, sans-serif' }] of fonts)
    css += `\n.${name} {\n  font-family: '${family}', '${family} Fallback', ${fallback};\n}\n` + (variable ? `.${name}-variable {\n  ${variable}: '${family}', '${family} Fallback', ${fallback};\n}\n` : '')
  // Every partial goes along, so the relative addresses between the files are the same.
  for (const path of project.sheets) copies.set(placeOfText(path), path)
  css = project.docs?.style(css) ?? css
  if (project.docs) {
    for (const { file, kind, text } of project.docs.notes) general(file, kind, text)
    for (const { path, text } of texts) for (const from of project.docs.includes(path, text)) copies.set(posix.join('src', slash(relative(base, from)).replace(/^src\//, '')), from)
    const start = 'src/pages/_instrumentation.client.ts'
    output.set(start, `import { startDocs } from '@tessurix/runtime/docs-client'\n${output.get(start) ?? ''}\n// The search, the tabs and the menu of the documentation.\nstartDocs()\n`)
  }
  if (project.velite) for (const path of project.velite.files) copies.set(placedIn(base, path), path)
  for (const text of programsOf(project.pkg.scripts)) general('package.json', 'conferir', 'O build do Next.js também roda "' + text + '". Se ele escreve arquivos do projeto, ponha-o em "tessurix.generate", no package.json.')
  if (project.prisma) {
    writePrisma(base, project.prisma, output, copies)
    general('prisma', 'conferir', 'Rode npx prisma generate antes do primeiro build. Depois ele roda a cada instalação, pelo postinstall do package.json.')
  }
  output.set('src/style.css', css.trim().replace(/\n{3,}/g, '\n\n') + '\n')

  const next = ['ts', 'js', 'mjs'].map((ext) => 'next.config.' + ext).find((name) => existsSync(join(base, name)))
  if (next) {
    const text = readFileSync(join(base, next), 'utf8')
    for (const [name, to] of Object.entries({ ...(rules.options ? {} : { images: 'images.remote' }), ...(/ (redirects|rewrites|headers) = /.test(rules.text) ? {} : { redirects: 'redirects', rewrites: 'rewrites', headers: 'headers' }), ...(rules.base ? {} : { basePath: 'basePath' }) }))
      if (new RegExp('\\b' + name + '\\b').test(text)) general(next, 'configuração', name + ': use ' + to + ' em _routes.server.ts.')
    const output = /\boutput:\s*['"](export|standalone)['"]/.exec(text)?.[1]
    if (output) general(next, 'configuração', 'output: use tessurix build --' + output + '.')
  }
  const placed = (path) => {
    const file = files.get(path)
    const code = file && ['server', 'browser'].map((where) => outOf(file, where)).find((to) => output.has(to))
    return code ?? [...copies].find(([to, from]) => from === path && !to.startsWith('public/'))?.[0]
  }
  const tools = carryTools({ base, pkg, placed, find: project.find, output, copies, files: [...files.keys()] })
  const shared = sharedPackages(base, pkg.dependencies ?? {})
  // node -r dotenv/config, and tsx --import dotenv/config
  if (Object.values(pkg.scripts ?? {}).some((text) => /\bdotenv\/config\b/.test(text))) shared.add('dotenv')
  // The files that go along as they are still ask for the original.
  for (const [to, from] of [...copies, ...[...data].map((name) => [name, join(base, name)])]) if (/\.[cm]?[jt]sx?$/.test(to) && !output.has(to)) for (const name of packagesIn(readFileSync(from, 'utf8'))) shared.add(name)
  const replaced = ownPackages(output, shared, { ...pkg.devDependencies, ...pkg.dependencies })
  for (const name of [...replaced]) replaced.add('@types/' + name)
  if (animations.length === moved.gone.length) for (const name of animations) replaced.add(name)
  const ownIcon = ownIcons(output, drawnHere)
  for (const name of ownIcon.gone) if (!shared.has(name)) replaced.add(name)
  for (const [name, list] of ownIcon.left) if (list.size) general('package.json', 'conferir', `Estes nomes não existem em @tessurix/icons e continuam em ${name}: ${[...list].join(', ')}.`)
  if (ownIcon.used && /^\D*0\./.test(pkg.dependencies?.['lucide-react'] ?? '')) general('package.json', 'conferir', 'Os ícones de @tessurix/icons são os do lucide 1. Alguns foram redesenhados desde a versão 0 que o projeto usa.')
  const configs = readConfigs(base, pkg)
  for (const { file, text } of configs.notes) general(file, 'configuração', text)
  for (const [path, text] of configs.files) output.set(path, text)
  const dropped = /^(next|styled-jsx|next-sitemap|next-pwa|@ducanh2912\/next-pwa|next-intl|use-intl|next-auth|@auth\/core|react|react-dom|tailwindcss|postcss|autoprefixer|typescript|@typescript\/native|eslint.*|@next\/.*|@tailwindcss\/postcss|@types\/react(-dom)?|prettier.*|@mdx-js\/.*|@types\/mdx|next-mdx-remote.*|@svgr\/webpack)$/
  // The packages of MDX stay when the converted code still imports them.
  const kept = (name) => /mdx/.test(name) && !name.startsWith('@types/') && [...output.values()].some((text) => new RegExp(`from '${name}[/']`).test(text))
  const dependencies = Object.fromEntries(Object.entries(pkg.dependencies ?? {}).filter(([name]) => (!dropped.test(name) || kept(name) || configs.keep.has(name)) && !replaced.has(name) && !(fontPackages.has(name) && [...project.files.values()].every((file) => file.imports.every((item) => item.fonts || (item.spec !== name && !item.spec.startsWith(name + '/')))))))
  const devDependencies = Object.fromEntries(Object.entries(pkg.devDependencies ?? {}).filter(([name]) => (!dropped.test(name) || configs.keep.has(name)) && !replaced.has(name)))
  Object.assign(devDependencies, configs.extra)
  for (const name of project.unused) {
    if (tools.came.has(name)) continue
    const kind = /\.(test|spec|stories|cy)\.\w+$/.exec(name)?.[1] ?? (/(^|\/)__tests__\//.test(name) ? 'test' : undefined)
    if (kind) {
      general(name, 'testes', kind === 'cy' ? 'Os testes do Cypress continuam os mesmos: eles só abrem o site. Copie a pasta.' : kind === 'stories' ? 'O Storybook desenha os componentes React de src/components. Copie o arquivo e use o framework @storybook/react-vite.' : 'Copie o teste para perto do componente. Um componente React continua no Vitest, com @tessurix/react/navigation no lugar de next/navigation em vi.mock(). O que só roda no servidor usa "tessurix test".')
      continue
    }
    if (/^(src\/)?(app|components|lib|pages|hooks|utils)\//.test(name) || /^(src\/)?(?!next-env|.*\.(config|setup|test|spec)\.)[^/]+$/.test(name)) general(name, 'não usado', 'Nenhuma rota importa este arquivo. Ele não foi copiado.')
  }
  tools.behind([...review.map((item) => item.file), ...data, ...[...texts.map((item) => item.path), ...files.keys(), ...(project.prisma ? [join(base, 'prisma/schema.prisma')] : [])].map((path) => slash(relative(base, path)))])
  for (const { file, kind, text } of tools.notes) general(file, kind, text)
  const options = { ...rules.options, ...(Object.keys(loading.rules).length && { loaders: loading.rules }), ...(globRoot && { globRoot }) }
  for (const [path, from] of relayFiles(base, options.compiler?.relay)) copies.set(path, from)
  if (options.compiler?.relay) general('package.json', 'conferir', 'Os arquivos do Relay foram para ' + (options.compiler.relay.artifactDirectory ?? 'as pastas __generated__') + '. Leve relay.config para o destino, com src e artifactDirectory em src/.')
  if (extracted?.extract) {
    const { path = 'messages', sourceLocale, locales, format, outside } = extracted
    options.extract = { path: posix.join('src', path.replace(/^(\.\/)?(src\/)?/, '')), ...(sourceLocale && { sourceLocale }), ...(locales && { locales }) }
    if (!sourceLocale) general('next.config', 'idioma', 'Escreva em "tessurix.extract.sourceLocale", no package.json, o idioma dos textos do código.')
    if (format === 'own') general('next.config', 'idioma', 'Os textos ficam em arquivos .json. Converta os do seu formato.')
    if (format === 'po') general('next.config', 'conferir', 'Os textos dos arquivos .po foram para arquivos .json, sem as descrições.')
    if (outside) general('next.config', 'idioma', 'O build só procura useExtracted() em src. Traga para lá os componentes de fora.')
  }
  if (project.docs) {
    const added = project.docs.packages()
    for (const name of Object.keys({ ...dependencies, ...devDependencies })) if ((/^fumadocs-/.test(name) || (added.lucide && name === 'lucide-react')) && ![...output.values()].some((text) => new RegExp(`['"]${name}[/'"]`).test(text))) for (const list of [dependencies, devDependencies]) delete list[name]
    Object.assign(devDependencies, added)
  }
  for (const name of ['nextra', 'contentlayer', 'contentlayer2'])
    if (project.dependencies[name]) general('package.json', 'textos', name + ' lê os textos com partes do Next.js e não foi convertido. Use páginas .mdx, ou velite com "tessurix.generate".')
  if (missing.size) general('package.json', 'conferir', 'Instale os pacotes do projeto Next.js e converta de novo. Sem eles não dá para saber quais componentes rodam no navegador, e estes só aparecem no HTML do servidor: ' + [...missing].join(', ') + '.')
  for (const [path, text] of output) {
    if (!/\.[cm]?[jt]sx?$/.test(path)) continue
    // The project may name them in a schema, as in z.object({ NEXT_PUBLIC_SITE: … }).
    const named = text.replace(/\bNEXT_PUBLIC_(?=\w)/g, 'PUBLIC_')
    output.set(path, /\.[jt]sx$/.test(path) ? freeFactory(named, path) : named)
  }
  const code = [...output].filter(([path]) => !/\.(css|json)$/.test(path))
  const flagged = new Set(review.filter((r) => files.has(resolve(base, r.file)) && r.kind !== 'conferir').map((r) => r.file))
  return {
    configs: configs.pkg, scripts: tools.scripts, output, copies, sass: rules.sass || sass.size ? { ...(sass.size ? { files: [...sass].map(placeOfText) } : {}), ...rules.sass } : undefined, devHosts: rules.devHosts, distDir: rules.distDir, options, docs: project.docs?.mdx, mdx: imported.length > 0 || remoteText, yaml: frontmatter, markdown, data: [...data], prisma: !!project.prisma, generate: project.velite && [veliteCommands], ignored: project.velite && placedIn(base, project.velite.data), dependencies, devDependencies,
    review: review.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line),
    icons: ownIcon.used,
    react: usesActions || code.some(([, text]) => text.includes('@tessurix/react') || text.includes('@tessurix/icons/react')),
    counts: { source: usedFiles.size, clean: [...usedFiles].filter((f) => !flagged.has(f.name)).length, written: code.length },
    base, app,
  }
}

/** Classes that a font of next/font has in the converted project. */
function fontClasses(file, name) {
  for (const s of file.source.statements)
    if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) {
      if (d.name.getText() !== name || !d.initializer || !ts.isCallExpression(d.initializer)) continue
      const from = d.initializer.expression.getText()
      const item = file.imports.find((i) => /^next\/font\//.test(i.spec) && i.node.importClause && new RegExp('\\b' + from + '\\b').test(i.node.importClause.getText()))
      if (!item) return
      const className = 'font-' + kebab(item.spec.endsWith('/local') ? name : from.replaceAll('_', ' '))
      return { className, variable: className + '-variable' }
    }
  for (const item of file.imports) {
    if (item.fonts?.has(name)) {
      const { node } = item.fonts.get(name)
      const className = 'font-' + kebab(node.name.getText())
      return { className, variable: className + '-variable' }
    }
    const list = item.file && item.node.importClause?.namedBindings
    const el = list && ts.isNamedImports(list) && list.elements.find((one) => one.name.text === name)
    if (el) return fontClasses(item.file, (el.propertyName ?? el.name).text)
  }
}
/** The text of a value that does not change, such as `${inter.variable} dark` or cn('dark', inter.className). */
function textOf(file, node) {
  node = unwrap(node)
  if (!node) return
  if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return node.text
  const all = (nodes, between) => {
    const list = nodes.map((item) => textOf(file, item))
    return list.includes(undefined) ? undefined : list.filter(Boolean).join(between)
  }
  if (ts.isTemplateExpression(node)) {
    const list = node.templateSpans.map((span) => [textOf(file, span.expression), span.literal.text])
    return list.some(([text]) => text === undefined) ? undefined : node.head.text + list.flat().join('')
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) return all([node.left, node.right], '')
  if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) return fontClasses(file, node.expression.text)?.[node.name.text]
  if (ts.isCallExpression(node)) {
    if (/^(cn|clsx|cx|classNames|classnames|twMerge)$/.test(node.expression.getText())) return all([...node.arguments], ' ')
    if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'join' && ts.isArrayLiteralExpression(node.expression.expression)) return all([...node.expression.expression.elements], node.arguments[0] ? (textOf(file, node.arguments[0]) ?? ' ') : ',')
  }
}
/** Addresses written in the Script of a file. */
function scriptSources(file, name) {
  const found = []
  walk(file.source, (node) => {
    if (!(ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) || node.tagName.getText() !== name) return
    const init = node.attributes.properties.find((prop) => prop.name?.getText() === 'src')?.initializer
    const value = init && ts.isJsxExpression(init) ? init.expression : init
    const text = value && (ts.isStringLiteralLike(value) ? value.text : ts.isTemplateExpression(value) ? value.head.text : '')
    if (/^https?:\/\/[^/]+\//.test(text ?? '')) found.push(new URL(text).origin)
  })
  return found
}
/** What csp has to allow for the scripts and the styles of other sites. */
function sourcesOf(scripts, tags = []) {
  const csp = {}
  const allow = (name, origin) => (csp[name] ??= []).push(origin)
  for (const origin of scripts) allow('script-src', origin)
  for (const [tag, address] of tags) {
    if (!/^(https:)?\/\//.test(address)) continue
    const { origin } = new URL(address, 'https://site.local')
    allow(/^script$/i.test(tag) ? 'script-src' : 'style-src', origin)
    if (origin === 'https://fonts.googleapis.com') allow('font-src', 'https://fonts.gstatic.com')
  }
  return csp
}
const nextText = (base) => {
  const file = ['ts', 'js', 'mjs'].map((ext) => join(base, 'next.config.' + ext)).find((path) => existsSync(path))
  return file ? readFileSync(file, 'utf8') : ''
}
/** The list of families that the installed Next.js has, with the axes of each one. */
function fontData(base) {
  const file = join(base, 'node_modules/next/dist/compiled/@next/font/dist/google/font-data.json')
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined
}

/** The rules have the same syntax, so their code is copied when it only needs itself. */
const isGoogle = (node) => (ts.isJsxSelfClosingElement(node) || ts.isJsxElement(node)) && /^Google(Analytics|TagManager)$/.test((ts.isJsxElement(node) ? node.openingElement : node).tagName.getText())
/** What the policy has to allow for each component, from the guides of Google. */
function googleSources(names) {
  const csp = {}
  const allow = (name, ...list) => (csp[name] = [...new Set([...(csp[name] ?? []), ...list])])
  const tag = 'https://www.googletagmanager.com'
  const data = 'https://*.google-analytics.com'
  if (names.has('GoogleAnalytics') || names.has('GoogleTagManager')) {
    allow('script-src', tag)
    allow('img-src', tag, data)
    allow('connect-src', tag, data, 'https://*.google.com')
  }
  if (names.has('GoogleMapsEmbed')) allow('frame-src', 'https://www.google.com')
  if (names.has('YouTubeEmbed')) {
    allow('frame-src', 'https://www.youtube-nocookie.com')
    allow('img-src', 'https://i.ytimg.com')
  }
  return csp
}
const manual = {
  instrumentationInject: 'importe os módulos no começo de src/pages/_instrumentation.server.ts.',
  instrumentationClientInject: 'importe os módulos no começo de src/pages/_instrumentation.client.ts.',
  httpAgentOptions: 'o fetch do servidor é o do Node. Troque o agente dele com setGlobalDispatcher(), do undici, em src/pages/_instrumentation.server.ts.',
  webpack: webpackNote,
  turbopack: 'as regras com loaders foram para "tessurix.loaders", no package.json. Escreva as outras opções no tsconfig.json, como paths.',
  cacheHandler: 'importe a mesma classe em _routes.server.ts e exporte-a com o nome cacheHandler.',
  cacheHandlers: 'importe o objeto de default ou de remote em _routes.server.ts e exporte-o com o nome cacheHandler.',
}
function nextRules(base, general, seen) {
  const file = ['ts', 'js', 'mjs'].map((ext) => 'next.config.' + ext).find((name) => existsSync(join(base, name)))
  if (!file) return { text: '' }
  const source = ts.createSourceFile(file, readFileSync(join(base, file), 'utf8'), ts.ScriptTarget.Latest, true)
  const outside = new Set()
  const visit = (node, run) => {
    run(node)
    ts.forEachChild(node, (child) => visit(child, run))
  }
  for (const statement of source.statements)
    visit(statement, (node) => {
      if ((ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node) || ts.isImportClause(node) || ts.isImportSpecifier(node) || ts.isNamespaceImport(node)) && node.name && ts.isIdentifier(node.name) && node.parent.parent?.parent !== undefined)
        outside.add(node.name.text)
    })
  // const securityHeaders = […], outside the function of headers(), goes along with it.
  const moved = new Set()
  const bring = (body, own) => {
    const list = new Set()
    const need = (node, inner) => {
      let fine = true
      visit(node, (use) => {
        if (!fine || !ts.isIdentifier(use) || !outside.has(use.text) || inner.has(use.text)) return
        if ((ts.isPropertyAssignment(use.parent) || ts.isPropertyAccessExpression(use.parent)) && use.parent.name === use) return
        const from = source.statements.find((item) => (ts.isFunctionDeclaration(item) && item.name?.text === use.text) || (ts.isVariableStatement(item) && item.declarationList.declarations.some((one) => one.name.getText() === use.text)))
        // The names of _routes.server.ts have their own meaning.
        if (!from || from.modifiers?.length || /^(site|csp|images|accounts|prerender|headers|redirects|rewrites|basePath|i18n|trailingSlash)$/.test(use.text)) return void (fine = false)
        if (list.has(from)) return
        list.add(from)
        if (!need(from, new Set())) fine = false
      })
      return fine
    }
    if (!need(body, own)) return false
    for (const item of source.statements) if (list.has(item) && !moved.has(item)) {
      moved.add(item)
      text += item.getText().replaceAll('NEXT_PUBLIC_', 'PUBLIC_') + '\n'
    }
    return true
  }
  let text = ''
  let prefix = ''
  let sass
  let devHosts
  let distDir
  /** The ones that go to "tessurix", in package.json. */
  const options = {}
  /** The options written with values, and the paths made with path.join(__dirname, ...). */
  const literal = (node) => {
    if (ts.isStringLiteralLike(node)) return node.text
    if (node.kind === K.TrueKeyword || node.kind === K.FalseKeyword) return node.kind === K.TrueKeyword
    if (ts.isArrayLiteralExpression(node)) {
      const list = node.elements.map(literal)
      return list.includes(undefined) ? undefined : list
    }
    if (ts.isCallExpression(node) && /^(path\.)?(join|resolve)$/.test(node.expression.getText())) {
      const [first, ...rest] = node.arguments
      const list = (/^(__dirname|process\.cwd\(\)|import\.meta\.dirname)$/.test(first?.getText()) ? rest : [...node.arguments]).map(literal)
      return list.length && !list.includes(undefined) ? posix.join(...list) : undefined
    }
  }
  const json = (value) => (typeof value === 'string' ? quote(value) : Array.isArray(value) ? '[' + value.map(json).join(', ') + ']' : String(value))
  const number = numberOf
  /** experimental.imgOpt* -> images.sharp */
  const imageEngine = (root) => {
    const names = { imgOptConcurrency: 'concurrency', imgOptOperationCache: 'cache', imgOptSequentialRead: 'sequentialRead', imgOptMaxInputPixels: 'maxPixels', imgOptTimeoutInSeconds: 'timeout' }
    const inside = root.properties.find((prop) => prop.name?.getText() === 'experimental')?.initializer
    const found = {}
    for (const prop of (inside && objectOf(inside)?.properties) ?? []) {
      const value = ts.isPropertyAssignment(prop) && names[prop.name.getText()] ? (literal(prop.initializer) ?? number(prop.initializer)) : undefined
      if (value !== undefined && value !== null) found[names[prop.name.getText()]] = value
    }
    return Object.keys(found).length ? '{ ' + Object.entries(found).map(([key, value]) => key + ': ' + value).join(', ') + ' }' : undefined
  }
  /** Options with a value that Tessurix reads with the same meaning. */
  const converted = (node, name) => {
    const { initializer } = node
    const add = (key, value) => {
      if (value === undefined) general(file, 'configuração', name + ': exporte ' + key + ' em _routes.server.ts.')
      else text += 'export const ' + key + ' = ' + (typeof value === 'string' ? value : json(value)) + '\n'
      return true
    }
    // tools/next-pages.mjs writes it.
    if (name === 'i18n') return true
    if (name === 'cacheMaxMemorySize' || name === 'expireTime') return add(name, number(initializer))
    if (name === 'productionBrowserSourceMaps') return initializer.kind === K.TrueKeyword ? add('browserSourceMaps', true) : true
    if (name === 'skipTrailingSlashRedirect') return initializer.kind === K.TrueKeyword ? add(name, true) : true
    if (name === 'htmlLimitedBots') return add(name, initializer.kind === K.RegularExpressionLiteral ? initializer.getText() : undefined)
    if (name === 'cacheComponents' || name === 'partialPrefetching') return initializer.kind === K.TrueKeyword ? add(name, true) : true
    const top = !ts.isPropertyAssignment(node.parent.parent)
    if (name === 'crossOrigin' && top) {
      const value = literal(initializer)
      return add(name, typeof value === 'string' ? quote(value) : undefined)
    }
    if (name === 'sri' && !top) {
      const chosen = objectOf(initializer)?.properties.find((prop) => prop.name?.getText() === 'algorithm')?.initializer
      const algorithm = chosen && literal(chosen)
      return add(name, /^sha(256|384|512)$/.test(algorithm) ? `{ algorithm: '${algorithm}' }` : undefined)
    }
    if (/^imgOpt(Concurrency|OperationCache|SequentialRead|MaxInputPixels|TimeoutInSeconds)$/.test(name) && !top) {
      const { parent: inside } = node
      const { parent: root } = inside.parent
      const engine = ts.isObjectLiteralExpression(root) && imageEngine(root)
      // The first of them writes all, when the project has no images.
      const first = inside.properties.find((prop) => /^imgOpt(?!Mozjpeg|SafeMode)/.test(prop.name?.getText()))
      if (!engine || first !== node || root.properties.some((prop) => prop.name?.getText() === 'images')) return true
      return add('images', '{ sharp: ' + engine + ' }')
    }
    if (name === 'images' && top && ts.isObjectLiteralExpression(initializer)) {
      const parts = []
      const widths = []
      const say = (key, text) => general(file, 'configuração', 'images.' + key + ': ' + text)
      /** An object of remotePatterns or localPatterns, or new URL(). */
      const pattern = (item) => {
        if (ts.isNewExpression(item) && item.expression.getText() === 'URL' && item.arguments?.length === 1) return literal(item.arguments[0])
        if (!ts.isObjectLiteralExpression(item)) return
        const own = Object.fromEntries(item.properties.map((prop) => [prop.name?.getText(), ts.isPropertyAssignment(prop) ? literal(prop.initializer) : undefined]))
        if (Object.values(own).includes(undefined)) return
        const { protocol = 'https', hostname, port, pathname = '/', search } = own
        return (hostname ? protocol.replace(':', '') + '://' + hostname + (port ? ':' + port : '') : '') + pathname + (search ?? '')
      }
      for (const prop of initializer.properties) {
        const key = prop.name?.getText()
        const value = ts.isPropertyAssignment(prop) ? prop.initializer : undefined
        const plain = value && (literal(value) ?? number(value))
        const list = value && ts.isArrayLiteralExpression(value) ? value.elements : undefined
        const same = { minimumCacheTTL: 'maxAge', maximumRedirects: 'maxRedirects', maximumResponseBody: 'maxBytes', maximumDiskCacheSize: 'maxDiskBytes', dangerouslyAllowSVG: 'allowSVG', dangerouslyAllowLocalIP: 'allowLocalIP', unoptimized: 'unoptimized', formats: 'formats' }[key]
        if (key === 'remotePatterns' || key === 'domains') {
          const found = list?.map((item) => (key === 'domains' ? (literal(item) ? 'https://' + literal(item) + '/' : undefined) : pattern(item)))
          if (!found || found.includes(undefined)) say(key, 'escreva os endereços em images.remote, em _routes.server.ts.')
          else if (found.length) parts.push(['remote', found])
        } else if (key === 'localPatterns') say(key, 'arquivos de public/ não precisam dela. Para imagens feitas por um handler, use images.local.')
        else if (key === 'loaderFile') say(key, 'escreva a função em src/image-loader.ts, como exportação padrão.')
        else if (key === 'loader') continue
        else if (same && plain !== undefined) parts.push([same, plain])
        else if (['deviceSizes', 'imageSizes', 'qualities'].includes(key) && list?.length && list.every((item) => number(item) !== undefined)) {
          if (key === 'qualities') parts.push([key, list.map(number)])
          else widths.push(...list.map(number))
        } else say(key, 'confira images em _routes.server.ts.')
      }
      const engine = imageEngine(node.parent)
      if (engine) parts.push(['sharp', engine])
      if (widths.length) parts.push(['widths', [...new Set(widths)].sort((a, b) => a - b)])
      const merged = {}
      for (const [key, value] of parts) merged[key] = key === 'remote' ? [...(merged.remote ?? []), ...value] : value
      return parts.length ? add(name, '{ ' + Object.entries(merged).map(([key, value]) => key + ': ' + (key === 'sharp' ? value : json(value))).join(', ') + ' }') : true
    }
    if (name === 'cacheLife' && ts.isObjectLiteralExpression(initializer)) {
      const lines = initializer.properties.map((prop) => {
        const time = ts.isPropertyAssignment(prop) && periodOf(prop.initializer)
        return time && `${prop.name.getText()}: { revalidate: ${time.revalidate}, stale: ${time.stale} }`
      })
      return add(name, lines.includes(false) || lines.includes(undefined) ? undefined : '{ ' + lines.join(', ') + ' }')
    }
    // The other value of these options is the default of both.
    for (const [option, plain] of [['generateEtags', true], ['reactStrictMode', true], ['compress', true]])
      if (name === option && top) return literal(initializer) === plain ? true : add(name, literal(initializer))
    if (name === 'agentRules' && top) {
      if (literal(initializer) === false) options.agentRules = false
      return true
    }
    if (name === 'outputHashSalt' || name === 'serverExternalPackages') {
      const [to, value] = [name === 'outputHashSalt' ? 'hashSalt' : 'external', literal(initializer)]
      if (value === undefined) general(file, 'configuração', name + ': escreva o valor em "tessurix.' + to + '", no package.json.')
      else options[to] = value
      return true
    }
    if (name === 'reactCompiler' && top) {
      if (literal(initializer) === true) options.reactCompiler = true
      else if (literal(initializer) !== false) general(file, 'configuração', 'reactCompiler: escreva as opções em "tessurix.reactCompiler", no package.json.')
      return true
    }
    if (name === 'typescript' && top && ts.isObjectLiteralExpression(initializer)) {
      for (const prop of initializer.properties) {
        const [key, value] = [prop.name?.getText(), ts.isPropertyAssignment(prop) ? literal(prop.initializer) : undefined]
        if (key === 'ignoreBuildErrors' && value === false) continue
        if (key === 'ignoreBuildErrors' && value) options.typescript = { ...options.typescript, ignoreBuildErrors: true }
        else general(file, 'configuração', 'typescript.' + key + ': confira o tsconfig do destino e use "tessurix.typescript", no package.json.')
      }
      return true
    }
    if (top && compilerRule(name, initializer, options, (text) => general(file, 'configuração', text))) return true
    if (manual[name] && top) {
      if (ts.isPropertyAssignment(node) && ts.isObjectLiteralExpression(node.initializer) && !node.initializer.properties.length) return true
      if (!seen.has(name)) general(file, 'configuração', name + ': ' + manual[name])
      return true
    }
    if (name === 'viewTransition') return initializer.kind === K.TrueKeyword ? add('viewTransitions', true) : true
    if (name === 'allowedOrigins') {
      const list = literal(initializer)
      return add(name, Array.isArray(list) ? list.map((item) => (/^https?:/.test(item) ? item : 'https://' + item)) : undefined)
    }
    if (name === 'staleTimes' && ts.isObjectLiteralExpression(initializer)) {
      const pairs = initializer.properties.map((prop) => [prop.name?.getText(), ts.isPropertyAssignment(prop) ? number(prop.initializer) : undefined])
      return add(name, pairs.some(([key, value]) => !key || value === undefined) ? undefined : '{ ' + pairs.map(([key, value]) => key + ': ' + value).join(', ') + ' }')
    }
    if (name === 'allowedDevOrigins') {
      devHosts = literal(initializer)
      if (!Array.isArray(devHosts)) {
        devHosts = undefined
        general(file, 'configuração', 'allowedDevOrigins: escreva os nomes em "tessurix.devHosts", no package.json.')
      }
      return true
    }
    if (name === 'distDir') {
      const value = literal(initializer)
      if (value === '.next') return true
      if (typeof value === 'string' && !/^(\.{0,2}(\/|$)|\/|(src|public|node_modules|ssr|tools|dist)(\/|$))/.test(value)) distDir = value
      else general(file, 'configuração', 'distDir: escolha uma pasta do projeto em "tessurix.distDir", no package.json.')
      return true
    }
    if (name === 'devIndicators') {
      if (initializer.kind === K.FalseKeyword) return add(name, false)
      const position = /position:\s*['"]((?:top|bottom)-(?:left|right))['"]/.exec(initializer.getText())?.[1]
      return position ? add(name, `{ position: '${position}' }`) : true
    }
    if (name === 'logging') {
      if (initializer.kind === K.FalseKeyword) return true
      if (!ts.isObjectLiteralExpression(initializer)) return add(name)
      const parts = []
      for (const prop of initializer.properties) {
        const value = ts.isPropertyAssignment(prop) ? prop.initializer : undefined
        const key = prop.name?.getText()
        const plain = value && literal(value)
        if (key === 'fetches' && value) parts.push('fetches: true')
        else if (key === 'browserToTerminal' && plain !== undefined) parts.push('browser: ' + json(plain))
        else if (key === 'incomingRequests' && value && (plain !== undefined || /^\{\s*ignore:\s*\[(\s*\/.+\/[a-z]*\s*,?)*\s*\]\s*,?\s*\}$/.test(value.getText()))) parts.push('requests: ' + value.getText())
        else general(file, 'configuração', 'logging.' + key + ' sem equivalente direto.')
      }
      return parts.length ? add(name, '{ ' + parts.join(', ') + ' }') : true
    }
  }
  visit(source, (node) => {
    if (!(ts.isMethodDeclaration(node) || ts.isPropertyAssignment(node)) || !ts.isIdentifier(node.name)) return
    const name = node.name.text
    if (name === 'basePath' && ts.isPropertyAssignment(node) && ts.isStringLiteralLike(node.initializer)) {
      const value = node.initializer.text
      if (value && !prefix) {
        prefix = value
        text += 'export const basePath = ' + JSON.stringify(value).replaceAll('"', "'") + '\n'
      }
      return
    }
    if (name === 'trailingSlash' && ts.isPropertyAssignment(node)) {
      if (node.initializer.kind === K.TrueKeyword) text += 'export const trailingSlash = true\n'
      return
    }
    if (name === 'assetPrefix' && ts.isPropertyAssignment(node)) {
      if (ts.isStringLiteralLike(node.initializer) && /^https?:/.test(node.initializer.text)) text += 'export const assetPrefix = ' + quote(node.initializer.text.replace(/\/$/, '')) + '\n'
      else general(file, 'configuração', 'assetPrefix: exporte o endereço completo em _routes.server.ts.')
      return
    }
    if (name === 'sassOptions' && ts.isPropertyAssignment(node) && ts.isObjectLiteralExpression(node.initializer)) {
      sass = {}
      for (const prop of node.initializer.properties) {
        const value = ts.isPropertyAssignment(prop) ? literal(prop.initializer) : undefined
        const key = { includePaths: 'loadPaths', prependData: 'additionalData' }[prop.name?.getText()] ?? prop.name?.getText()
        if (value === undefined) general(file, 'configuração', 'sassOptions.' + key + ': escreva o valor em "tessurix.sass", no package.json.')
        // The files went to src/.
        else sass[key] = key === 'loadPaths' ? [value].flat().map((path) => (/node_modules/.test(path) ? path : posix.join('src', path.replace(/^(\.\/)?(src\/)?/, '')))) : value
      }
      return
    }
    if (ts.isPropertyAssignment(node) && converted(node, name)) return
    if (!['redirects', 'rewrites', 'headers'].includes(name)) return
    const run = ts.isMethodDeclaration(node) ? node : node.initializer
    if (!ts.isMethodDeclaration(node) && !ts.isArrowFunction(run) && !ts.isFunctionExpression(run)) return
    const own = new Set()
    visit(run.body, (inner) => {
      if (ts.isVariableDeclaration(inner) && ts.isIdentifier(inner.name)) own.add(inner.name.text)
    })
    if (!bring(run.body, own)) return void general(file, 'configuração', name + ' usa outros valores do arquivo. Copie a função para _routes.server.ts: a sintaxe é a mesma.')
    const body = run.body.getText()
    text += 'export const ' + name + ' = async () => ' + body + '\n'
    if (/locale:\s*false|:\/\/[^'"`/]*:\w/.test(body)) general(file, 'conferir', name + ' foi copiado para _routes.server.ts. locale e destinos com partes variáveis no domínio não são aceitos.')
  })
  return { text, base: prefix, sass, devHosts, distDir, options }
}

export function reportText({ review, counts }) {
  const groups = new Map()
  for (const item of review) groups.set(item.file, [...(groups.get(item.file) ?? []), item])
  return `# Migração do Next.js

${counts.source} arquivos lidos, ${counts.clean} convertidos sem pendência. ${review.length} itens para conferir.

A conversão não garante o mesmo comportamento. Rode \`tessurix build\` e teste cada página.

${[...groups].map(([file, items]) => `## ${file}\n\n${items.map((i) => `- [ ] ${i.line ? 'linha ' + i.line + ', ' : ''}**${i.kind}**: ${i.text}`).join('\n')}\n`).join('\n')}`
}

/** JSX calls h: a variable with this name, as in names.map((h) => <th>{h}</th>), gets another one. */
function freeFactory(text, path) {
  if (!/\bh\b[^\n]*from '@tessurix\/runtime'/.test(text)) return text
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const names = new Set()
  const scopes = []
  const visit = (node, run) => {
    run(node)
    ts.forEachChild(node, (child) => visit(child, run))
  }
  visit(source, (node) => {
    if (!ts.isIdentifier(node)) return
    names.add(node.text)
    if (node.text !== 'h') return
    let up = node.parent
    if (!((ts.isBindingElement(up) || ts.isVariableDeclaration(up) || ts.isParameter(up) || ts.isFunctionDeclaration(up)) && up.name === node)) return
    while (ts.isBindingElement(up) || ts.isObjectBindingPattern(up) || ts.isArrayBindingPattern(up)) up = up.parent
    // The whole function, for a parameter, or the block of a const.
    let scope = up.parent
    if (!ts.isParameter(up)) while (!ts.isBlock(scope) && !ts.isSourceFile(scope) && !ts.isForStatement(scope) && !ts.isForOfStatement(scope) && !ts.isForInStatement(scope) && !ts.isCaseBlock(scope)) scope = scope.parent
    scopes.push(scope)
  })
  if (!scopes.length) return text
  let free = 'item'
  while (names.has(free)) free = '_' + free
  const edits = new Map()
  for (const scope of scopes)
    visit(scope, (node) => {
      if (!ts.isIdentifier(node) || node.text !== 'h') return
      const up = node.parent
      if (ts.isImportSpecifier(up) || ts.isExportSpecifier(up) || ts.isJsxAttribute(up) || ts.isQualifiedName(up)) return
      if ((ts.isPropertyAccessExpression(up) || ts.isPropertyAssignment(up) || ts.isPropertySignature(up) || ts.isMethodDeclaration(up)) && up.name === node) return
      if (ts.isBindingElement(up) && up.propertyName === node) return
      const short = ts.isShorthandPropertyAssignment(up) || (ts.isBindingElement(up) && !up.propertyName && ts.isObjectBindingPattern(up.parent))
      edits.set(node.getStart(), (short ? 'h: ' : '') + free)
    })
  return [...edits].sort((a, b) => b[0] - a[0]).reduce((now, [at, name]) => now.slice(0, at) + name + now.slice(at + 1), text)
}
/** Scripts of packages that the project already allowed to run on installation. */
function allowBuilds(from, pkg, to) {
  const place = join(to, 'pnpm-workspace.yaml')
  const block = (text) => /^allowBuilds:[^\n]*\n((?:[ \t]+[^\n]*(?:\n|$)|[ \t]*\n)*)/m.exec(text)
  const lines = (text) => [...(block(text)?.[1] ?? '').matchAll(/^[ \t]+(['"]?)([^'"\n]+?)\1:[ \t]*(true|false)\b/gm)].map(([, , name, value]) => [name, value])
  const old = existsSync(join(from, 'pnpm-workspace.yaml')) ? readFileSync(join(from, 'pnpm-workspace.yaml'), 'utf8') : ''
  const own = existsSync(place) ? readFileSync(place, 'utf8') : ''
  const listed = /^onlyBuiltDependencies:[^\n]*\n((?:[ \t]*-[^\n]*(?:\n|$))*)/m.exec(old)?.[1] ?? ''
  const wanted = new Map([
    ...[...(pkg.pnpm?.onlyBuiltDependencies ?? []), ...[...listed.matchAll(/^[ \t]*-[ \t]*['"]?([^'"\n]+?)['"]?[ \t]*$/gm)].map(([, name]) => name)].map((name) => [name, 'true']),
    ...lines(old),
  ])
  const have = new Set(lines(own).map(([name]) => name))
  const add = [...wanted].filter(([name]) => !have.has(name)).map(([name, value]) => `  '${name}': ${value}\n`).join('')
  if (!add) return
  const found = block(own)
  const end = found && found.index + found[0].trimEnd().length
  writeFileSync(place, found ? own.slice(0, end) + '\n' + add + own.slice(end).replace(/^\n/, '') : own + (own && !own.endsWith('\n') ? '\n' : '') + 'allowBuilds:\n' + add)
}
const starter = (path) => existsSync(path) && readFileSync(path, 'utf8').includes('<h1>Meu projeto</h1>')
export function writeMigration(root, target, { force = false } = {}) {
  const dest = resolve(target)
  const file = join(dest, 'package.json')
  const pkg = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const version = pkg.dependencies?.['@tessurix/runtime']
  if (!version) throw Error('Crie o destino com create-tessurix antes de migrar: ' + dest)
  const result = convertNext(root, dest)
  if (dest === result.base || !relative(result.base, dest).startsWith('..')) throw Error('O destino deve ficar fora do projeto Next.js')
  const isNew = starter(join(dest, 'src/pages/index.tsx'))
  const taken = [...result.output.keys(), ...result.copies.keys()].filter((path) => existsSync(join(dest, path)) && !(isNew && path === 'src/style.css'))
  if (taken.length && !force) throw Error('Estes arquivos já existem no destino. Use --force para substituí-los:\n' + taken.join('\n'))
  if (isNew) rmSync(join(dest, 'src/pages/index.tsx'))
  const place = (path) => {
    mkdirSync(dirname(join(dest, path)), { recursive: true })
    return join(dest, path)
  }
  for (const [path, text] of result.output) writeFileSync(place(path), text)
  if (existsSync(join(result.base, 'public'))) cpSync(join(result.base, 'public'), join(dest, 'public'), { recursive: true, force })
  for (const [path, from] of result.copies) copyFileSync(from, place(path))
  for (const path of result.data) if (!result.output.has(path)) cpSync(join(result.base, path), place(path), { recursive: statSync(join(result.base, path)).isDirectory(), force: true })
  for (const name of ['.env.example', '.env.local.example'])
    if (existsSync(join(result.base, name)) && (force || !existsSync(join(dest, name)))) writeFileSync(place(name), readFileSync(join(result.base, name), 'utf8').replaceAll('NEXT_PUBLIC_', 'PUBLIC_'))
  pkg.dependencies = { ...result.dependencies, ...pkg.dependencies }
  pkg.devDependencies = { ...result.devDependencies, ...pkg.devDependencies }
  if (result.react) {
    Object.assign(pkg.dependencies, { react: '^19.0.0', 'react-dom': '^19.0.0' })
    pkg.dependencies['@tessurix/react'] ??= version
    Object.assign(pkg.devDependencies, { '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0' })
  }
  if (result.icons) pkg.dependencies['@tessurix/icons'] ??= version
  if (result.options.reactCompiler) Object.assign(pkg.devDependencies, { 'babel-plugin-react-compiler': '^1.0.0', '@babel/core': '^7.29.0' })
  Object.assign(pkg, result.configs)
  if (result.mdx) pkg.devDependencies['@mdx-js/mdx'] = '^3.1.1'
  if (result.yaml) pkg.devDependencies.yaml ??= '^2.8.0'
  if (result.devHosts) pkg.tessurix = { ...pkg.tessurix, devHosts: result.devHosts }
  if (result.distDir) pkg.tessurix = { ...pkg.tessurix, distDir: result.distDir }
  if (Object.keys(result.options).length) pkg.tessurix = { ...pkg.tessurix, ...result.options }
  if (result.sass) pkg.tessurix = { ...pkg.tessurix, sass: { ...result.sass, ...pkg.tessurix?.sass } }
  if (result.docs) pkg.tessurix = { ...pkg.tessurix, mdx: { ...pkg.tessurix?.mdx, ...result.docs } }
  if (result.markdown) pkg.tessurix = { ...pkg.tessurix, mdx: { ...pkg.tessurix?.mdx, md: true } }
  pkg.scripts = { ...result.scripts, ...pkg.scripts, ...(result.scripts.test && { test: result.scripts.test }) }
  if (result.prisma) pkg.scripts = { ...pkg.scripts, postinstall: pkg.scripts?.postinstall ?? 'prisma generate' }
  if (result.generate) pkg.tessurix = { ...pkg.tessurix, generate: result.generate }
  if (result.ignored) {
    const ignore = existsSync(join(dest, '.gitignore')) ? readFileSync(join(dest, '.gitignore'), 'utf8') : ''
    if (!ignore.split('\n').includes(result.ignored + '/')) writeFileSync(join(dest, '.gitignore'), ignore + (ignore && !ignore.endsWith('\n') ? '\n' : '') + result.ignored + '/\n')
  }
  if (result.data.length) pkg.tessurix = { ...pkg.tessurix, files: [...new Set([...(pkg.tessurix?.files ?? []), ...result.data])] }
  writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n')
  // The options that Next.js projects do not use by default.
  const types = join(dest, 'tsconfig.json')
  const options = JSON.parse(readFileSync(types, 'utf8'))
  Object.assign(options.compilerOptions, { noUncheckedIndexedAccess: false, exactOptionalPropertyTypes: false, noImplicitOverride: false, esModuleInterop: true, resolveJsonModule: true, skipLibCheck: true, noEmit: true, allowImportingTsExtensions: true, ...typeOptions(result.base) })
  writeFileSync(types, JSON.stringify(options, null, 2) + '\n')
  allowBuilds(result.base, JSON.parse(readFileSync(join(result.base, 'package.json'), 'utf8')), dest)
  writeFileSync(join(dest, 'MIGRACAO-NEXT.md'), reportText(result))
  return result
}
