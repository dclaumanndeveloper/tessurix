/**
 * The variables of the project, checked when it starts: the names that are missing or wrong are told all at once, and the code
 * gets them with their types. createEnv has the options of t3-env, and takes schemas of Zod, Valibot, ArkType and others.
 */
import type { StandardSchema } from './resolvers.js'

export type { StandardSchema, StandardSchema as StandardSchemaV1 } from './resolvers.js'

// biome-ignore lint/suspicious/noExplicitAny: values of any type of the project.
type Any = any
type Value = string | boolean | number | undefined
type Values = Record<string, Value>
// biome-ignore lint/complexity/noBannedTypes: no names at all.
type None = {}
/** What a name must have. */
export type Shape = Record<string, StandardSchema<Any, Any>>
export type { Shape as StandardSchemaDictionary }
export interface EnvIssue {
  readonly message: string
  readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[] | undefined
}
type Out<S> = S extends StandardSchema<Any, infer Output> ? Output : never
type Outs<S extends Shape> = { -readonly [K in keyof S]: Out<S[K]> }
type Maybe<T> = { [K in keyof T]: undefined extends T[K] ? K : never }[keyof T]
type Flat<T> = { [K in keyof T]: T[K] } & {}
type Join<T, More extends readonly unknown[]> = More extends readonly [...infer Rest, infer Last] ? Join<Omit<Last, keyof T> & T, Rest> : T

/** What the browser may know, in Tessurix and in code that came from Next.js. */
export type PublicPrefix = 'PUBLIC_' | 'NEXT_PUBLIC_'
type Private<S, Prefix extends string | undefined> = { [K in keyof S]: [Prefix] extends ['' | undefined] ? S[K] : K extends `${Prefix}${string}` ? `${K} goes in client` : S[K] }
type Public<S, Prefix extends string | undefined> = { [K in keyof S]: K extends `${Prefix}${string}` ? S[K] : `${K & string} does not start with ${Prefix}` }

export interface BaseOptions<Shared extends Shape = Shape, More extends readonly Record<string, unknown>[] = readonly Record<string, unknown>[]> {
  /** Names of both sides without the prefix, such as NODE_ENV. */
  shared?: Shared | undefined
  /** Other environments, such as vercel(). */
  extends?: More | undefined
  isServer?: boolean | undefined
  /** By default, an error with the names. It must throw. */
  onValidationError?: ((issues: readonly EnvIssue[]) => never) | undefined
  /** When the browser reads a name of the server. It must throw. */
  onInvalidAccess?: ((name: string) => never) | undefined
  skipValidation?: boolean | undefined
  /** NAME= in .env is the same as no name at all. */
  emptyStringAsUndefined?: boolean | undefined
}
export type CreateEnv<Final, More extends readonly unknown[] = []> = Readonly<Flat<Join<Final, More>>>
export type EnvOutput<S extends Shape> = Partial<Pick<Outs<S>, Maybe<Outs<S>>>> & Omit<Outs<S>, Maybe<Outs<S>>>
export type EnvOptions<Prefix extends string | undefined, Server extends Shape, Client extends Shape, Shared extends Shape, More extends readonly Record<string, unknown>[], Final> = BaseOptions<Shared, More> & {
  /** Names that never reach the browser. */
  server?: (Server & Private<Server, Prefix>) | undefined
  /** Names that the browser may know. */
  client?: (Client & Public<Client, Prefix>) | undefined
  /** By default, PUBLIC_. */
  clientPrefix?: Prefix | undefined
  /** One schema for all of the names together, for rules between them. */
  createFinalSchema?: ((shape: Server & Client & Shared, isServer: boolean) => StandardSchema<Any, Final>) | undefined
} & (
    | {
        /** The names of client and shared, written in full: the build puts their values in the code of the browser. */
        publicEnv?: Record<keyof NoInfer<Client> | keyof NoInfer<Shared>, Value> | undefined
        runtimeEnv?: undefined
        runtimeEnvStrict?: undefined
        experimental__runtimeEnv?: undefined
      }
    // The ways of t3-env.
    | { experimental__runtimeEnv: Record<keyof NoInfer<Client> | keyof NoInfer<Shared>, Value>; publicEnv?: undefined; runtimeEnv?: undefined; runtimeEnvStrict?: undefined }
    | { runtimeEnvStrict: Record<keyof NoInfer<Client> | keyof NoInfer<Server> | keyof NoInfer<Shared>, Value>; publicEnv?: undefined; runtimeEnv?: undefined; experimental__runtimeEnv?: undefined }
    | { runtimeEnv: Values; publicEnv?: undefined; runtimeEnvStrict?: undefined; experimental__runtimeEnv?: undefined }
  )

const now = (schema: StandardSchema<Any, Any>, value: unknown, name: string) => {
  const result = schema['~standard'].validate(value)
  if (result instanceof Promise) throw Error('Validation must be synchronous, but ' + name + ' returned a Promise.')
  return result
}
const processEnv = (): Values => (globalThis as Any).process?.env ?? {}

/** The variables, with their types. In the browser, reading one of the server is an error. */
export function createEnv<
  Server extends Shape = None,
  Client extends Shape = None,
  Shared extends Shape = None,
  const More extends readonly Record<string, unknown>[] = [],
  Final = EnvOutput<Server & Client & Shared>,
  Prefix extends string | undefined = PublicPrefix,
>(options: EnvOptions<Prefix, Server, Client, Shared, More, Final>): CreateEnv<Final, More> {
  const all = processEnv()
  let values: Values = options.runtimeEnvStrict ?? options.runtimeEnv ?? { ...all, ...(options.publicEnv ?? options.experimental__runtimeEnv) }
  if (options.emptyStringAsUndefined) values = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''))
  if (options.skipValidation) return values as Any
  const isServer = options.isServer ?? (typeof window === 'undefined' || 'Deno' in window)
  const shared = options.shared ?? {}
  const shape: Shape = { ...(isServer && (options.server as Shape | undefined)), ...shared, ...(options.client as Shape | undefined) }
  let found: Record<string, unknown> = {}
  const issues: EnvIssue[] = []
  const whole = options.createFinalSchema?.(shape as Any, isServer)
  if (whole) {
    const result = now(whole, values, 'createFinalSchema')
    if (result.issues) issues.push(...result.issues)
    else found = result.value as Any
  } else
    for (const [name, schema] of Object.entries(shape)) {
      const result = now(schema, values[name], name)
      if (result.issues) issues.push(...result.issues.map((issue) => ({ ...issue, path: [name, ...(issue.path ?? [])] })))
      else found[name] = result.value
    }
  if (issues.length) {
    options.onValidationError?.(issues)
    // Only the names: a value may be a password.
    throw Error('Invalid environment variables:\n' + issues.map(({ path = [], message }) => '  ' + path.map((part) => String(typeof part === 'object' ? part.key : part)).join('.') + ': ' + message).join('\n'))
  }
  const { clientPrefix: prefix } = options
  const open = (name: string) => isServer || name in shared || (prefix ? name.startsWith(prefix) : prefix === '' || /^(NEXT_)?PUBLIC_/.test(name))
  return new Proxy(Object.assign({}, ...(options.extends ?? []), found), {
    get(target, name) {
      if (typeof name !== 'string' || name === '__esModule' || name === '$$typeof') return undefined
      if (open(name)) return Reflect.get(target, name)
      options.onInvalidAccess?.(name)
      throw Error(name + ' is a variable of the server, and the browser tried to read it')
    },
  }) as Any
}

/** optional: it may be missing. default: the value for when it is. */
export interface CheckOptions<T> {
  optional?: boolean
  default?: T
}
type Checked<T, O> = StandardSchema<Any, O extends { optional: true } ? T | undefined : T>
/** One schema, from a function that returns the value or throws what is wrong with it. */
function check<T, O extends CheckOptions<T>>(read: (text: string) => T, options: O | undefined): Checked<T, O> {
  const validate = (value: unknown) => {
    if (value === undefined || value === null || value === '') return options?.default !== undefined || options?.optional ? { value: options.default } : { issues: [{ message: 'is missing' }] }
    try {
      return { value: read(String(value)) }
    } catch (caught) {
      return { issues: [{ message: (caught as Error).message }] }
    }
  }
  return { '~standard': { version: 1, vendor: 'tessurix', validate } } as Any
}
const refuse = (message: string): never => {
  throw Error(message)
}
/** Any text. min: how many characters it has at least. */
export const text = <const O extends CheckOptions<string> & { min?: number; pattern?: RegExp }>(options?: O): Checked<string, O> =>
  check((value) => (value.length < (options?.min ?? 0) ? refuse('needs ' + options?.min + ' characters or more') : options?.pattern?.test(value) === false ? refuse('does not match ' + options.pattern) : value), options)
export const number = <const O extends CheckOptions<number> & { min?: number; max?: number }>(options?: O): Checked<number, O> =>
  check((value) => {
    const count = value.trim() ? Number(value) : Number.NaN
    if (!Number.isFinite(count)) refuse('is not a number')
    if (count < (options?.min ?? count)) refuse('is less than ' + options?.min)
    if (count > (options?.max ?? count)) refuse('is more than ' + options?.max)
    return count
  }, options)
/** true, 1, yes and on, or false, 0, no and off. */
export const flag = <const O extends CheckOptions<boolean>>(options?: O): Checked<boolean, O> => check((value) => (/^(true|1|yes|on)$/i.test(value) ? true : /^(false|0|no|off)$/i.test(value) ? false : refuse('is not true or false')), options)
/** An address, such as the one of the database. */
export const url = <const O extends CheckOptions<string>>(options?: O): Checked<string, O> => check((value) => (URL.canParse(value) ? value : refuse('is not an address')), options)
export const oneOf = <const T extends string, const O extends CheckOptions<T> = None>(values: readonly T[], options?: O): Checked<T, O> =>
  check((value) => ((values as readonly string[]).includes(value) ? (value as T) : refuse('is not one of ' + values.join(', '))), options)

const may = { optional: true } as const
const each = <const Name extends string, S>(names: readonly Name[], make: () => S) => Object.fromEntries(names.map((name) => [name, make()])) as Record<Name, S>
const texts = <const Name extends string>(...names: Name[]) => each(names, () => text(may))
const urls = <const Name extends string>(...names: Name[]) => each(names, () => url(may))
/** A name of the browser may have come from Next.js with the other prefix. */
const service = <const S extends Shape>(server: S): CreateEnv<EnvOutput<S>> => {
  const all = processEnv()
  const runtimeEnv = Object.fromEntries(Object.keys(server).map((name) => [name, all[name] ?? all[name.replace(/^NEXT_/, '')]]))
  return createEnv({ server, clientPrefix: undefined, runtimeEnv } as Any) as Any
}
// What each service writes in the environment.
export const vercel = () =>
  service({
    VERCEL_ENV: oneOf(['development', 'preview', 'production'], may),
    ...texts('VERCEL', 'CI', 'VERCEL_TARGET_ENV', 'VERCEL_URL', 'VERCEL_PROJECT_PRODUCTION_URL', 'VERCEL_BRANCH_URL', 'VERCEL_REGION', 'VERCEL_DEPLOYMENT_ID', 'VERCEL_SKEW_PROTECTION_ENABLED', 'VERCEL_AUTOMATION_BYPASS_SECRET'),
    ...texts('VERCEL_GIT_PROVIDER', 'VERCEL_GIT_REPO_SLUG', 'VERCEL_GIT_REPO_OWNER', 'VERCEL_GIT_REPO_ID', 'VERCEL_GIT_COMMIT_REF', 'VERCEL_GIT_COMMIT_SHA', 'VERCEL_GIT_COMMIT_MESSAGE'),
    ...texts('VERCEL_GIT_COMMIT_AUTHOR_LOGIN', 'VERCEL_GIT_COMMIT_AUTHOR_NAME', 'VERCEL_GIT_PREVIOUS_SHA', 'VERCEL_GIT_PULL_REQUEST_ID'),
  })
const postgres = () => ({ ...urls('POSTGRES_URL_NON_POOLING', 'POSTGRES_PRISMA_URL'), ...texts('POSTGRES_USER', 'POSTGRES_HOST', 'POSTGRES_PASSWORD', 'POSTGRES_DATABASE') })
export const neonVercel = () =>
  service({ DATABASE_URL: text(), ...postgres(), ...urls('POSTGRES_URL', 'POSTGRES_URL_NO_SSL'), ...texts('DATABASE_URL_UNPOOLED', 'PGHOST', 'PGHOST_UNPOOLED', 'PGUSER', 'PGDATABASE', 'PGPASSWORD') })
export const supabaseVercel = () =>
  service({ POSTGRES_URL: url(), ...postgres(), ...urls('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL'), ...texts('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY', 'SUPABASE_JWT_SECRET', 'NEXT_PUBLIC_SUPABASE_ANON_KEY') })
export const uploadthing = () => service({ UPLOADTHING_TOKEN: text() })
export { uploadthing as uploadthingV6 }
export const upstashRedis = () => service({ UPSTASH_REDIS_REST_URL: url(), UPSTASH_REDIS_REST_TOKEN: text() })
export const render = () =>
  service({
    RENDER_SERVICE_TYPE: oneOf(['web', 'pserv', 'cron', 'worker', 'static'], may),
    ...urls('RENDER_EXTERNAL_URL'),
    ...texts('IS_PULL_REQUEST', 'RENDER_DISCOVERY_SERVICE', 'RENDER_EXTERNAL_HOSTNAME', 'RENDER_GIT_BRANCH', 'RENDER_GIT_COMMIT', 'RENDER_GIT_REPO_SLUG', 'RENDER_INSTANCE_ID', 'RENDER_SERVICE_ID', 'RENDER_SERVICE_NAME', 'RENDER'),
  })
export const railway = () =>
  service({
    ...texts('RAILWAY_PUBLIC_DOMAIN', 'RAILWAY_PRIVATE_DOMAIN', 'RAILWAY_TCP_PROXY_DOMAIN', 'RAILWAY_TCP_PROXY_PORT', 'RAILWAY_TCP_APPLICATION_PORT', 'RAILWAY_PROJECT_NAME', 'RAILWAY_PROJECT_ID', 'RAILWAY_ENVIRONMENT_NAME'),
    ...texts('RAILWAY_ENVIRONMENT_ID', 'RAILWAY_SERVICE_NAME', 'RAILWAY_SERVICE_ID', 'RAILWAY_REPLICA_ID', 'RAILWAY_DEPLOYMENT_ID', 'RAILWAY_SNAPSHOT_ID', 'RAILWAY_VOLUME_NAME', 'RAILWAY_VOLUME_MOUNT_PATH', 'RAILWAY_RUN_UID'),
    ...texts('RAILWAY_GIT_COMMIT_SHA', 'RAILWAY_GIT_AUTHOR_EMAIL', 'RAILWAY_GIT_BRANCH', 'RAILWAY_GIT_REPO_NAME', 'RAILWAY_GIT_REPO_OWNER', 'RAILWAY_GIT_COMMIT_MESSAGE'),
  })
export const fly = () =>
  service(texts('FLY_APP_NAME', 'FLY_MACHINE_ID', 'FLY_ALLOC_ID', 'FLY_REGION', 'FLY_PUBLIC_IP', 'FLY_IMAGE_REF', 'FLY_MACHINE_VERSION', 'FLY_PRIVATE_IP', 'FLY_PROCESS_GROUP', 'FLY_VM_MEMORY_MB', 'PRIMARY_REGION'))
export const netlify = () =>
  service({ CONTEXT: oneOf(['production', 'deploy-preview', 'branch-deploy', 'dev'], may), ...texts('NETLIFY', 'BUILD_ID', 'REPOSITORY_URL', 'BRANCH', 'URL', 'DEPLOY_URL', 'DEPLOY_PRIME_URL', 'DEPLOY_ID', 'SITE_NAME', 'SITE_ID') })
export const coolify = () => service(texts('COOLIFY_FQDN', 'COOLIFY_URL', 'COOLIFY_BRANCH', 'COOLIFY_RESOURCE_UUID', 'COOLIFY_CONTAINER_NAME', 'SOURCE_COMMIT', 'PORT', 'HOST'))
