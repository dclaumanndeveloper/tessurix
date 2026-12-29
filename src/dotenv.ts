// Reads files such as .env for a program that runs on its own. Tessurix already does it for the site.
export interface DotenvParseOutput {
  [name: string]: string
}
export interface DotenvPopulateInput {
  [name: string]: string | undefined
}
export type DotenvPopulateOutput = DotenvPopulateInput
export interface DotenvParseOptions {
  /** It changes nothing here. */
  fast?: boolean
}
export interface DotenvPopulateOptions {
  debug?: boolean
  /** Also over what the machine already has. */
  override?: boolean
}
export interface DotenvConfigOptions extends DotenvParseOptions, DotenvPopulateOptions {
  /** '.env', in the folder where the program runs. With more than one, the first that has a name wins. */
  path?: string | string[] | URL
  encoding?: string
  /** Nothing is written without debug. */
  quiet?: boolean
  processEnv?: DotenvPopulateInput
}
export interface DotenvConfigOutput {
  error?: Error & { code: string }
  parsed?: DotenvParseOutput
}
// A project may not have the types of Node.js.
interface Machine {
  env: DotenvPopulateInput
  cwd(): string
  getBuiltinModule(name: 'node:fs'): { readFileSync(path: string | URL, encoding: string): string }
  getBuiltinModule(name: 'node:path'): { resolve(...parts: string[]): string }
  getBuiltinModule(name: 'node:os'): { homedir(): string }
}
const machine = () => Reflect.get(globalThis, 'process') as Machine

const line = /^\s*(?:export\s+)?([\w.-]+)(?:\s*=\s*?|:\s+?)(\s*'(?:\\'|[^'])*'|\s*"(?:\\"|[^"])*"|\s*`(?:\\`|[^`])*`|[^#\r\n]+)?\s*(?:#.*)?$/gm
/** The names and the values of a text with lines NAME=value. A value in quotes may have more than one line. */
export function parse<T extends DotenvParseOutput = DotenvParseOutput>(source: string | Uint8Array, _options?: DotenvParseOptions): T {
  const found: DotenvParseOutput = {}
  const text = typeof source === 'string' ? source : new TextDecoder('utf-8', { ignoreBOM: true }).decode(source)
  for (const [, name = '', given = ''] of text.replace(/\r\n?/g, '\n').matchAll(line)) {
    const value = given.trim()
    const inside = value.replace(/^(['"`])([\s\S]*)\1$/gm, '$2')
    // Only double quotes have \n and \r.
    found[name] = value[0] === '"' ? inside.replaceAll('\\n', '\n').replaceAll('\\r', '\r') : inside
  }
  return found as T
}
/** Puts the values in the first object, and answers with the ones that it did put. */
export function populate(processEnv: DotenvPopulateInput, parsed: DotenvPopulateInput, options: DotenvPopulateOptions = {}): DotenvPopulateOutput {
  if (!processEnv || typeof processEnv !== 'object' || !parsed || typeof parsed !== 'object')
    throw Object.assign(Error('OBJECT_REQUIRED: Please check the processEnv argument being passed to populate'), { code: 'OBJECT_REQUIRED' })
  const put: DotenvPopulateOutput = {}
  for (const [name, value] of Object.entries(parsed)) {
    const there = Object.hasOwn(processEnv, name)
    if (there && options.debug) console.log(`.env: ${name} ${options.override ? 'replaced what the machine had' : 'stayed as the machine had it'}`)
    if (there && !options.override) continue
    processEnv[name] = value
    put[name] = value
  }
  return put
}
const on = (value: string | undefined) => value !== undefined && !['false', '0', 'no', 'off', ''].includes(value.toLowerCase())
/** Puts the values of .env in process.env. A file that is not there comes in error, and does not stop the program. */
export function config(options: DotenvConfigOptions = {}): DotenvConfigOutput {
  const { env, cwd, getBuiltinModule: part } = machine()
  // DOTENV_CONFIG_PATH=.env.local node …
  const given = (name: string) => env['DOTENV_' + name] ?? env['DOTENV_CONFIG_' + name]
  const { path = given('PATH') ?? '.env', encoding = given('ENCODING') ?? 'utf8', debug = on(given('DEBUG')), override = on(given('OVERRIDE')), processEnv = env } = options
  const parsed: DotenvParseOutput = {}
  let error: DotenvConfigOutput['error']
  for (const one of Array.isArray(path) ? path : [path]) {
    try {
      const place = one instanceof URL ? one : part('node:path').resolve(cwd(), one[0] === '~' ? part('node:os').homedir() + one.slice(1) : one)
      populate(parsed, parse(part('node:fs').readFileSync(place, encoding)), { override })
    } catch (problem) {
      error = problem as Error & { code: string }
      if (debug) console.log('.env: ' + error.message)
    }
  }
  populate(processEnv, parsed, { debug, override })
  return error ? { parsed, error } : { parsed }
}
export const configDotenv = config
export const dotenv = { config, configDotenv, parse, populate }
