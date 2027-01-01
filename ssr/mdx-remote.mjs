// @tessurix/runtime/mdx: texts in MDX that come from a database, a file or another site, while the page is drawn.
import { pathToFileURL } from 'node:url'
import { compile } from '@mdx-js/mdx'
import { parse } from 'yaml'
import { Fragment, jsx, jsxs } from './jsx-runtime.mjs'

const runtime = { Fragment, jsx, jsxs, baseUrl: pathToFileURL('package.json').href }

const code = ['mdxFlowExpression', 'mdxTextExpression']
const elements = ['mdxJsxFlowElement', 'mdxJsxTextElement']
const without = (type) => () => (tree) => {
  const clean = (node) => {
    if (!node.children) return
    node.children = node.children.filter((child) => !type(child))
    node.children.forEach(clean)
  }
  clean(tree)
}
const withoutModules = without((node) => node.type === 'mdxjsEsm')
const withoutCode = without((node) => {
  // {...props} and name={value}. Texts and names alone stay.
  if (elements.includes(node.type)) node.attributes = node.attributes.filter((item) => item.type === 'mdxJsxAttribute' && typeof (item.value ?? '') === 'string')
  return code.includes(node.type)
})

const globals = new Set(['eval', 'Function', 'AsyncFunction', 'AsyncGeneratorFunction', 'GeneratorFunction', 'Proxy', 'arguments', 'this', 'require', 'process', 'global', 'globalThis', 'module', 'exports', '__dirname', '__filename', 'Reflect'])
const properties = new Set(['constructor', 'prototype', '__proto__', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__', 'getPrototypeOf', 'setPrototypeOf', 'defineProperty', 'defineProperties', 'getOwnPropertyDescriptor', 'getOwnPropertyDescriptors', 'eval', 'Function', 'require'])
const reserved = new Set(['break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'let', 'new', 'null', 'return', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'await'])
const fixed = (node) => (node.type === 'Literal' ? String(node.value) : node.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : undefined)
/** Defense-in-depth for semi-trusted content when blockJS is false; keep blockJS: true (default) for untrusted MDX. */
const withoutDanger = () => (tree) => {
  const refuse = (name) => {
    throw Error(name + ' is not allowed in the text')
  }
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit)
    if (!node || typeof node !== 'object') return
    if (node.type === 'Identifier' && globals.has(node.name)) refuse(node.name)
    if (node.type === 'ThisExpression') refuse('this')
    if (node.type === 'MetaProperty') refuse('import.meta')
    if (node.type === 'WithStatement') refuse('with')
    if (node.type === 'ImportExpression') refuse('import()')
    // object[expression](): checked before MemberExpression to preserve the call-specific message.
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && node.callee.computed && fixed(node.callee.property) === undefined) refuse('A call to a computed name')
    if (node.type === 'MemberExpression') {
      if (node.computed) {
        const name = fixed(node.property)
        if (name === undefined) refuse('A computed property')
        if (properties.has(name)) refuse('.' + name)
      } else if (properties.has(node.property.name)) refuse('.' + node.property.name)
    }
    if (node.type === 'Property') {
      if (node.computed) {
        const name = fixed(node.key)
        if (name === undefined) refuse('A computed property')
        if (properties.has(name)) refuse(name)
      } else {
        const name = node.key.name ?? String(node.key.value)
        if (properties.has(name)) refuse(name)
      }
    }
    for (const [key, value] of Object.entries(node)) if (key !== 'position' && key !== 'loc') visit(value)
  }
  visit(tree)
}

function explain(error) {
  const text = error.reason ?? error.message
  const start = error.place?.start ?? error.place ?? error
  const place = start.line ? start.line + ':' + start.column : /\((\d+:\d+)/.exec(text)?.[1]
  return Error('MDX' + (place ? ':' + place : '') + ' ' + text, { cause: error })
}
/** The values at the start of the text, between two lines with ---. */
function matter(source) {
  const found = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(source)
  if (!found) return [source, {}]
  // The lines stay, so an error in the text has the right place.
  return [found[0].replace(/[^\r\n]/g, '') + source.slice(found[0].length), parse(found[1] ?? '') ?? {}]
}
const AsyncFunction = (async () => {}).constructor

export async function compileMDX({ source, components = {}, options: { scope = {}, mdxOptions = {}, parseFrontmatter = false, blockJS = true, blockDangerousJS = true } = {} }) {
  const text = typeof source === 'string' ? source : source instanceof Uint8Array ? new TextDecoder().decode(source) : String(source)
  const [value, frontmatter] = parseFrontmatter ? matter(text) : [text, {}]
  const { useDynamicImport, remarkPlugins, ...rest } = mdxOptions
  let compiled
  try {
    compiled = String(
      await compile(value, {
        elementAttributeNameCase: 'html',
        ...rest,
        remarkPlugins: [...(remarkPlugins ?? []), ...(useDynamicImport ? [] : [withoutModules]), ...(blockJS ? [withoutCode] : blockDangerousJS ? [withoutDanger] : [])],
        development: false,
        outputFormat: 'function-body',
        providerImportSource: undefined,
      }),
    )
  } catch (error) {
    throw explain(error)
  }
  const values = { frontmatter, ...scope }
  const keys = Object.keys(values)
  for (const key of keys)
    if (!/^[a-zA-Z_$][\w$]*$/.test(key) || globals.has(key) || reserved.has(key)) throw Error('Invalid scope key in compileMDX(): ' + key)
  // The compiled text reads the functions of JSX from the first argument.
  const { default: Content } = await new AsyncFunction('__mdx', ...keys, compiled)(runtime, ...Object.values(values))
  return { content: jsx(Content, { components }), frontmatter }
}
export async function MDXRemote(props) {
  return (await compileMDX(props)).content
}
