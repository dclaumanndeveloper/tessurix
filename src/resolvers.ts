import { appendErrors, type FieldErrors, type FieldValues, get, type Resolver, type ResolverOptions, set } from './fields.js'

// Joins a form to the rules of a schema library: useForm({ resolver: zodResolver(schema) }).
// The library is only used through the schema that the project gives, so none is a dependency.

// biome-ignore lint/suspicious/noExplicitAny: a schema has values of many types
type Any = any
type Errors = Record<string, Any>
type Config<R extends boolean = boolean> = { mode?: 'async' | 'sync'; raw?: R }
type Path = readonly (PropertyKey | { readonly key: PropertyKey })[]
interface Issue {
  code: string
  message: string
  path: Path
  /** Any other information, by library. */
  [more: string]: Any
}
/** Zod, Valibot, ArkType and others describe their schemas in the same way: https://standardschema.dev. */
export interface StandardSchema<Input = unknown, Output = Input> {
  readonly '~standard': {
    readonly version: 1
    readonly vendor: string
    readonly validate: (value: unknown, options?: Any) => StandardResult<Output> | Promise<StandardResult<Output>>
    readonly types?: { readonly input: Input; readonly output: Output } | undefined
  }
}
type StandardResult<Output> = { readonly value: Output; readonly issues?: undefined } | { readonly issues: readonly { readonly message: string; readonly path?: Path | undefined }[] }

/** 'itens.0.preco', or nothing when a key has no text. */
const dots = (path: Path = []): string => {
  const keys = path.map((part) => (typeof part === 'object' ? part.key : part))
  return keys.some((key) => typeof key === 'symbol') ? '' : keys.join('.')
}
const nameOf = (name: string) => name.replace(/\[(\d+)]/g, '.$1').replace(/[[\]]/g, '')

/** Shows the errors in the balloons of the browser. */
export function validateFieldsNatively<V extends FieldValues>(errors: Errors, options: ResolverOptions<V>): void {
  const { fields, names } = options as Any
  for (const name of names ?? Object.keys(fields)) {
    const field = names ? get(fields, name) : fields[name]
    const inputs = field?.ref && 'reportValidity' in field.ref ? [field.ref] : (field?.refs ?? [])
    for (const input of inputs) {
      if (!('reportValidity' in input)) continue
      input.setCustomValidity((get(errors, name) ?? errors[name.replace(/\.(\d+)(?=\.|$)/g, '[$1]')])?.message ?? '')
      input.reportValidity()
    }
  }
}
/** From { 'itens.0.preco': error } to { itens: [{ preco: error }] }. */
export function toNestErrors<V extends FieldValues>(errors: Errors, options: ResolverOptions<V>): FieldErrors<V> {
  if (options.shouldUseNativeValidation) validateFieldsNatively(errors, options)
  const { fields, names } = options as Any
  const lists = new Set<string>()
  for (const name of names ?? Object.keys(errors)) for (const found of nameOf(name).matchAll(/\.\d/g)) lists.add(nameOf(name).slice(0, found.index))
  const nested = {}
  // The error of a list comes before the ones of its rows, so the object receives them.
  for (const name of Object.keys(errors).sort((a, b) => a.length - b.length)) {
    const field = get(fields, name)
    const error = Object.assign(errors[name] ?? {}, { ref: field?.refs ? field.refs[0] : field?.ref })
    set(nested, name, lists.has(nameOf(name)) ? { ...(get(nested, name) as object | undefined), root: error } : error)
  }
  return nested
}

const wantsAll = (options: ResolverOptions<Any>) => !options.shouldUseNativeValidation && options.criteriaMode === 'all'
/** The first error of each field, and with criteriaMode: 'all' also the others, in `types`. */
function collect(all: boolean) {
  const errors: Errors = Object.create(null)
  return {
    errors,
    add(name: string, type: string, message: string, shown: { type: string; message: string } = { type, message }) {
      errors[name] ??= { message: shown.message, type: shown.type }
      if (!all) return
      const before = errors[name].types?.[type]
      errors[name] = appendErrors(name, all, errors, type, before ? [before, message].flat() : message)
    },
  }
}
const fail = (errors: Errors, options: ResolverOptions<Any>) => ({ values: {}, errors: toNestErrors(errors, options) })
function pass(values: Any, given: Any, options: ResolverOptions<Any>, raw?: boolean) {
  if (options.shouldUseNativeValidation) validateFieldsNatively({}, options)
  return { values: raw ? { ...given } : values, errors: {} }
}

// ---- Zod 3 and 4
const shortest = (branches: Issue[][]) => branches.reduce((best, branch) => (branch.length < best.length ? branch : best))
function zodErrors(issues: readonly Issue[], all: boolean): Errors {
  const { errors, add } = collect(all)
  const queue = [...issues]
  for (let at = 0; at < queue.length; at++) {
    const issue = queue[at] as Issue
    const inside = (list: Issue[]) => list.map((each) => ({ ...each, path: [...issue.path, ...each.path] }))
    if (issue.code === 'invalid_key' && issue.origin === 'record' && issue.issues.length) {
      queue.splice(at + 1, 0, ...inside(issue.issues))
      continue
    }
    // Zod 3 gives whole paths in the branches of a union, and Zod 4 gives them from the union on.
    const branches: Issue[][] = issue.unionErrors ? issue.unionErrors.map((error: Any) => error.errors) : issue.code === 'invalid_union' ? (issue.errors ?? []) : []
    // The visitor probably meant the option with the fewest mistakes.
    const near = branches.length ? shortest(branches)[0] : undefined
    add(issue.path.join('.'), issue.code, issue.message, { type: near?.code ?? issue.code, message: near?.message ?? issue.message })
    for (const branch of branches) queue.push(...(issue.unionErrors ? branch : inside(branch)))
  }
  return errors
}
interface Zod4 {
  _zod: { output: Any; input: Any }
}
interface Zod3<Output, Input> {
  _output: Output
  _input: Input
  _def: object
}
type ZodOptions = { error?: (issue: Any) => string | { message: string } | null | undefined; errorMap?: (issue: Any, context: Any) => { message: string }; path?: (string | number)[]; async?: boolean; reportInput?: boolean; jitless?: boolean }
/** useForm({ resolver: zodResolver(z.object({ email: z.email() })) }), with Zod 3 or 4. */
export function zodResolver<Context, S extends Zod4>(schema: S, schemaOptions?: ZodOptions, config?: Config<false>): Resolver<S['_zod']['input'], Context, S['_zod']['output']>
export function zodResolver<Context, S extends Zod4>(schema: S, schemaOptions: ZodOptions | undefined, config: Config<true> & { raw: true }): Resolver<S['_zod']['input'], Context, S['_zod']['input']>
export function zodResolver<Input extends FieldValues, Context, Output>(schema: Zod3<Output, Input>, schemaOptions?: ZodOptions, config?: Config<false>): Resolver<Input, Context, Output>
export function zodResolver<Input extends FieldValues, Context, Output>(schema: Zod3<Output, Input>, schemaOptions: ZodOptions | undefined, config: Config<true> & { raw: true }): Resolver<Input, Context, Input>
export function zodResolver(schema: Any, schemaOptions?: ZodOptions, { mode, raw }: Config = {}): Any {
  if (!schema?._zod && typeof schema?._def !== 'object') throw new Error('zodResolver needs a schema of Zod, such as z.object({ … }).')
  return async (values: Any, _context: unknown, options: ResolverOptions<Any>) => {
    const result = mode === 'sync' ? schema.safeParse(values, schemaOptions) : await schema.safeParseAsync(values, schemaOptions)
    return result.success ? pass(result.data, values, options, raw) : fail(zodErrors(result.error.issues, wantsAll(options)), options)
  }
}

// ---- Yup
interface Yup {
  __outputType: Any
  validate: (value: Any, options?: Any) => Promise<Any>
}
/** useForm({ resolver: yupResolver(yup.object({ email: yup.string().required() })) }). */
export function yupResolver<Context, S extends Yup>(schema: S, schemaOptions?: Parameters<S['validate']>[1], config?: Config): Resolver<S['__outputType'], Context, S['__outputType']>
export function yupResolver(schema: Any, schemaOptions?: Any, { mode, raw }: Config = {}): Any {
  return async (values: Any, context: unknown, options: ResolverOptions<Any>) => {
    let result: Any
    try {
      result = await schema[mode === 'sync' ? 'validateSync' : 'validate'](values, { abortEarly: false, ...schemaOptions, context })
    } catch (caught) {
      const error = caught as Any
      if (!error?.inner) throw error
      const { errors, add } = collect(wantsAll(options))
      for (const issue of error.inner.length ? error.inner : [error]) add(issue.path ?? '', issue.type, issue.message)
      return fail(errors, options)
    }
    return pass(result, values, options, raw)
  }
}

// ---- Valibot
type ValibotOptions = { lang?: string | undefined; message?: Any; abortEarly?: boolean | undefined }
/** useForm({ resolver: valibotResolver(v.object({ email: v.pipe(v.string(), v.email()) })) }). */
export function valibotResolver<Input extends FieldValues, Context, Output>(schema: StandardSchema<Input, Output>, schemaOptions?: ValibotOptions, config?: Config<false>): Resolver<Input, Context, Output>
export function valibotResolver<Input extends FieldValues, Context, Output>(schema: StandardSchema<Input, Output>, schemaOptions: ValibotOptions | undefined, config: Config<true> & { raw: true }): Resolver<Input, Context, Input>
export function valibotResolver(schema: Any, schemaOptions?: ValibotOptions, { raw }: Config = {}): Any {
  return async (values: Any, _context: unknown, options: ResolverOptions<Any>) => {
    // The first way also follows the language that the project chose for all of Valibot.
    const result = await (schemaOptions ? schema['~run']({ value: values }, schemaOptions) : schema['~standard'].validate(values))
    if (!result.issues) return pass(result.value, values, options, raw)
    const { errors, add } = collect(wantsAll(options))
    for (const issue of result.issues) add(dots(issue.path), issue.type, issue.message)
    return fail(errors, options)
  }
}

// ---- any library with a standard schema
function numbered(error: Any, messages: Iterable<string>) {
  for (const message of messages) error.types = { ...error.types, [Object.keys(error.types ?? {}).length]: message }
}
/** useForm({ resolver: standardSchemaResolver(schema) }), with any library of https://standardschema.dev. */
export function standardSchemaResolver<Input extends FieldValues, Context, Output>(schema: StandardSchema<Input, Output>, schemaOptions?: never, config?: Config<false>): Resolver<Input, Context, Output>
export function standardSchemaResolver<Input extends FieldValues, Context, Output>(schema: StandardSchema<Input, Output>, schemaOptions: undefined, config: Config<true> & { raw: true }): Resolver<Input, Context, Input>
export function standardSchemaResolver(schema: Any, _schemaOptions?: undefined, { raw }: Config = {}): Any {
  return standard(schema, raw, true)
}
/** useForm({ resolver: arktypeResolver(type({ email: 'string.email' })) }). */
export function arktypeResolver<Input extends FieldValues, Context, Output>(schema: StandardSchema<Input, Output>, schemaOptions?: never, config?: Config<false>): Resolver<Input, Context, Output>
export function arktypeResolver<Input extends FieldValues, Context, Output>(schema: StandardSchema<Input, Output>, schemaOptions: undefined, config: Config<true> & { raw: true }): Resolver<Input, Context, Input>
export function arktypeResolver(schema: Any, _schemaOptions?: undefined, { raw }: Config = {}): Any {
  return standard(schema, raw, false)
}
const standard = (schema: StandardSchema<Any, Any>, raw: boolean | undefined, root: boolean) => async (values: Any, _context: unknown, options: ResolverOptions<Any>) => {
  const result = await schema['~standard'].validate(values)
  if (!result.issues) return pass(result.value, values, options, raw)
  const errors: Errors = Object.create(null)
  let whole: Any
  for (const { path, message } of result.issues) {
    const name = dots(path)
    let error = errors[name]
    if (!name && root) {
      // A rule of the whole object has no field, so its messages go to errors.root.
      if (whole && message) whole.message = whole.message ? `${whole.message}\n${message}` : message
      error = whole ??= { message, type: '' }
    } else error ??= errors[name] = { message, type: '' }
    if (wantsAll(options)) numbered(error, [message])
  }
  if (whole && errors.root) {
    errors.root.message = [errors.root.message, whole.message].filter(Boolean).join('\n')
    numbered(errors.root, Object.values(whole.types ?? {}) as string[])
  } else if (whole) errors.root = whole
  return fail(errors, options)
}

// ---- Superstruct and Joi
interface Struct<T> {
  readonly TYPE: T
  validate: (value: unknown, options?: Any) => Any
}
/** useForm({ resolver: superstructResolver(object({ email: string() })) }). */
export function superstructResolver<Input extends FieldValues, Context>(schema: Struct<Input>, schemaOptions?: { coerce?: boolean; mask?: boolean; message?: string }, config?: Config): Resolver<Input, Context, Input>
export function superstructResolver(schema: Any, schemaOptions?: Any, { raw }: Config = {}): Any {
  return (values: Any, _context: unknown, options: ResolverOptions<Any>) => {
    const [error, value] = schema.validate(values, schemaOptions)
    if (!error) return pass(value, values, options, raw)
    const { errors, add } = collect(false)
    for (const issue of error.failures()) add(issue.path.join('.'), issue.type, issue.message)
    return fail(errors, options)
  }
}
/** useForm({ resolver: joiResolver(Joi.object({ email: Joi.string().required() })) }). */
export function joiResolver<V extends FieldValues = Any, Context = Any>(schema: { validate: Any; validateAsync: Any }, schemaOptions: Any = { abortEarly: false }, { mode }: Config = {}): Resolver<V, Context, Any> {
  return async (values: Any, context: unknown, options: Any): Promise<Any> => {
    const given = { ...schemaOptions, context }
    let result: Any
    if (mode === 'sync') result = schema.validate(values, given)
    else
      try {
        const value = await schema.validateAsync(values, given)
        result = { value: given.warnings || given.debug || (given.artifacts && 'artifact' in schema) ? value.value : value }
      } catch (caught) {
      const error = caught as Any
        if (!error?.isJoi) throw error
        result = { error }
      }
    if (!result.error) return pass(result.value, values, options)
    const { errors, add } = collect(wantsAll(options))
    for (const issue of result.error.details) add(issue.path.join('.'), issue.type, issue.message)
    return fail(errors, options)
  }
}
