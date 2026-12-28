// Packages with their own "use server" files, such as Clerk. The browser receives functions that ask the server, all at one address.
import { createHash } from 'node:crypto'
import ts from './build-typescript.mjs'

export const actionsPath = '/api/_tessurix'
const mark = 'tx-action.'
const marked = /^(?:\s|\/\/.*|\/\*[^*]*\*+(?:[^/*][^*]*\*+)*\/)*(['"])use server\1/

/** The names that a module exports, without the ones of export *. */
function names(text, path) {
  const list = []
  for (const node of ts.createSourceFile(path, text, ts.ScriptTarget.Latest).statements) {
    if (ts.isExportAssignment(node)) list.push('default')
    else if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) list.push(...node.exportClause.elements.map((item) => item.name.text))
    else if (node.modifiers?.some((item) => item.kind === ts.SyntaxKind.ExportKeyword)) {
      if (node.modifiers.some((item) => item.kind === ts.SyntaxKind.DefaultKeyword)) list.push('default')
      else if (ts.isVariableStatement(node)) list.push(...node.declarationList.declarations.map((item) => item.name.text))
      else if (node.name) list.push(node.name.text)
    }
  }
  return list
}
export class PackageActions {
  #files = new Map()
  /** What the browser receives in place of this file. undefined: it is not one of these files. */
  replace(path, text, notes) {
    if (!text.includes('use server') || !marked.test(text)) return
    const list = names(text, path)
    if (!list.length) throw Error('"use server" em CommonJS não funciona no navegador: ' + path)
    const id = createHash('sha256').update(path.split(/[\\/]node_modules[\\/]/).at(-1).replaceAll('\\', '/') + '\0' + text).digest('hex').slice(0, 24)
    this.keep(path, id)
    notes?.push([path, id, 'action'])
    return `import { serverAction } from '@tessurix/react/actions'\n${list.map((name, i) => `const f${i} = /* @__PURE__ */ serverAction('${actionsPath}', '${mark}${id}.${name}')\nexport { f${i} as ${name} }`).join('\n')}`
  }
  /** Also for a bundle that came from the cache. */
  keep(path, id) {
    this.#files.set(id, path)
    return true
  }
  /** The module that answers the functions that these browser files really have. undefined: there is none. */
  module(texts) {
    const used = new Set(texts.flatMap((text) => text.match(/\btx-action\.[0-9a-f]{24}\.[\w$]+/g) ?? []))
    if (!used.size) return
    const files = [...this.#files]
    return `import { actionHandler } from '@tessurix/react/actions-server'
${files.map(([, path], i) => `import * as f${i} from ${JSON.stringify(path)}`).join('\n')}
// As in Next.js, the package decides who may call each one.
export const POST = actionHandler({${files.flatMap(([id], i) => [...used].filter((name) => name.startsWith(mark + id + '.')).map((name) => `${JSON.stringify(name)}:f${i}[${JSON.stringify(name.slice(mark.length + 25))}]`))}}, { authorize: () => true })`
  }
}
