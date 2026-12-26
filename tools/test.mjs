// tessurix test: runs src/**/*.test.ts(x) with the test runner of Node.
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, realpath, rm } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

/** args: parts of the paths to run. The ones that start with -- go to the runner of Node. */
export async function runTests(root, base, args) {
  const flags = args.filter((arg) => arg.startsWith('--'))
  const parts = args.filter((arg) => !arg.startsWith('--')).map((arg) => arg.replaceAll('\\', '/'))
  const files = (existsSync(join(root, 'src')) ? await readdir(join(root, 'src'), { recursive: true }) : [])
    .map((file) => 'src/' + file.split(sep).join('/'))
    .filter((file) => /\.test\.tsx?$/.test(file) && (!parts.length || parts.some((part) => file.includes(part))))
    .sort()
  if (!files.length) {
    console.log('Nenhum teste. Crie arquivos .test.ts ou .test.tsx em src/.')
    // A name that matches nothing is probably a typing error.
    return parts.length ? 1 : 0
  }
  const local = createRequire(join(root, 'package.json'))
  const { build } = await import(pathToFileURL(local.resolve('esbuild')))
  // The names of paths and of baseUrl in tsconfig.json are files of the project. esbuild finds them.
  const { default: ts } = await import(pathToFileURL(local.resolve('typescript')))
  const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile).config ?? {}, { ...ts.sys, readDirectory: () => [] }, root)
  const names = Object.keys(options.paths ?? {}).map((name) => name.split('*'))
  const own = (path) =>
    names.some(([before, after]) => (after === undefined ? path === before : path.startsWith(before) && path.endsWith(after))) ||
    (options.baseUrl !== undefined && existsSync(join(options.baseUrl, path.split('/')[0])))
  const compiler = await import(pathToFileURL(join(root, 'node_modules/@tessurix/compiler/ssr/build-compiler.mjs')))
  const scoped = await import(pathToFileURL(join(root, 'node_modules/@tessurix/compiler/ssr/build-scoped.mjs')))
  const load = scoped.loader(options, join(root, 'src'), ts.sys.readFile)
  const changes = compiler.compilerOptions(JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).tessurix?.compiler)
  const metadata = !!options.experimentalDecorators && !!options.emitDecoratorMetadata
  const server = join(await realpath(join(root, 'node_modules/@tessurix/server')), 'ssr')
  await mkdir(base, { recursive: true })
  const outdir = await mkdtemp(join(base, 'test-'))
  try {
    await build({
      absWorkingDir: root,
      entryPoints: files,
      outbase: 'src',
      outdir,
      outExtension: { '.js': '.mjs' },
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node22',
      jsx: 'transform',
      jsxFactory: 'h',
      jsxFragment: 'Fragment',
      sourcemap: 'inline',
      logLevel: 'error',
      define: compiler.definitions(changes, false),
      plugins: [
        {
          name: 'tessurix-test',
          setup(b) {
            b.onLoad({ filter: /\.tsx?$/ }, async ({ path }) => {
              const place = relative(join(root, 'src'), path).split(sep).join('/')
              if (/^\.\.|node_modules/.test(place)) return
              const text = await readFile(path, 'utf8')
              const own = scoped.scopedStyles(text, place, load)?.text
              const contents = compiler.compileText(own ?? text, place, changes, { metadata: metadata && /^\s*@\w/m.test(text) }) ?? own
              return contents === undefined ? undefined : { contents, loader: path.endsWith('x') ? 'tsx' : 'ts' }
            })
            b.onResolve({ filter: /^[^./]/ }, ({ path, kind }) => {
              if (kind === 'entry-point' || /^[a-z]:[\\/]/i.test(path)) return
              // Components run with the renderer of the server, as in a page.
              if (path === '@tessurix/runtime') return { path: join(server, 'renderer.mjs') }
              if (path === '@tessurix/runtime/mdx') return { path: join(server, 'mdx-remote.mjs') }
              if (path === '@tessurix/runtime/jsx-runtime') return { path: join(server, 'jsx-runtime.mjs') }
              if (path === '@tessurix/runtime/testing') return { path: join(server, 'testing.mjs') }
              if (/^@tessurix\/(ui|react)(\/|$)/.test(path)) return
              if (own(path)) return
              return { path, external: true }
            })
          },
        },
      ],
    })
    const child = spawn(
      process.execPath,
      [
        '--enable-source-maps',
        '--test',
        ...flags,
        ...files.map((file) => join(outdir, file.slice(4).replace(/\.tsx?$/, '.mjs'))),
      ],
      { cwd: root, env: { ...process.env, NODE_ENV: 'test' }, stdio: 'inherit', windowsHide: true },
    )
    const [code] = await once(child, 'exit')
    return code ?? 1
  } catch (error) {
    // esbuild already printed the messages of the build.
    if (!error.errors) throw error
    return 1
  } finally {
    await rm(outdir, { recursive: true, force: true })
  }
}
