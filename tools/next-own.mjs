// Packages that Tessurix replaces with its own code. The names are the same, so only the import changes.
import ts from 'typescript'

const classes = '@tessurix/runtime/classes'
const theme = '@tessurix/react/theme'
const store = '@tessurix/react/store'
const search = '@tessurix/react/search'
/** The same names, in another place. */
const same = (place, names) => Object.fromEntries(names.split(' ').map((name) => [name, [place]]))
const parsers = 'createLoader createMultiParser createParser createSerializer debounce defaultRateLimit GenericParser GenericParserBuilder inferParserType LimitUrlUpdates MultiParser MultiParserBuilder Nullable Options ParserMap parseAsArrayOf parseAsBoolean parseAsFloat parseAsHex parseAsIndex parseAsInteger parseAsIsoDate parseAsIsoDateTime parseAsJson parseAsNativeArrayOf parseAsNumberLiteral parseAsString parseAsStringEnum parseAsStringLiteral parseAsTimestamp SearchParams SingleParser SingleParserBuilder throttle UrlKeys'
const adapter = { NuqsAdapter: [search, 'SearchProvider'] }
/** package → where each name is now. A name that is not here keeps the package in the whole project. */
const own = {
  clsx: { default: [classes, 'clsx'], clsx: [classes], ClassValue: [classes], ClassArray: [classes], ClassDictionary: [classes] },
  'class-variance-authority': { cva: [classes], cx: [classes], VariantProps: [classes] },
  'next-themes': { ThemeProvider: [theme], useTheme: [theme], ThemeProviderProps: [theme], UseThemeProps: [theme], Attribute: [theme] },
  'next-themes/dist/types': { ThemeProviderProps: [theme], UseThemeProps: [theme], Attribute: [theme] },
  zustand: same(store, 'create createStore useStore StateCreator StoreApi UseBoundStore ExtractState'),
  'zustand/react': same(store, 'create useStore UseBoundStore'),
  'zustand/vanilla': same(store, 'createStore StateCreator StoreApi ExtractState'),
  'zustand/middleware': same(store, 'persist createJSONStorage devtools subscribeWithSelector combine redux PersistOptions PersistStorage StateStorage StorageValue DevtoolsOptions'),
  'zustand/shallow': same(store, 'shallow useShallow'),
  'zustand/vanilla/shallow': same(store, 'shallow'),
  'zustand/react/shallow': same(store, 'useShallow'),
  nuqs: same(search, parsers + ' useQueryState useQueryStates UseQueryStateReturn UseQueryStatesReturn'),
  'nuqs/server': same('@tessurix/runtime/search', parsers + ' createSearchParamsCache'),
  'nuqs/adapters/next': adapter,
  'nuqs/adapters/next/app': adapter,
  'nuqs/adapters/next/pages': adapter,
  'nextjs-toploader': { default: ['@tessurix/react/progress', 'ProgressBar'], NextTopLoaderProps: ['@tessurix/react/progress', 'ProgressBarProps'] },
  'nextjs-toploader/app': { useRouter: ['@tessurix/react/navigation'] },
}
const packageOf = (spec) => /^(@[^/]+\/)?[^/]*/.exec(spec)[0]
const known = new Set(Object.keys(own).map(packageOf))

/** Changes the imports in the converted files. Returns the packages that nothing uses any more. */
export function ownPackages(output) {
  const files = []
  const kept = new Set()
  const seen = new Set()
  for (const [path, text] of output) {
    if (typeof text !== 'string' || !/\.tsx?$/.test(path) || ![...known, 'TopLoader'].some((name) => text.includes(name))) continue
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const changes = []
    ;(function visit(node) {
      const spec = (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier ? node.moduleSpecifier.text : undefined
      if (spec && known.has(packageOf(spec))) {
        const name = packageOf(spec)
        seen.add(name)
        const lines = linesOf(node, own[spec])
        if (lines) changes.push({ name, start: node.getStart(), end: node.end, line: lines.join('\n') })
        else kept.add(name)
        return
      }
      // import('clsx'), require('clsx'), and types such as import('clsx').ClassValue.
      if (ts.isStringLiteralLike(node) && node.text && known.has(packageOf(node.text))) {
        const { parent } = node
        if (ts.isLiteralTypeNode(parent) ? ts.isImportTypeNode(parent.parent) : ts.isCallExpression(parent) && /^(import|require)$/.test(parent.expression.getText())) kept.add(packageOf(node.text))
      }
      // The own bar has no HTML of the project inside.
      if (ts.isJsxAttribute(node) && node.name.getText() === 'template' && /TopLoader$/.test(node.parent.parent.tagName.getText())) kept.add('nextjs-toploader')
      ts.forEachChild(node, visit)
    })(source)
    files.push({ path, text, changes })
  }
  for (const { path, text, changes } of files) {
    let next = text
    for (const { name, start, end, line } of changes.sort((a, b) => b.start - a.start)) if (!kept.has(name)) next = next.slice(0, start) + line + next.slice(end)
    if (next !== text) output.set(path, next)
  }
  return new Set([...seen].filter((name) => !kept.has(name)))
}
/** The new lines of an import, or nothing when a name of it has no equivalent. */
function linesOf(node, table) {
  const places = new Map()
  const add = (from, local, type) => {
    const found = table?.[from]
    if (!found) return false
    const name = found[1] ?? from
    const key = (type ? 'type ' : '') + found[0]
    places.set(key, [...(places.get(key) ?? []), name === local ? name : name + ' as ' + local])
    return true
  }
  if (ts.isExportDeclaration(node)) {
    if (!node.exportClause || !ts.isNamedExports(node.exportClause)) return
    for (const el of node.exportClause.elements) if (!add((el.propertyName ?? el.name).text, el.name.text, node.isTypeOnly || el.isTypeOnly)) return
    return [...places].map(([key, names]) => `export ${key.startsWith('type ') ? 'type ' : ''}{ ${names.join(', ')} } from '${key.replace('type ', '')}'`)
  }
  const { importClause: clause } = node
  if (!clause || (clause.namedBindings && !ts.isNamedImports(clause.namedBindings))) return
  if (clause.name && !add('default', clause.name.text, clause.isTypeOnly)) return
  for (const el of clause.namedBindings?.elements ?? []) if (!add((el.propertyName ?? el.name).text, el.name.text, clause.isTypeOnly || el.isTypeOnly)) return
  return [...places].map(([key, names]) => `import ${key.startsWith('type ') ? 'type ' : ''}{ ${names.join(', ')} } from '${key.replace('type ', '')}'`)
}
