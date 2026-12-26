// migrate-next: postcss.config, the configuration of Babel and the browsers.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'
import { ts, walk } from './next-source.mjs'

const ends = ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs']
const named = (base, names) => names.find((name) => existsSync(join(base, name)))
/** The texts of a configuration that may name a package, without running it. */
function textsOf(text) {
  const found = new Set()
  const source = ts.createSourceFile('config.js', /^\s*[{[]/.test(text) ? '(' + text + ')' : text, ts.ScriptTarget.Latest, true)
  walk(source, (node) => {
    if (ts.isStringLiteralLike(node)) found.add(node.text)
    else if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)) found.add(node.name.text)
  })
  return found
}
const packageOf = (name) => name.split('/').slice(0, name[0] === '@' ? 2 : 1).join('/')
/** The names that Babel accepts without the prefix: "macros" is babel-plugin-macros. */
const babelNames = (name) => [name, 'babel-plugin-' + name, 'babel-preset-' + name, name.replace(/^@babel\/(?!plugin|preset)/, '@babel/plugin-'), name.replace(/^@babel\/(?!plugin|preset)/, '@babel/preset-'), name.replace(/^(@[^/]+)$/, '$1/babel-plugin')]

/** The build does what these do. */
const styleDone = /^(tailwindcss|@tailwindcss\/postcss|autoprefixer|postcss-import|postcss-flexbugs-fixes|postcss)$/
const babelDone = /^(next|@babel\/(core|preset-(env|react|typescript))|babel-plugin-react-compiler)$/
/** files: the ones to copy, whole or with another text. keep: packages that stay. */
export function readConfigs(base, pkg) {
  const found = { files: [], keep: new Set(), extra: {}, notes: [], pkg: {} }
  const installed = { ...pkg.dependencies, ...pkg.devDependencies }
  const note = (file, text) => found.notes.push({ file, text })
  /** The files of the project that a configuration names, and the ones that they name. */
  const bring = (file, text) => {
    for (const name of textsOf(text)) {
      if (!/^\.{1,2}\//.test(name)) continue
      const near = posix.join(posix.dirname(file), name)
      const path = [near, ...ends.map((end) => near + '.' + end), near + '.json', ...ends.map((end) => near + '/index.' + end)].find((item) => existsSync(join(base, item)) && statSync(join(base, item)).isFile())
      if (!path || path.startsWith('../')) note(file, 'O arquivo ' + name + ' não foi encontrado no projeto. Leve-o para o destino.')
      else if (!found.files.some(([item]) => item === path)) {
        const inside = readFileSync(join(base, path), 'utf8')
        found.files.push([path, inside])
        if (!path.endsWith('.json')) bring(path, inside)
      }
    }
  }
  const keepOf = (texts, names) => [...texts].flatMap(names).map(packageOf).filter((name) => installed[name])

  const styles = named(base, [...ends.map((end) => 'postcss.config.' + end), ...ends.map((end) => '.postcssrc.' + end), '.postcssrc', '.postcssrc.json'])
  if (styles || pkg.postcss) {
    const text = styles ? readFileSync(join(base, styles), 'utf8') : JSON.stringify(pkg.postcss)
    const keep = keepOf(textsOf(text), (name) => [name]).filter((name) => !styleDone.test(name))
    const local = /['"]\.{1,2}\//.test(text)
    if (keep.length || local) {
      if (styles) found.files.push([styles, text])
      else found.pkg.postcss = pkg.postcss
      for (const name of [...keep, 'postcss', ...(/['"]?autoprefixer/.test(text) ? ['autoprefixer'] : [])]) found.keep.add(name)
      if (!installed.postcss) found.extra.postcss = '^8.5.0'
      bring(styles ?? 'package.json', text)
    }
  }
  const babel = named(base, ['.babelrc', '.babelrc.json', ...ends.map((end) => '.babelrc.' + end), 'babel.config.json', ...ends.map((end) => 'babel.config.' + end)])
  if (babel || pkg.babel) {
    const text = babel ? readFileSync(join(base, babel), 'utf8') : JSON.stringify(pkg.babel)
    const keep = keepOf(textsOf(text), babelNames).filter((name) => !babelDone.test(name))
    if (keep.length || /['"]\.{1,2}\//.test(text)) {
      if (babel) found.files.push([babel, text])
      else found.pkg.babel = pkg.babel
      for (const name of [...keep, '@babel/core']) found.keep.add(name)
      if (!installed['@babel/core']) found.extra['@babel/core'] = '^7.29.0'
      bring(babel ?? 'package.json', text)
      note(babel ?? 'package.json', 'Os plugins do Babel rodam em cada arquivo de src/, e deixam o build mais lento. Tire os que não usa mais.')
    }
  }
  const browsers = existsSync(join(base, '.browserslistrc'))
  if (browsers) found.files.push(['.browserslistrc', readFileSync(join(base, '.browserslistrc'), 'utf8')])
  if (pkg.browserslist) found.pkg.browserslist = pkg.browserslist
  if (browsers || pkg.browserslist) {
    if (installed.browserslist) found.keep.add('browserslist')
    else found.extra.browserslist = '^4.28.0'
  }
  return found
}
