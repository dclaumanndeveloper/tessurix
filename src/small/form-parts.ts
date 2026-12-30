/** The parts of TanStack Form that need no form: paths, validators, schemas, and what goes along when an array changes. */
import { formEventClient } from './form-events.js'
import type * as T from './form-types.js'
import { batch, sameInside } from './tanstack-store.js'

// biome-ignore lint/suspicious/noExplicitAny: the values of a form are of any type
type Any = any
type Path = (string | number)[]
type Cause = T.ValidationCause

export const isObject = (value: unknown): value is Record<string, Any> => typeof value === 'object' && value !== null

export const functionalUpdate: typeof T.functionalUpdate = (updater, input) => (typeof updater === 'function' ? (updater as Any)(input) : updater)

function parse(text: string): Path {
  const { length } = text
  const path: Path = []
  let start = text[0] === '[' ? 1 : 0
  let before = ''
  for (let i = start; i <= length; i++) {
    const char = text[i]
    if (char === undefined || char === '.' || char === '[' || char === ']') {
      const part = text.slice(start, i)
      if (part) path.push(/^(0|[1-9]\d*)$/.test(part) && (part.length < 16 || String(Number(part)) === part) ? Number(part) : part)
      // "a..b" and "a[[0" are written wrong, and "a[0].b" has nothing between "]" and ".".
      else if (before !== ']' && (before || char !== ']') && (before !== char || !char)) path.push('')
      start = i + 1
    }
    before = char ?? ''
  }
  return path.length ? path : ['']
}
/** Each change reads the same paths many times. */
const parsed = /* @__PURE__ */ new Map<string, Path>()
function pathOf(path: unknown): Path {
  if (Array.isArray(path)) return path
  if (typeof path !== 'string') throw new Error('Path must be a string.')
  let parts = parsed.get(path)
  if (!parts) {
    if (parsed.size > 2000) parsed.clear()
    parsed.set(path, (parts = parse(path)))
  }
  return parts
}
export const makePathArray: typeof T.makePathArray = (path) => [...pathOf(path)]

export const getBy: typeof T.getBy = (obj, path) => {
  let value = obj as Any
  for (const part of pathOf(path)) {
    if (value === null || value === undefined) return value
    value = value[part]
  }
  return value
}
export const setBy: typeof T.setBy = (obj, where, updater) => {
  const path = pathOf(where)
  const put = (parent: Any, at: number): Any => {
    if (at >= path.length) return functionalUpdate(updater, parent)
    const key = path[at] as string | number
    if (!Array.isArray(parent) || typeof key === 'string') return typeof parent === 'object' ? { ...parent, [key]: put(parent?.[key], at + 1) } : { [key]: put(undefined, at + 1) }
    const start = parent.slice(0, key)
    return [...(start.length ? start : new Array(key)), put(parent[key], at + 1), ...parent.slice(key + 1)]
  }
  return put(obj, 0)
}
export const deleteBy: typeof T.deleteBy = (obj, where) => {
  const path = pathOf(where)
  const drop = (parent: Any, at: number): Any => {
    if (!parent) return
    const key = path[at] as string | number
    const isItem = Array.isArray(parent) && typeof key === 'number'
    if (at === path.length - 1) {
      if (isItem) return parent.filter((_: unknown, i: number) => i !== key)
      const { [key]: _, ...rest } = parent
      return rest
    }
    if (isItem) return key >= parent.length ? parent : parent.map((item: unknown, i: number) => (i === key ? drop(item, at + 1) : item))
    if (typeof parent === 'object') return { ...parent, [key]: drop(parent[key], at + 1) }
    throw new Error('It seems we have created an infinite loop in deleteBy. ')
  }
  return drop(obj, 0)
}
export const concatenatePaths: typeof T.concatenatePaths = (path1, path2) => (path1 && path2 && !/^[[.]/.test(path2) ? `${path1}.${path2}` : path1 + path2)
export const isFieldInGroup: typeof T.isFieldInGroup = (group, field) => field === group || field.startsWith(`${group}.`) || field.startsWith(`${group}[`)
export const isNonEmptyArray: typeof T.isNonEmptyArray = (obj) => !(Array.isArray(obj) && obj.length === 0)
export const createFieldMap: typeof T.createFieldMap = (values) => {
  const output: Any = {}
  for (const key in values) output[key] = key
  return output
}
export const mergeOpts: typeof T.mergeOpts = (original, overrides) => (original === undefined || original === null ? overrides : { ...original, ...overrides })
export const uuid: typeof T.uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => ((Math.random() * 16) & (char === 'x' ? 15 : 3) | (char === 'x' ? 0 : 8)).toString(16))
export const formOptions: typeof T.formOptions = ((options: unknown) => options) as Any

const isPlain = (value: unknown) => Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype
/** The same value, at any depth. An empty object of a class is equal only to itself. */
export const evaluate: typeof T.evaluate = (a, b) => {
  if (Object.is(a, b)) return true
  if (!isObject(a) || !isObject(b)) return false
  const inside = sameInside(a, b, Object.is)
  if (inside !== undefined) return inside
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  if (!keys.length && !Array.isArray(a) && !Array.isArray(b) && !(isPlain(a) && isPlain(b))) return false
  return keys.every((key) => Object.prototype.propertyIsEnumerable.call(b, key) && evaluate((a as Any)[key], (b as Any)[key]))
}
export const deepCopy: typeof T.deepCopy = (obj: Any): Any => {
  if (!isObject(obj)) return obj
  if (obj instanceof Date) return new Date(obj.getTime())
  if (Array.isArray(obj)) return Array.from(obj, deepCopy)
  if (obj instanceof Map) return new Map([...obj].map(([key, value]) => [key, deepCopy(value)]))
  if (obj instanceof Set) return new Set([...obj].map(deepCopy))
  return Object.fromEntries(Object.entries(obj).map(([key, value]) => [key, deepCopy(value)]))
}

// Validators

interface Event {
  type: Cause
  fieldName?: string | undefined
  async: boolean
}
interface LogicProps {
  form: Any
  group?: Any
  validators: Any
  event: Event
  runValidation: (props: { validators: ({ cause: Cause; fn: Any } | undefined)[]; form: Any }) => unknown
}
const one = (props: LogicProps, cause: Cause) => ({ fn: props.validators[`on${cause[0]?.toUpperCase()}${cause.slice(1)}${props.event.async ? 'Async' : ''}`], cause })
const causes: Partial<Record<Cause, Cause[]>> = { mount: ['mount'], change: ['change', 'server'], blur: ['blur', 'server'], submit: ['change', 'blur', 'submit', 'server'], server: [] }

function usual(props: LogicProps) {
  if (!props.validators) return []
  const list = causes[props.event.type]
  if (!list) throw new Error(`Unknown validation event type: ${props.event.type}`)
  // The error of the server goes away with the next check in the browser.
  return list.map((cause) => (cause === 'server' || cause === 'mount' ? (props.event.async ? undefined : cause === 'mount' ? one(props, cause) : { fn: () => undefined, cause }) : one(props, cause)))
}
export const defaultValidationLogic: typeof T.defaultValidationLogic = ((props: LogicProps) => props.runValidation({ validators: usual(props), form: props.form })) as Any
export const revalidateLogic: typeof T.revalidateLogic = ({ mode = 'submit', modeAfterSubmission = 'change' } = {}) =>
  ((props: LogicProps) => {
    const { form, group, event } = props
    if (!Object.keys(props.validators ?? {}).length) return props.runValidation({ validators: [], form })
    const attempts = group ? group.state.meta.submissionAttempts : form.state.submissionAttempts
    const now = event.type === (attempts === 0 ? mode : modeAfterSubmission) || event.type === 'submit'
    const validators = usual(props)
    return props.runValidation({ validators: now ? [...validators, one(props, 'dynamic')] : validators, form })
  }) as Any

interface ArrayOptions {
  form: Any
  group?: Any
  validators: Any
  fieldName?: string
  validationLogic: Any
  asyncDebounceMs?: number
}
/** The validators that run for an event. The async ones say how long they wait. */
function validatorsOf(type: Cause, options: ArrayOptions, async: boolean) {
  const { form, group, validators, fieldName, validationLogic, asyncDebounceMs = 0 } = options
  const waits: Any = { change: validators?.onChangeAsyncDebounceMs, blur: validators?.onBlurAsyncDebounceMs, dynamic: validators?.onDynamicAsyncDebounceMs, submit: 0 }
  return validationLogic({
    form,
    group,
    validators,
    event: { type, fieldName, async },
    runValidation: (props: Any) =>
      props.validators.filter(Boolean).map(({ cause, fn }: Any) => {
        if (!async) return { cause, validate: fn }
        const of = cause || type
        return { cause: of, validate: fn, debounceMs: type === 'submit' ? 0 : (waits[of] ?? asyncDebounceMs) }
      }),
  })
}
export const getSyncValidatorArray: typeof T.getSyncValidatorArray = ((cause: Cause, options: ArrayOptions) => validatorsOf(cause, options, false)) as Any
export const getAsyncValidatorArray: typeof T.getAsyncValidatorArray = ((cause: Cause, options: ArrayOptions) => validatorsOf(cause, options, true)) as Any

export const isGlobalFormValidationError: typeof T.isGlobalFormValidationError = (error): error is Any => isObject(error) && 'fields' in error
export const determineFormLevelErrorSourceAndValue: typeof T.determineFormLevelErrorSourceAndValue = ({ newFormValidatorError, isPreviousErrorFromFormValidator, previousErrorValue }) => {
  if (newFormValidatorError) return { newErrorValue: newFormValidatorError, newSource: 'form' }
  // The error came from the form, and the form has none now.
  if (isPreviousErrorFromFormValidator || !previousErrorValue) return { newErrorValue: undefined, newSource: undefined }
  return { newErrorValue: previousErrorValue, newSource: 'field' }
}
export const determineFieldLevelErrorSourceAndValue: typeof T.determineFieldLevelErrorSourceAndValue = ({ formLevelError, fieldLevelError }) => {
  if (fieldLevelError) return { newErrorValue: fieldLevelError, newSource: 'field' }
  return formLevelError ? { newErrorValue: formLevelError, newSource: 'form' } : { newErrorValue: undefined, newSource: undefined }
}

/** The answers of a schema (Zod, Valibot, ArkType), by the name of the field. */
function byField(issues: readonly Any[], values: unknown) {
  const errors = new Map<string, unknown[]>()
  for (const issue of issues) {
    let value = values as Any
    let path = ''
    for (const [i, part] of [...(issue.path ?? [])].entries()) {
      if (part === undefined) continue
      const key = typeof part === 'object' ? part.key : part
      const index = Number(key)
      path += Array.isArray(value) && !Number.isNaN(index) ? `[${index}]` : (i ? '.' : '') + String(key)
      value = isObject(value) ? value[key] : undefined
    }
    const list = errors.get(path)
    if (list) list.push(issue)
    else errors.set(path, [issue])
  }
  const found = Object.fromEntries(errors)
  return { form: found, fields: found }
}
const answer = (result: Any, { value, validationSource }: Any) => (!result.issues ? undefined : validationSource === 'field' ? result.issues : byField(result.issues, value))
export const standardSchemaValidators: typeof T.standardSchemaValidators = {
  validate(given: Any, schema: Any) {
    const result = schema['~standard'].validate(given.value)
    if (result instanceof Promise) throw new Error('async function passed to sync validator')
    return answer(result, given)
  },
  async validateAsync(given: Any, schema: Any) {
    return answer(await schema['~standard'].validate(given.value), given)
  },
}
export const isStandardSchemaValidator: typeof T.isStandardSchemaValidator = (validator): validator is Any => !!validator && '~standard' in (validator as object)

// The state of the server in the one of the browser

export const mutateMergeDeep: typeof T.mutateMergeDeep = (target, source) => {
  if (!isObject(target)) return {}
  if (!isObject(source)) return target
  for (const key of Object.keys(source)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue
    const from = (source as Any)[key]
    const to = (target as Any)[key]
    if (isObject(from) && isObject(to) && !Array.isArray(from) && !Array.isArray(to)) mutateMergeDeep(to, from)
    else Object.defineProperty(target, key, { value: Array.isArray(from) && Array.isArray(to) ? [...from] : from, enumerable: true, writable: true, configurable: true })
  }
  return target
}
export const mergeForm: typeof T.mergeForm = ((form: Any, state: Any) => {
  mutateMergeDeep(form.state, state)
  return form
}) as Any
const baseKeys = ['values', 'validationMetaMap', 'fieldMetaBase', 'formGroupStateBase', 'isSubmitting', 'isSubmitted', 'isValidating', 'submissionAttempts', 'isSubmitSuccessful', '_force_re_eval']
/** Gives a copy of the form to a function, and what the function changed in it goes to the form. */
export const mergeAndUpdate: typeof T.mergeAndUpdate = ((form: Any, fn: Any) => {
  if (!fn) return
  const copy = Object.assign({}, form, { state: deepCopy(form.state) })
  fn(copy)
  for (const key of ['fieldInfo', 'options']) if (copy[key] !== form[key]) form[key] = copy[key]
  const { state } = form
  const changed = Object.fromEntries(baseKeys.filter((key) => state[key] !== copy.state[key]).map((key) => [key, copy.state[key]]))
  batch(() => {
    if (Object.keys(changed).length) form.baseStore.setState((before: Any) => ({ ...before, ...changed }))
    if (copy.state.errorMap !== form.state.errorMap) form.setErrorMap(copy.state.errorMap)
  })
  return copy
}) as Any

// What each item of an array knows (touched, errors) goes along with it

export const defaultFieldMeta: T.AnyFieldLikeMeta = {
  isValidating: false,
  isTouched: false,
  isBlurred: false,
  isDirty: false,
  isPristine: true,
  isValid: true,
  isDefaultValue: true,
  errors: [],
  errorMap: {},
  errorSourceMap: {},
  _arrayVersion: 0,
  _pendingValidationsCount: 0,
} as Any

const itemOf = (field: string, index: number) => `${field}[${index}]`
/** The fields that are inside any of the items from start to end. */
function inside(form: Any, field: string, indexes: number[]) {
  const items = indexes.map((index) => itemOf(field, index))
  return Object.keys(form.fieldInfo).filter((key) => items.some((item) => key.startsWith(item)))
}
const range = (start: number, end: number) => Array.from({ length: Math.max(0, end - start) }, (_, i) => start + i)
const rest = (form: Any, field: string, index: number) => {
  const value = form.getFieldValue(field)
  return [index, ...range(index + 1, Array.isArray(value) ? value.length : 0)]
}
/** The array itself changed, also when it has the same length. */
export function bumpArrayVersion(form: Any, field: string) {
  const meta = form.getFieldMeta(field) ?? defaultFieldMeta
  form.setFieldMeta(field, { ...meta, _arrayVersion: (meta._arrayVersion || 0) + 1 })
}
/** by: 1, and each field takes the state of the next item. -1: the one of the item before. */
function shift(form: Any, field: string, fields: string[], by: 1 | -1) {
  const start = field.length + 1
  for (const key of by > 0 ? fields : [...fields].reverse()) {
    const end = key.indexOf(']', start)
    const from = key.startsWith(`${field}[`) && end >= 0 ? `${field}[${Math.max(0, Number.parseInt(key.slice(start, end), 10) + by)}${key.slice(end)}` : key
    form.setFieldMeta(key, form.getFieldMeta(from) || defaultFieldMeta)
  }
}
export function metaRemove(form: Any, field: string, index: number) {
  bumpArrayVersion(form, field)
  shift(form, field, inside(form, field, rest(form, field, index)), 1)
}
export function metaInsert(form: Any, field: string, index: number) {
  bumpArrayVersion(form, field)
  const fields = inside(form, field, rest(form, field, index))
  shift(form, field, fields, -1)
  for (const key of fields) if (key.startsWith(itemOf(field, index))) form.setFieldMeta(key, defaultFieldMeta)
}
export function metaSwap(form: Any, field: string, first: number, second: number) {
  bumpArrayVersion(form, field)
  const a = itemOf(field, first)
  for (const key of inside(form, field, [first, second])) {
    if (!key.startsWith(a)) continue
    const other = itemOf(field, second) + key.slice(a.length)
    const [mine, its] = [form.getFieldMeta(key), form.getFieldMeta(other)]
    if (mine) form.setFieldMeta(other, mine)
    if (its) form.setFieldMeta(key, its)
  }
}
export function metaMove(form: Any, field: string, from: number, to: number) {
  bumpArrayVersion(form, field)
  const between = range(Math.min(from, to), Math.max(from, to) + 1)
  const fields = new Set([...inside(form, field, [from, ...between]), ...between.map((index) => itemOf(field, index))])
  const [a, b] = [itemOf(field, from), itemOf(field, to)]
  const taken = new Map(inside(form, field, [from]).map((key) => [key.slice(a.length), form.getFieldMeta(key)]))
  shift(form, field, [...fields], from < to ? 1 : -1)
  for (const key of inside(form, field, [to])) {
    const meta = taken.get(key.slice(b.length))
    if (meta) form.setFieldMeta(key, meta)
  }
}
export { formEventClient }
