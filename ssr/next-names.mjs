// Packages written for Next.js, such as nuqs/adapters/next/app, import next/navigation or next/headers. They receive the equivalents of Tessurix.
import { readdirSync } from 'node:fs'

const flow = ['notFound', 'redirect', 'permanentRedirect', 'forbidden', 'unauthorized', 'unstable_rethrow']
const pass = (name, more = '') => `export * from '@tessurix/react/${name}'\nexport { default } from '@tessurix/react/${name}'\n${more}`
const modules = {
  navigation: (client) =>
    "export * from '@tessurix/react/navigation'\nexport const ReadonlyURLSearchParams = URLSearchParams\nexport const RedirectType = { push: 'push', replace: 'replace' }\n" +
    (client
      ? flow.map((name) => `export const ${name} = ${name === 'unstable_rethrow' ? '() => {}' : `() => { throw Error('${name}() only works on the server') }`}\n`).join('')
      : `export { ${flow.join(', ')} } from '@tessurix/runtime'\n`),
  link: () => pass('link'),
  image: () => pass('image'),
  script: () => pass('script'),
  form: () => pass('form'),
  dynamic: () => pass('dynamic'),
  head: () => pass('head'),
  router: () => pass('router'),
  headers: () => "export * from './ssr/next-headers.mjs'\n",
  cache: () => "export * from './ssr/next-cache.mjs'\n",
  server: () => "export * from './ssr/next-server.mjs'\n",
  'web-vitals': () => "export * from './ssr/next-vitals.mjs'\n",
  constants: () => ['EXPORT', 'PRODUCTION_BUILD', 'PRODUCTION_SERVER', 'DEVELOPMENT_SERVER', 'TEST', 'INFO'].map((name) => `export const PHASE_${name} = 'phase-${name.toLowerCase().replace('_', '-')}'\n`).join(''),
  // import('next/root-params') of next-i18next: one function for each [folder] of the pages.
  'root-params': (client) => {
    const names = client ? [] : [...new Set(readdirSync('src/pages', { recursive: true }).flatMap((path) => [...path.matchAll(/\[(?:\.{3})?([\w-]+)\]/g)].map(([, name]) => name)))]
    return `import { useParams } from '@tessurix/runtime'\n${names.map((name, n) => `const p${n} = async () => useParams().get()['${name}']\nexport { p${n} as '${name}' }\n`).join('')}`
  },
  // The version whose functions these ones follow. Packages compare it.
  'package.json': () => "export const version = '16.5.3'\nexport default { name: 'next', version }\n",
  // null outside of a page of the pages folder.
  'compat/router': () => "import { useContext } from 'react'\nimport { RouterContext } from '@tessurix/react/router'\nexport const useRouter = () => useContext(RouterContext)\n",
}
const filter = new RegExp('^next/(' + Object.keys(modules).join('|') + ')(\\.js)?$')

const inPackage = (path) => /[\\/]node_modules[\\/]/.test(path)
/** For the adapter of the bundler. The files of the project still say what they mean, so only packages have these names. */
export function nextNames(b, client) {
  b.onResolve({ filter: /^next\/font\/(local|google)(\.js)?$/ }, ({ importer }) => (inPackage(importer) ? { errors: [{ text: 'Este pacote usa next/font. Declare a fonte com localFont() ou googleFont() em site.fonts: ' + importer }] } : undefined))
  b.onResolve({ filter }, ({ path, importer }) => (inPackage(importer) ? { path: filter.exec(path)[1], namespace: 'tx-next', sideEffects: false } : undefined))
  b.onLoad({ filter: /.*/, namespace: 'tx-next' }, ({ path }) => ({ contents: modules[path](client), resolveDir: process.cwd() }))
}
