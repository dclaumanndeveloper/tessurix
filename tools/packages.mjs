import { mkdir, writeFile, readFile, readdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { packIcons } from './pack-icons.mjs'
const pkg = JSON.parse(await readFile('package.json', 'utf8'))
const { version, engines } = pkg
const pnpm = process.env.npm_execpath
if (!pnpm) throw Error('Use pnpm release:pack')
const base = await mkdtemp(resolve('.tessurix/pack-'))
const packs = {}
const all = { ...pkg.dependencies, ...pkg.devDependencies }
const deps = (...names) => Object.fromEntries(names.map((k) => [k, all[k]]))
const tools = deps('typescript', 'esbuild', '@tailwindcss/cli', 'tailwindcss')
const esbuild = JSON.parse(await readFile('node_modules/esbuild/package.json', 'utf8'))
tools.esbuild = esbuild.version
const server = deps('sharp')
// Installed only by the projects that use Redis or an OpenID Connect provider.
const extras = deps('ioredis', 'openid-client')
const ui = deps('chart.js')
// Lint and format of the projects. JSX uses h, so an import of h counts as used.
const biome = {
  $schema: './node_modules/@biomejs/biome/configuration_schema.json',
  files: { includes: ['src/**', '*.json', '*.mjs'] },
  formatter: { indentStyle: 'space', lineWidth: 100 },
  javascript: { jsxRuntime: 'reactClassic', formatter: { quoteStyle: 'single', semicolons: 'asNeeded' } },
  css: { parser: { tailwindDirectives: true, cssModules: true } },
  linter: { rules: { complexity: { noImportantStyles: 'off' }, style: { useTemplate: 'off' } } },
  overrides: [
    {
      // Copies of the UI kit, tested as a whole by the project that maintains them.
      includes: ['src/components/ui/**'],
      linter: { enabled: false },
      formatter: { enabled: false },
      assist: { enabled: false },
    },
  ],
}
const packages = ['runtime', 'ui', 'compiler', 'server', 'cli']
// Installed only by the projects that use it, so the generator does not include it.
const optional = ['react', 'icons']
for (const name of [...packages, ...optional, 'create-tessurix']) {
  const folder = join(base, name)
  const spec = {
    name: name === 'create-tessurix' ? name : '@tessurix/' + name,
    version,
    engines,
    type: 'module',
    license: name === 'server' ? 'Apache-2.0 AND OFL-1.1' : pkg.license,author:pkg.author,repository:pkg.repository,homepage:pkg.homepage,bugs:pkg.bugs,
    description:'Tessurix · '+name+' · TypeScript, TSX, SSR and file-based routing',
    publishConfig: { access: 'public',tag:'alpha' },
  }
  async function put(path, data) {
    const dest = join(folder, path)
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, data)
  }
  async function copy(path, dest = path) {
    await put(dest, await readFile(path))
  }
  await copy('LICENSE')
  await copy('NOTICE')
  await put('README.md','# '+spec.name+'\n\nTessurix '+version+' · prévia pública em preparação. Node 22.18+, 24 ou 26 e pnpm 11.3.0.\n\nApós a publicação, execute `pnpm create tessurix@alpha meu-app`, entre na pasta e execute `pnpm install` e `pnpm dev`.\n\n[Guia e limitações]('+pkg.homepage+') · '+spec.license+'\n')
  if (name === 'runtime') {
    await copy('src/runtime.ts')
    await copy('dist/runtime.js')
    await copy('src/testing.ts')
    await copy('dist/testing.js')
    await copy('src/playwright.ts')
    await copy('dist/playwright.js')
    // Projects do not install the types of Node, so this part goes with its declarations.
    execFileSync(process.execPath, [
      'node_modules/typescript/bin/tsc', '--declaration', '--emitDeclarationOnly', '--strict', '--exactOptionalPropertyTypes', '--verbatimModuleSyntax', '--target', 'ES2022',
      '--module', 'ESNext', '--moduleResolution', 'Bundler', '--rootDir', 'src', '--outDir', join(folder, 'types'), 'src/auth/index.ts',
    ])
    for (const slug of ['index', 'crypto', 'mail', 'more', 'oauth', 'pages', 'providers', 'webauthn']) await put('dist/auth/' + slug + '.js', (await readFile('dist/auth/' + slug + '.js', 'utf8')).replaceAll('../runtime.js', '@tessurix/runtime').replaceAll('../server.js', '@tessurix/runtime/server'))
    // The same classes that the project imports.
    await put('types/auth/index.d.ts', (await readFile(join(folder, 'types/auth/index.d.ts'), 'utf8')).replaceAll('../runtime.js', '@tessurix/runtime').replaceAll('../server.js', '@tessurix/runtime/server'))
    for (const slug of ['runtime', 'server']) await rm(join(folder, 'types/' + slug + '.d.ts'))
    for (const path of ['session', 'intl', 'theme', 'classes', 'progress', 'store', 'search', 'query', 'query-tools', 'fields', 'resolvers', 'helpers', 'drop', 'motion', 'drag', 'env', 'id', 'cookies', 'text', 'date', 'date-words', 'date-locale', 'date-zone', 'dotenv', 'dotenv-config', 'email', 'email-markdown', 'email-styles', 'email-text', 'email-theme', 'chat', 'chat-parts', 'carousel', 'carousel-autoplay', 'virtual', 'virtuoso', 'table-classic', 'table-classic-types', 'docs', 'docs-tree', 'docs-search', 'docs-parts', 'docs-ui', 'docs-client'].flatMap((slug) => ['src/' + slug + '.ts', 'dist/' + slug + '.js']))
      await put(path, (await readFile(path, 'utf8')).replaceAll('./runtime.js', '@tessurix/runtime').replaceAll('./auth/index.js', '@tessurix/runtime/auth'))
    for (const path of ['src/server.ts', 'dist/server.js', 'src/node.ts', 'dist/node.js']) await put(path, (await readFile(path, 'utf8')).replaceAll('./runtime.js', '@tessurix/runtime'))
    for (const kind of ['', 'plugin/', 'locale/'])
      for (const file of await readdir('src/dayjs/' + kind)) {
        if (!file.endsWith('.ts')) continue
        await copy('src/dayjs/' + kind + file)
        await copy('dist/dayjs/' + kind + file.slice(0, -3) + '.js')
      }
    // The packages with one function each, with the names of the original.
    for (const file of await readdir('src/small')) for (const path of ['src/small/' + file, 'dist/small/' + file.replace(/ts$/, 'js')]) await copy(path)
    for (const sheet of ['docs', 'animate', 'animate-classic']) await copy('src/' + sheet + '.css')
    await put('src/mdx.d.ts', (await readFile('src/mdx.d.ts', 'utf8')).replaceAll('./runtime.js', '@tessurix/runtime'))
    await put('src/next.d.ts', (await readFile('src/next.d.ts', 'utf8')).replaceAll('./runtime.js', '@tessurix/runtime').replaceAll('./server.js', '@tessurix/runtime/server'))
    await put('src/jsx-runtime.d.ts', (await readFile('src/jsx-runtime.d.ts', 'utf8')).replaceAll('./runtime.js', '@tessurix/runtime'))
    // The classes of an e-mail. The build has its own copy: this is for code that runs without it, such as a test.
    spec.peerDependencies = { tailwindcss: '^4.0.0' }
    spec.peerDependenciesMeta = { tailwindcss: { optional: true } }
    spec.exports = {
      '.': { types: './src/runtime.ts', default: './dist/runtime.js' },
      './auth': { types: './types/auth/index.d.ts', default: './dist/auth/index.js' },
      './server': { types: './src/server.ts', default: './dist/server.js' },
      './node': { types: './src/node.ts', default: './dist/node.js' },
      './session': { types: './src/session.ts', default: './dist/session.js' },
      ...Object.fromEntries(['intl', 'theme', 'classes', 'progress', 'store', 'search', 'query', 'query-tools', 'fields', 'resolvers', 'helpers', 'drop', 'motion', 'drag', 'env', 'id', 'cookies', 'text', 'date', 'date-locale', 'date-zone', 'dotenv', 'email', 'chat', 'carousel', 'carousel-autoplay', 'virtual', 'virtuoso', 'table-classic', 'docs', 'docs-parts', 'docs-ui', 'docs-client'].map((slug) => ['./' + slug, { types: './src/' + slug + '.ts', default: './dist/' + slug + '.js' }])),
      './dayjs': { types: './src/dayjs/index.ts', default: './dist/dayjs/index.js' },
      ...Object.fromEntries(['plugin', 'locale'].map((kind) => [`./dayjs/${kind}/*`, { types: `./src/dayjs/${kind}/*.ts`, default: `./dist/dayjs/${kind}/*.js` }])),
      './small/*': { types: './src/small/*.ts', default: './dist/small/*.js' },
      './dotenv/config': { types: './src/dotenv-config.ts', default: './dist/dotenv-config.js' },
      './docs.css': './src/docs.css',
      './animate.css': './src/animate.css',
      './animate-classic.css': './src/animate-classic.css',
      // The build puts the code in its place.
      './mdx': { types: './src/mdx.d.ts' },
      './jsx-runtime': { types: './src/jsx-runtime.d.ts' },
      './testing': { types: './src/testing.ts', default: './dist/testing.js' },
      './playwright': { types: './src/playwright.ts', default: './dist/playwright.js' },
    }
  }
  if (name === 'ui') {
    spec.dependencies = ui
    spec.peerDependencies = { '@tessurix/runtime': version }
    const barrel = (await readFile('src/ui.tsx', 'utf8')).replaceAll('./runtime.js', '@tessurix/runtime')
    await put('src/ui.tsx', barrel)
    await put('dist/ui.js', barrel)
    spec.exports = { '.': { types: './src/ui.tsx', default: './dist/ui.js' } }
    for (const f of await readdir('src/ui-kit')) {
      if (!f.endsWith('.tsx')) continue
      const slug = f.slice(0, -4)
      for (const path of ['src/ui-kit/' + f, 'dist/ui-kit/' + slug + '.js']) {
        const source = (await readFile(path, 'utf8')).replaceAll('../runtime.js', '@tessurix/runtime').replaceAll('../table-classic.js', '@tessurix/runtime/table-classic')
        await put(path, source)
      }
      spec.exports['./' + slug] = {
        types: './src/ui-kit/' + f,
        default: './dist/ui-kit/' + slug + '.js',
      }
    }
    await copy('tools/tessurix.mjs')
    spec.bin = { 'tessurix-ui': 'tools/tessurix.mjs' }
  }
  if (name === 'react') {
    spec.peerDependencies = { '@tessurix/runtime': version, react: '^19.0.0', 'react-dom': '^19.0.0' }
    spec.sideEffects = ['**/*.css']
    for (const slug of ['core', 'browser', 'server', 'navigation', 'link', 'form', 'image', 'google', 'dynamic', 'error', 'actions', 'actions-server', 'session', 'intl', 'head', 'router', 'pages', 'pages-server', 'script', 'theme', 'progress', 'store', 'search', 'query', 'query-tools', 'swr', 'fields', 'resolvers', 'helpers', 'textarea', 'toaster', 'toaster-style', 'hot-toast', 'hot-toast-style', 'sheet', 'command', 'drawer', 'drawer-style', 'otp', 'calendar', 'calendar-dates', 'calendar-locale', 'drop', 'motion', 'drag', 'email', 'chat', 'carousel', 'panel-parts', 'panels', 'panels-classic', 'virtual', 'window', 'window-classic', 'virtuoso', 'table-classic', 'address', 'docs'])
      for (const path of ['src/react/' + slug + '.ts', 'dist/react/' + slug + '.js'])
        await put(path, (await readFile(path, 'utf8')).replaceAll('../runtime.js', '@tessurix/runtime').replaceAll('../session.js', '@tessurix/runtime/session').replaceAll(/\.\.\/(intl|theme|progress|store|search|query|query-tools|fields|resolvers|helpers|drop|motion|drag|email|chat|carousel|virtual|virtuoso|table-classic|docs|docs-parts|date|date-locale|date-zone)\.js/g, '@tessurix/runtime/$1').replaceAll('../node.js', '@tessurix/runtime/node'))
    const sheets = ['calendar', 'skeleton', 'tooltip', 'image-crop', 'easy-crop', 'datepicker']
    for (const sheet of sheets) await copy(`src/react/${sheet}.css`)
    // The ones of Radix UI, each with the names of its package. base, roving and field are only for them.
    const primitives = (await readdir('src/react/primitives')).map((file) => file.slice(0, -3))
    for (const slug of primitives) for (const path of ['src/react/primitives/' + slug + '.ts', 'dist/react/primitives/' + slug + '.js']) await put(path, await readFile(path, 'utf8'))
    for (const file of await readdir('src/react/small')) for (const path of ['src/react/small/' + file, 'dist/react/small/' + file.replace(/ts$/, 'js')]) await put(path, (await readFile(path, 'utf8')).replaceAll(/\.\.\/\.\.\/(small\/[\w-]+|helpers|classes|date|date-locale|date-zone)\.js/g, '@tessurix/runtime/$1'))
    const types = './src/react/browser.ts'
    spec.exports = {
      ...Object.fromEntries(sheets.map((sheet) => [`./${sheet}.css`, `./src/react/${sheet}.css`])),
      '.': { types, browser: './dist/react/browser.js', default: './dist/react/server.js' },
      ...Object.fromEntries(
        ['navigation', 'link', 'form', 'image', 'google', 'dynamic', 'error', 'actions', 'actions-server', 'session', 'intl', 'head', 'router', 'pages', 'pages-server', 'script', 'theme', 'progress', 'store', 'search', 'query', 'query-tools', 'swr', 'fields', 'resolvers', 'helpers', 'textarea', 'toaster', 'hot-toast', 'command', 'drawer', 'otp', 'calendar', 'calendar-locale', 'drop', 'motion', 'drag', 'email', 'chat', 'carousel', 'panels', 'panels-classic', 'virtual', 'window', 'window-classic', 'virtuoso', 'table-classic', 'docs'].map((slug) => [
          './' + slug,
          { types: './src/react/' + slug + '.ts', default: './dist/react/' + slug + '.js' },
        ]),
      ),
      ...Object.fromEntries(primitives.map((slug) => ['./primitives/' + slug, { types: './src/react/primitives/' + slug + '.ts', default: './dist/react/primitives/' + slug + '.js' }])),
      './small/*': { types: './src/react/small/*.ts', default: './dist/react/small/*.js' },
    }
  }
  if (name === 'icons') Object.assign(spec, await packIcons(put, version))
  if (name === 'compiler') {
    spec.dependencies = { ...tools, ...deps('sharp') }
    spec.exports = { './manifest': './compiler/Cargo.toml', './package.json': './package.json' }
    await copy('ssr/build.mjs')
    await copy('ssr/build-cache.mjs')
    await copy('ssr/build-shared.mjs')
    await copy('ssr/build-code.mjs')
    await copy('ssr/build-beside.mjs')
    await copy('ssr/build-actions.mjs')
    await copy('ssr/build-worker.mjs')
    await copy('ssr/build-nested.mjs')
    await copy('ssr/build-loaders.mjs')
    await copy('ssr/build-compiler.mjs')
    await copy('ssr/build-config.mjs')
    await copy('ssr/build-styles.mjs')
    await copy('ssr/build-scoped.mjs')
    await copy('ssr/build-typescript.mjs')
    await copy('ssr/load-typescript.mjs')
    await copy('ssr/next-names.mjs')
    await copy('ssr/build-analysis.mjs')
    await copy('ssr/build-metadata.mjs')
    await copy('ssr/mdx.mjs')
    await copy('ssr/mdx-docs.mjs')
    await copy('ssr/sass.mjs')
    await copy('tools/build-vercel.mjs')
    await copy('tools/package-vercel.mjs')
    for (const path of ['Cargo.toml', 'Cargo.lock', 'src/main.rs']) await copy('compiler/' + path)
  }
  if (name === 'server') {
    spec.dependencies = server
    spec.peerDependencies = extras
    spec.peerDependenciesMeta = Object.fromEntries(Object.keys(extras).map((name) => [name, { optional: true }]))
    await copy('dist/runtime.js')
    spec.exports = {
      '.': './tessurix-server.mjs',
      './actions': './ssr/actions.mjs',
      './store': './ssr/store.mjs',
      './auth': './ssr/auth.mjs',
    }
    for (const f of await readdir('ssr'))
      if (f.endsWith('.mjs') && !f.startsWith('build') && !['mdx.mjs', 'mdx-docs.mjs', 'sass.mjs'].includes(f)) await copy('ssr/' + f)
    for (const name of ['inter.woff2', 'inter-LICENSE.txt']) await copy('ssr/' + name)
    await copy('server.mjs')
    await copy('tessurix-server.mjs')
    await put(
      'application.mjs',
      `import {createApp} from './tessurix-server.mjs'
import {loadRoutes} from './ssr/routes.mjs'
import {connectStore} from './ssr/store.mjs'
export async function createApplication({origin,waitUntil}={}){
 const redis=connectStore(process.env.TESSURIX_REDIS_URL)
 return createApp({origin,redis,router:await loadRoutes(redis,waitUntil)})
}`,
    )
  }
  if (name === 'cli') {
    await copy('tools/project.mjs')
    await copy('tools/test.mjs')
    for (const file of ['certificate', 'environment', 'embed', 'dev-log', 'dev-tools', 'project-tools', 'analyze', 'extract-messages', 'bundler-syntax', 'exit-code', 'generate']) await copy('tools/' + file + '.mjs')
    for (const file of ['migrate-next', 'migrate-next-write', 'next-adapter', 'next-auth', 'next-clerk', 'next-compiler', 'next-configs', 'next-docs', 'next-i18next', 'next-icons', 'next-csp', 'next-extras', 'next-fields', 'next-generate', 'next-intl', 'next-loaders', 'next-own', 'next-parts', 'next-small', 'next-pages', 'next-prisma', 'next-react', 'next-rules', 'next-source', 'next-state', 'next-tools']) await copy('tools/' + file + '.mjs')
    for (const set of ['', 'radix-', 'heroicons-', 'tabler-', 'phosphor-']) await copy(`tools/${set}icon-names.json`)
    for (const file of ['environment', 'embed']) await copy('tools/' + file + '.d.ts')
    spec.bin = { tessurix: 'tools/project.mjs' }
    spec.exports = {
      './env': { types: './tools/environment.d.ts', default: './tools/environment.mjs' },
      './server': { types: './tools/embed.d.ts', default: './tools/embed.mjs' },
      './package.json': './package.json',
    }
    // Read by coding agents, in the version of the project.
    for (const name of ['APLICACOES', 'LOGIN', 'FUNDAMENTOS', 'REACT', 'FERRAMENTAS', 'MIGRACAO', 'PARIDADE', 'CHANGELOG']) await copy(name + '.md', 'docs/' + name + '.md')
  }
  if (name === 'create-tessurix') {
    await copy('tools/create.mjs', 'create.mjs')
    spec.bin = { 'create-tessurix': 'create.mjs' }
    for (const path of ['tsconfig.json', 'src/style.css', 'src/base.css', 'src/tessurix.d.ts'])
      await copy(path, 'template/' + path)
    await copy('vercel.json','template/vercel.json')
    await put('template/pnpm-workspace.yaml',
      `allowBuilds:\n  'esbuild@${tools.esbuild}': true\n  '@parcel/watcher': false\n`)

    await put('template/ignore', 'node_modules/\n.vercel/\n.tessurix/\n.tessurix-releases/\n.env*\n')
    await put('template/src/runtime.ts', "export * from '@tessurix/runtime'\n")
    await put(
      'template/src/pages/index.tsx',
      `import { h, signal } from '@tessurix/runtime'
import { Button } from '@tessurix/ui/button'

export const title = 'Tessurix'
export default function Home() {
  const count = signal(0)
  return (
    <main>
      <h1>Meu projeto</h1>
      <Button onClick={() => count.set(count.get() + 1)}>Contador {count.bind(String)}</Button>
    </main>
  )
}
`,
    )
    await put('template/biome.json', JSON.stringify(biome, null, 2) + '\n')
    // A new project already follows its own format.
    execFileSync(process.execPath, [resolve('node_modules/@biomejs/biome/bin/biome'), 'format', '--write', 'src', 'tsconfig.json', 'biome.json'], {
      cwd: join(folder, 'template'),
      stdio: 'pipe',
    })
    await put(
      'template/react.json',
      JSON.stringify({
        react: { dependencies: { '@tessurix/react': version, ...deps('react', 'react-dom') }, devDependencies: deps('@types/react', '@types/react-dom') },
        compiler: { 'babel-plugin-react-compiler': '^1.0.0', '@babel/core': '^7.29.0' },
      }),
    )
    await put(
      'template/app.json',
      JSON.stringify({
        private: true,
        type: 'module',
        version: '0.1.0',
        engines,
        packageManager: pkg.packageManager,
        scripts: {
          build: 'tessurix build',
          'build:vercel':'tessurix build --vercel',
          dev: 'tessurix dev',
          start: 'tessurix start',
          rollback: 'tessurix rollback',
          test: 'tessurix test',
          lint: 'biome lint',
          format: 'biome check --write',
          update: 'pnpm update "@tessurix/*@alpha"',
        },
        dependencies: {
          ...Object.fromEntries(packages.map((k) => ['@tessurix/' + k, version])),
          ...server,
          ...ui,
        },
        devDependencies: { ...tools, ...deps('@biomejs/biome') },
      }),
    )
  }
  if (name === 'runtime') {
    // These only declare functions. A page that imports the barrel of the UI, and not its table, leaves them out.
    const pure = ['carousel', 'carousel-autoplay', 'table-classic', 'virtual', 'virtuoso'].map((slug) => slug + '.js')
    const files = (await readdir(join(folder, 'dist'), { recursive: true })).map((file) => file.replaceAll('\\', '/'))
    spec.sideEffects = ['./src/**', '**/*.css', ...files.filter((file) => file.endsWith('.js') && !pure.includes(file) && !file.startsWith('small/')).map((file) => './dist/' + file)]
  }
  await put('package.json', JSON.stringify(spec, null, 2))
  execFileSync(process.execPath, [pnpm, 'pack', '--pack-destination', folder], {
    cwd: folder,
    stdio: 'pipe',
  })
  const file = (await readdir(folder)).find((f) => f.endsWith('.tgz'))
  if (!file) throw Error('Falha no pacote ' + name)
  packs[spec.name] = join(folder, file)
  console.log(spec.name, version, file)
}
await writeFile('.tessurix/packs.json', JSON.stringify(packs, null, 2))
