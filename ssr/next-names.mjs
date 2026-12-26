// Packages written for Next.js, such as nuqs/adapters/next/app, import next/navigation. They receive the equivalents of Tessurix.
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
  // null outside of a page of the pages folder.
  'compat/router': () => "import { useContext } from 'react'\nimport { RouterContext } from '@tessurix/react/router'\nexport const useRouter = () => useContext(RouterContext)\n",
}
const filter = new RegExp('^next/(' + Object.keys(modules).join('|') + ')(\\.js)?$')

/** For the adapter of the bundler. The files of the project still say what they mean, so only packages have these names. */
export function nextNames(b, client) {
  b.onResolve({ filter }, ({ path, importer }) => (/[\\/]node_modules[\\/]/.test(importer) ? { path: filter.exec(path)[1], namespace: 'tx-next', sideEffects: false } : undefined))
  b.onLoad({ filter: /.*/, namespace: 'tx-next' }, ({ path }) => ({ contents: modules[path](client), resolveDir: process.cwd() }))
}
