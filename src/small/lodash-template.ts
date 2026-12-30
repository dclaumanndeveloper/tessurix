// The templates of lodash: 'Hello, <%= name %>!'. They make code from a text, so the text can never come from a visitor.
import * as functions from './lodash-function.js'
import { type Any, eq, isInLoop, isObject, keys, keysIn, ownsKey, toString as text } from './lodash-lang.js'
import * as lang from './lodash-lang.js'
import * as lists from './lodash-list.js'
import * as objects from './lodash-object.js'
import * as texts from './lodash-text.js'

export interface TemplateSettings {
  escape?: RegExp
  evaluate?: RegExp
  interpolate?: RegExp
  variable?: string
  imports?: Record<string, Any>
}
export interface TemplateOptions extends TemplateSettings {
  sourceURL?: string
}
export interface TemplateExecutor {
  (data?: object): string
  source: string
}
const interpolate = /<%=([\s\S]+?)%>/g
export const templateSettings: TemplateSettings & { imports: Record<string, Any> } = {
  escape: /<%-([\s\S]+?)%>/g,
  evaluate: /<%([\s\S]+?)%>/g,
  interpolate,
  variable: '',
  // _.forEach() and the others, in the code of the template.
  imports: {},
}
const signs: Record<string, string> = { '\\': '\\', "'": "'", '\n': 'n', '\r': 'r', '\u2028': 'u2028', '\u2029': 'u2029' }
const never = /($^)/
const unsafe = /[()=,{}[\]/\s]/
function withDefaults(first: Any, second: Any): Any {
  const result: Any = {}
  for (const source of [first, second])
    if (isObject(source))
      for (const key of keysIn(source)) if (result[key] === undefined || (eq(result[key], (Object.prototype as Any)[key]) && !ownsKey(result, key))) result[key] = (source as Any)[key]
  return result
}
export function template(string?: string, options?: TemplateOptions): TemplateExecutor
export function template(string?: Any, options?: Any, guard?: Any): Any {
  if (guard && isInLoop(string, options, guard)) options = undefined
  const all = text(string)
  const settings = withDefaults(options, templateSettings)
  const imports = withDefaults(settings.imports, { _: { ...functions, ...lang, ...lists, ...objects, ...texts, template, templateSettings }, ...templateSettings.imports })
  const names = keys(imports)
  if (names.some((name) => unsafe.test(name))) throw new Error('Invalid `imports` option passed into `_.template`')
  const [escapes, writes, runs] = [settings.escape || never, settings.interpolate || never, settings.evaluate || never]
  const rules = new RegExp(`${escapes.source}|${writes.source}|${(writes === interpolate ? /\$\{([^\\}]*(?:\\.[^\\}]*)*)\}/ : never).source}|${runs.source}|$`, 'g')
  let source = "__p += '"
  let at = 0
  let escaping = false
  let evaluating = false
  all.replace(rules, (match: string, escaped: string, written: string, short: string, code: string, place: number) => {
    source += all.slice(at, place).replace(/['\n\r\u2028\u2029\\]/g, (sign) => `\\${signs[sign]}`)
    if (escaped) {
      escaping = true
      source += `' +\n__e(${escaped}) +\n'`
    }
    if (code) {
      evaluating = true
      source += `';\n${code};\n__p += '`
    }
    if (written || short) source += `' +\n((__t = (${written || short})) == null ? '' : __t) +\n'`
    at = place + match.length
    return match
  })
  source += "';\n"
  const variable = ownsKey(settings, 'variable') && settings.variable
  if (!variable) source = `with (obj) {\n${source}\n}\n`
  else if (unsafe.test(variable)) throw new Error('Invalid `variable` option passed into `_.template`')
  if (evaluating) source = source.replace(/\b__p \+= '';/g, '')
  source = source.replace(/\b(__p \+=) '' \+/g, '$1').replace(/(__e\(.*?\)|\b__t\)) \+\n'';/g, '$1;')
  source = `function(${variable || 'obj'}) {\n${variable ? '' : 'obj || (obj = {});\n'}var __t, __p = ''${escaping ? ', __e = _.escape' : ''}${evaluating ? ", __j = Array.prototype.join;\nfunction print() { __p += __j.call(arguments, '') }\n" : ';\n'}${source}return __p\n}`
  const url = ownsKey(settings, 'sourceURL') ? `//# sourceURL=${`${settings.sourceURL}`.replace(/\s/g, ' ')}\n` : ''
  const result = functions.attempt(() => new Function(...names, `${url}return ${source}`)(...names.map((name) => imports[name])))
  ;(result as Any).source = source
  if (lang.isError(result)) throw result
  return result
}
