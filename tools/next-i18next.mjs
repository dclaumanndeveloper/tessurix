// migrate-next: next-i18next. Its package has two versions of useT() and <I18nProvider>, and Next.js gives the one of the server to the pages.
import { existsSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { makeAsync } from './next-rules.mjs'
import { ts, walk } from './next-source.mjs'

const isPackage = (spec) => /^next-i18next\/(client|icu|mf2)$/.test(spec)
const nameOf = (el) => (el.propertyName ?? el.name).text
export const i18nextFile = 'src/i18next.server.tsx'

const parts = {
  useT: `type Names = FlatNamespace | readonly [FlatNamespace?, ...FlatNamespace[]] | undefined
/** useT() de um componente do servidor. O idioma é o da visita. */
export async function readT<const Ns extends Names = undefined, Prefix extends KeyPrefix<FallbackNs<Ns>> = undefined>(ns?: Ns, options: UseTranslationOptions<Prefix> = {}) {
  const names = ns as string | string[] | undefined
  const { t, i18n: shared, lng } = await getT(names, { ...(options.lng && { lng: options.lng }), ...(options.keyPrefix && { keyPrefix: options.keyPrefix as string }) })
  const i18n = shared.cloneInstance({ lng, initAsync: false })
  return Object.assign([t, i18n, true], { t, i18n, ready: true }) as unknown as UseTranslationResponse<FallbackNs<Ns>, Prefix>
}`,
  I18nProvider: `type Options = Partial<Parameters<typeof Provider>[0]>
/** <I18nProvider> sem language: o idioma, os textos e as opções são os da visita. */
export async function I18nProvider({ children, ...props }: Omit<Options, 'children'> & { children?: Child }) {
  const { i18n, lng } = await getT()
  const { supportedLngs, defaultNS, fallbackLng, ns, localePath, localeStructure, localeExtension } = (globalThis as unknown as Record<symbol, { state: { config: I18nConfig } }>)[Symbol.for('next-i18next.server')]!.state.config
  const languages = [...new Set([lng, ...i18n.services.languageUtils.toResolveHierarchy(lng)])]
  const options = { supportedLngs, defaultNS, fallbackLng, localePath, localeStructure, localeExtension } as Options
  return <Provider {...options} language={lng} resources={getResources(i18n, ns, languages)} {...props}>{children}</Provider>
}`,
}
/** Names of an import that a page receives from src/i18next.server.tsx, and the ones that always run in the browser. */
export function i18nextNames(spec, values, { server, views, source }) {
  if (!server || !isPackage(spec)) return
  const bare = new Set()
  walk(source, (node) => {
    if (ts.isJsxOpeningLikeElement(node) && !node.attributes.properties.some((prop) => ts.isJsxSpreadAttribute(prop) || prop.name.getText() === 'language')) bare.add(node.tagName.getText())
  })
  const providers = values.filter((el) => views && nameOf(el) === 'I18nProvider')
  return { hooks: values.filter((el) => nameOf(el) === 'useT'), filled: providers.filter((el) => bare.has(el.name.text)), islands: providers.filter((el) => !bare.has(el.name.text)) }
}
/** The text of src/i18next.server.tsx. used: name -> the module of the island of the provider. */
export function i18nextText(used) {
  const hook = used.has('useT')
  const provider = used.get('I18nProvider')
  return `import { getT${provider ? ', getResources' : ''} } from 'next-i18next/server'
${provider ? `import { h, type Child } from '@tessurix/runtime'
import type { I18nConfig } from 'next-i18next'
import Provider from '${provider}'
` : ''}${hook ? `import type { FlatNamespace, KeyPrefix } from 'i18next'
import type { FallbackNs, UseTranslationOptions, UseTranslationResponse } from 'react-i18next'
` : ''}
${Object.keys(parts).filter((name) => used.has(name)).map((name) => parts[name]).join('\n\n')}
`
}
/** const { t } = useT('home') -> const { t } = await readT('home') */
export function i18nextRules({ file, edit, report }) {
  const names = new Set()
  for (const { node, spec } of file.imports) {
    const list = isPackage(spec) && node.importClause?.namedBindings
    if (list && ts.isNamedImports(list)) for (const el of list.elements) if (nameOf(el) === 'useT') names.add(el.name.text)
  }
  if (!names.size) return
  walk(file.source, (node) => {
    if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression) || !names.has(node.expression.text)) return
    let fn = node.parent
    while (fn && !ts.isFunctionDeclaration(fn) && !ts.isArrowFunction(fn) && !ts.isFunctionExpression(fn)) fn = fn.parent
    const name = fn && (fn.name?.getText() ?? (ts.isVariableDeclaration(fn.parent) ? fn.parent.name.getText() : ''))
    if (!fn || /^use[A-Z]/.test(name)) return report(node, 'idioma', 'useT() no servidor passou a ser await readT(), de ' + i18nextFile + '. Chame-o no componente.')
    const bare = ts.isVariableDeclaration(node.parent)
    edit.add(node.getStart(), node.expression.end, (bare ? '' : '(') + 'await readT')
    if (!bare) edit.add(node.end, node.end, ')')
    makeAsync(file, edit, fn)
  })
}
/**
 * The configuration that serverSideTranslations() opens while the site runs, as a module. undefined: the project has none.
 * Returns { name, text, files }: files are the folders with the texts.
 */
export function i18nextConfig(base, report) {
  const name = 'next-i18next.config.js'
  const path = ['js', 'cjs', 'mjs', 'ts'].map((ext) => join(base, 'next-i18next.config.' + ext)).find((path) => existsSync(path))
  if (!path) return
  const code = readFileSync(path, 'utf8')
  const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const swaps = []
  const heads = new Map()
  const folder = /\blocalePath\b/.test(code) ? /['"`]\.?\/?(public\/[\w./-]*\w)['"`]/.exec(code)?.[1] : 'public/locales'
  walk(source, (node) => {
    if (ts.isBinaryExpression(node) && node.left.getText() === 'module.exports' && ts.isExpressionStatement(node.parent)) swaps.push([node.getStart(), node.right.getStart(), 'export default '])
    // require('path').resolve('./public/locales')
    if (!ts.isCallExpression(node) || node.expression.getText() !== 'require' || !node.arguments[0] || !ts.isStringLiteralLike(node.arguments[0])) return
    const spec = node.arguments[0].text
    const word = spec.replace(/^node:/, '').replace(/^\W+|\.\w+$/g, '').replace(/\W+(\w)?/g, (_, letter) => letter?.toUpperCase() ?? '')
    const own = ts.isVariableDeclaration(node.parent) && node.parent.parent.declarations.length === 1 ? node.parent : undefined
    if (own) swaps.push([own.parent.getStart(), own.parent.end, `import ${own.name.getText().replace(/(\w+):\s*/g, '$1 as ')} from '${spec}'`])
    else {
      heads.set(spec, word)
      swaps.push([node.getStart(), node.end, word])
    }
    if (spec.startsWith('.')) report('next-i18next.config.js importa ' + spec + '. Copie esse arquivo e escreva-o em "tessurix.files", no package.json.')
  })
  let text = code
  for (const [from, to, put] of swaps.toSorted((a, b) => b[0] - a[0])) text = text.slice(0, from) + put + text.slice(to)
  if (extname(path) === '.ts') text = ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } }).outputText
  const lines = [...heads].map(([spec, word]) => `import ${word} from '${spec}'\n`).join('')
  return { name, text: lines + text, files: [name, ...(folder && existsSync(join(base, folder)) ? [folder] : [])] }
}
