// .mdx and .md files become components. @mdx-js/mdx is installed only by the projects that use them.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { transform } from 'esbuild'
import { rehypeDocs, remarkDocs, remarkInclude, splitFrontmatter } from './mdx-docs.mjs'

let compiler
let docs
let ownValues
async function start() {
  const options = JSON.parse(await readFile('package.json', 'utf8')).tessurix?.mdx ?? {}
  docs = options.docs
  // A plugin of the project may read the values at the start of the text.
  ownValues = (options.remarkPlugins ?? []).some((item) => /frontmatter/.test([item].flat()[0]))
  const plugins = (list = []) =>
    Promise.all(
      list.map(async (item) => {
        const [name, ...rest] = [item].flat()
        return [(await import(name)).default, ...rest]
      }),
    )
  let compile
  let createProcessor
  try {
    ;({ compile, createProcessor } = await import('@mdx-js/mdx'))
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
    throw Error('Arquivos .mdx e .md precisam do pacote @mdx-js/mdx. Execute: pnpm add -D @mdx-js/mdx')
  }
  const [remarkPlugins, rehypePlugins] = await Promise.all([plugins(options.remarkPlugins), plugins(options.rehypePlugins)])
  /** found: what the text has for a documentation. */
  return (value, format, react, found) =>
    compile(value, {
      format,
      remarkPlugins: found ? [[remarkInclude, found, (text) => createProcessor({ format, remarkPlugins }).parse(text), process.env.TESSURIX_ROOT ?? process.cwd()], ...remarkPlugins, [remarkDocs, found]] : remarkPlugins,
      rehypePlugins: found ? [[rehypeDocs, { root: process.env.TESSURIX_ROOT ?? '.', ...(options.docs?.themes && { themes: options.docs.themes }) }], ...rehypePlugins] : rehypePlugins,
      ...(react ? { providerImportSource: 'tessurix:react-components' } : { jsx: true, elementAttributeNameCase: 'html', providerImportSource: 'tessurix:components' }),
    })
}
/** The name says who draws it, as in .client.tsx: texto.react.mdx is a component of React. */
const reactText = /\.react\.mdx?$/
/** read(path): called with the other files that the text includes. */
export async function mdxModule(path, read, pictures) {
  const react = reactText.test(path)
  compiler ??= start()
  const compile = await compiler
  let value = await readFile(path, 'utf8')
  const dist = resolve('dist') + sep
  const source = (path.startsWith(dist) ? 'src/' + path.slice(dist.length) : path.slice(resolve().length + 1)).replaceAll('\\', '/')
  let code
  const page = path.startsWith(resolve('dist/pages') + sep)
  const found = docs && !page ? { toc: [], structuredData: { headings: [], contents: [] }, files: [], pictures, drawn: new Map() } : undefined
  let data
  try {
    if (found && !ownValues) ({ text: value, data } = await splitFrontmatter(value, process.env.TESSURIX_ROOT ?? '.', source))
    code = String(await compile({ value, path: source, data: { txPath: resolve(process.env.TESSURIX_ROOT ?? '.', source) } }, path.endsWith('.md') ? 'md' : 'mdx', react, found))
  } catch (error) {
    const text = error.reason ?? error.message
    const start = error.place?.start ?? error.place ?? error
    const place = start.line ? start.line + ':' + start.column : /\((\d+:\d+)/.exec(text)?.[1]
    throw Error(source + (place ? ':' + place : '') + ' ' + text)
  }
  if (found) {
    for (const file of found.files) await read?.(file)
    // Values of the text win over the ones made here.
    for (const [name, item] of Object.entries({ frontmatter: data, toc: found.toc, structuredData: found.structuredData, source: [...found.drawn].reduce((text, [address, src]) => text.replaceAll('](' + address, () => '](' + src), value.trimStart()) }))
      if (!new RegExp('^export (?:const|let|var|function) ' + name + '\\b', 'm').test(code)) code += '\nexport const ' + name + ' = ' + JSON.stringify(item)
  }
  if (react) return code
  // The first comments ask for the JSX of React.
  code = code.replace(/^(\/\*@jsx[^*]*\*\/\s*)+/, '')
  const result = await transform(code, { loader: 'jsx', jsxFactory: '__mdx', jsxFragment: '__mdx.Fragment', sourcefile: source })
  return 'import {mdxElement as __mdx} from ' + JSON.stringify(resolve('ssr/mdx-element.mjs')) + '\n' + result.code
}
export function mdxComponents({ path }) {
  const file = 'dist/mdx-components' + (path === 'tessurix:react-components' ? '.react' : '') + '.js'
  return existsSync(file) ? { path: resolve(file) } : { path: 'none', namespace: 'tx-mdx' }
}
