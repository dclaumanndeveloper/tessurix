// .mdx and .md files become components. @mdx-js/mdx is installed only by the projects that use them.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { transform } from 'esbuild'

let compiler
async function start() {
  const options = JSON.parse(await readFile('package.json', 'utf8')).tessurix?.mdx ?? {}
  const plugins = (list = []) =>
    Promise.all(
      list.map(async (item) => {
        const [name, ...rest] = [item].flat()
        return [(await import(name)).default, ...rest]
      }),
    )
  let compile
  try {
    ;({ compile } = await import('@mdx-js/mdx'))
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
    throw Error('Arquivos .mdx e .md precisam do pacote @mdx-js/mdx. Execute: pnpm add -D @mdx-js/mdx')
  }
  const [remarkPlugins, rehypePlugins] = await Promise.all([plugins(options.remarkPlugins), plugins(options.rehypePlugins)])
  return (value, format, react) =>
    compile(value, { format, remarkPlugins, rehypePlugins, ...(react ? { providerImportSource: 'tessurix:react-components' } : { jsx: true, elementAttributeNameCase: 'html', providerImportSource: 'tessurix:components' }) })
}
/** The name says who draws it, as in .client.tsx: texto.react.mdx is a component of React. */
const reactText = /\.react\.mdx?$/
export async function mdxModule(path) {
  const react = reactText.test(path)
  compiler ??= start()
  const compile = await compiler
  const value = await readFile(path, 'utf8')
  const dist = resolve('dist') + sep
  const source = (path.startsWith(dist) ? 'src/' + path.slice(dist.length) : path.slice(resolve().length + 1)).replaceAll('\\', '/')
  let code
  try {
    code = String(await compile({ value, path: source }, path.endsWith('.md') ? 'md' : 'mdx', react))
  } catch (error) {
    const text = error.reason ?? error.message
    const start = error.place?.start ?? error.place ?? error
    const place = start.line ? start.line + ':' + start.column : /\((\d+:\d+)/.exec(text)?.[1]
    throw Error(source + (place ? ':' + place : '') + ' ' + text)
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
