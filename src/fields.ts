// Forms: values, rules, errors and lists of fields. The inputs keep what the visitor types, and only who reads a value draws again.
import { type Binding, effect, type Readable, signal } from './runtime.js'

// biome-ignore lint/suspicious/noExplicitAny: a form has values of many types
type Any = any
type Tree = Record<string, Any>

// ---- types of the values
export type FieldValues = Record<string, Any>
export type InternalFieldName = string
export type Primitive = null | undefined | string | number | boolean | symbol | bigint
export type BrowserNativeObject = Date | Blob | FileList
declare const nested: unique symbol
/** @deprecated The types of today do not need it. */
export type NestedValue<T extends object = object> = { [nested]: never } & T
/** Types that a path does not enter: declare module '@tessurix/runtime/fields' { interface OpaqueTypes { money: Money } }. */
// biome-ignore lint/suspicious/noEmptyInterface: the project fills it
export interface OpaqueTypes {}
export type OpaqueType = OpaqueTypes[keyof OpaqueTypes]
type Whole = Primitive | BrowserNativeObject | NestedValue | OpaqueType
export type IsAny<T> = 0 extends 1 & T ? true : false
export type IsNever<T> = [T] extends [never] ? true : false
export type NonUndefined<T> = T extends undefined ? never : T
export type Noop = () => void
export type EmptyObject = { [K in string | number]: never }
export type LiteralUnion<T extends U, U extends Primitive> = T | (U & { _?: never })
export type ExtractObjects<T> = T extends object ? T : never
export type IsEqual<A, B> = A extends B ? ((<G>() => G extends A ? 1 : 2) extends <G>() => G extends B ? 1 : 2 ? true : false) : false
export type DeepPartial<T> = T extends Whole ? T : { [K in keyof T]?: ExtractObjects<T[K]> extends never ? T[K] : DeepPartial<T[K]> }
export type DeepPartialSkipArrayKey<T> = T extends Whole ? T : T extends readonly unknown[] ? { [K in keyof T]: DeepPartialSkipArrayKey<T[K]> } : { [K in keyof T]?: DeepPartialSkipArrayKey<T[K]> }
export type DeepRequired<T> = T extends BrowserNativeObject | OpaqueType ? T : { [K in keyof T]-?: NonNullable<DeepRequired<T[K]>> }
export type DeepMap<T, V> = IsAny<T> extends true ? Any : T extends BrowserNativeObject | NestedValue | OpaqueType ? V : T extends readonly (infer U)[] ? (DeepMap<NonUndefined<U>, V> | undefined)[] : T extends object ? { [K in keyof T]: DeepMap<NonUndefined<T[K]>, V> } : V
export type Merge<A, B> = { [K in keyof A | keyof B]?: K extends keyof A & keyof B ? ([A[K], B[K]] extends [object, object] ? Merge<A[K], B[K]> : B[K]) : K extends keyof A ? A[K] : K extends keyof B ? B[K] : never }

// ---- types of the names: 'cliente.nome', 'itens.0.preco'
type Less = [never, 0, 1, 2, 3, 4, 5, 6, 7, 8, ...0[]]
type IsTuple<T extends readonly unknown[]> = number extends T['length'] ? false : true
type TupleKeys<T extends readonly unknown[]> = Exclude<keyof T, keyof unknown[]>
type Met<Seen, V> = Seen extends V ? (IsEqual<Seen, V> extends true ? true : never) : never
type Stops<V> = V extends Primitive | BrowserNativeObject | OpaqueType ? true : false
type Under<K extends string | number, V, Seen, D extends number> = Stops<V> extends true ? `${K}` : true extends Met<Seen, V> ? `${K}` : V extends Primitive | BrowserNativeObject | OpaqueType ? `${K}` : `${K}` | `${K}.${Inside<V, Seen | V, Less[D]>}`
type Inside<T, Seen = T, D extends number = 9> = [D] extends [never]
  ? never
  : T extends readonly (infer V)[]
    ? IsTuple<T> extends true
      ? { [K in TupleKeys<T>]-?: Under<K & string, T[K], Seen, D> }[TupleKeys<T>]
      : Under<number, V, Seen, D>
    : { [K in keyof T]-?: Under<K & string, T[K], Seen, D> }[keyof T]
/** Every name that leads to a value of T. */
export type Path<T> = T extends unknown ? Inside<T> : never
export type FieldPath<V extends FieldValues> = Path<V>
type ListUnder<K extends string | number, V, Seen, D extends number> = V extends Primitive | BrowserNativeObject | OpaqueType
  ? IsAny<V> extends true
    ? string
    : never
  : V extends readonly (infer U)[]
    ? U extends Primitive | BrowserNativeObject | OpaqueType
      ? IsAny<V> extends true
        ? string
        : never
      : true extends Met<Seen, V>
        ? never
        : `${K}` | `${K}.${ListInside<V, Seen | V, Less[D]>}`
    : true extends Met<Seen, V>
      ? never
      : `${K}.${ListInside<V, Seen | V, Less[D]>}`
type ListInside<T, Seen = T, D extends number = 9> = [D] extends [never]
  ? never
  : T extends readonly (infer V)[]
    ? IsTuple<T> extends true
      ? { [K in TupleKeys<T>]-?: ListUnder<K & string, T[K], Seen, D> }[TupleKeys<T>]
      : ListUnder<number, V, Seen, D>
    : { [K in keyof T]-?: ListUnder<K & string, T[K], Seen, D> }[keyof T]
/** Every name that leads to a list of objects. */
export type ArrayPath<T> = T extends unknown ? ListInside<T> : never
export type FieldArrayPath<V extends FieldValues> = ArrayPath<V>
type At<T, P extends string> = T extends unknown
  ? P extends `${infer K}.${infer R}`
    ? K extends keyof T
      ? undefined extends T[K]
        ? At<T[K], R> | undefined
        : At<T[K], R>
      : K extends `${number}`
        ? T extends readonly (infer V)[]
          ? At<V, R>
          : never
        : never
    : P extends keyof T
      ? T[P]
      : P extends `${number}`
        ? T extends readonly (infer V)[]
          ? V
          : T extends undefined
            ? undefined
            : never
        : never
  : never
export type PathValue<T, P extends Path<T> | ArrayPath<T>> = At<T, P>
export type FieldPathValue<V extends FieldValues, P extends FieldPath<V>> = PathValue<V, P>
export type FieldArrayPathValue<V extends FieldValues, P extends FieldArrayPath<V>> = PathValue<V, P>
export type FieldPathValues<V extends FieldValues, P extends FieldPath<V>[] | readonly FieldPath<V>[]> = {} & { [K in keyof P]: FieldPathValue<V, P[K] & FieldPath<V>> }
export type FieldPathByValue<V extends FieldValues, T> = { [K in FieldPath<V>]: FieldPathValue<V, K> extends T ? K : never }[FieldPath<V>]
export type FieldArrayPathByValue<V extends FieldValues, T> = { [K in FieldArrayPath<V>]: FieldArrayPathValue<V, K> extends T ? K : never }[FieldArrayPath<V>]
export type IsFlatObject<T extends object> = Extract<Exclude<T[keyof T], NestedValue | Date | FileList | OpaqueType>, unknown[] | object> extends never ? true : false
export type FieldName<V extends FieldValues> = IsFlatObject<V> extends true ? Extract<keyof V, string> : string
export type FieldValue<V extends FieldValues> = V[InternalFieldName]
export type NativeFieldValue = string | number | boolean | null | undefined | unknown[]

// ---- types of the rules and of the errors
export type Message = string
export type ValidationValue = boolean | number | string | RegExp
export interface ValidationValueMessage<T extends ValidationValue = ValidationValue> {
  value: T | undefined
  message: Message
}
export type ValidationRule<T extends ValidationValue = ValidationValue> = T | ValidationValueMessage<T>
export type ValidateResult = Message | Message[] | boolean | undefined
export type Validate<T, V> = (value: T, formValues: V) => ValidateResult | Promise<ValidateResult>
export type EventType = 'focus' | 'blur' | 'change' | 'changeText' | 'valid' | 'submit' | 'trigger' | 'focusout'
export type ValidateFormEventType = 'blur' | 'focusout' | 'change' | 'submit' | 'trigger' | 'valid'
export type FormValidateResult<T> = Partial<Record<keyof T, { message: Message | Message[] | boolean | undefined; type?: string }>> | string | boolean
export type ValidateForm<V extends FieldValues, P extends FieldPath<V> = FieldPath<V>> = (props: { formValues: V; formState: FormState<V>; eventType?: ValidateFormEventType; name?: P | P[] }) => FormValidateResult<V> | Promise<FormValidateResult<V>>
export type RegisterOptions<V extends FieldValues = FieldValues, P extends FieldPath<V> = FieldPath<V>> = Partial<{
  /** The message, or true: required: 'Diga o e-mail'. */
  required: Message | ValidationRule<boolean>
  min: ValidationRule<number | string>
  max: ValidationRule<number | string>
  maxLength: ValidationRule<number>
  minLength: ValidationRule<number>
  /** true when the value is right, or the message. It may wait for an answer of the server. */
  validate: Validate<FieldPathValue<V, P>, V> | Record<string, Validate<FieldPathValue<V, P>, V>>
  value: FieldPathValue<V, P>
  setValueAs: (value: Any) => Any
  shouldUnregister?: boolean
  onChange?: (event: Any) => void
  onBlur?: (event: Any) => void
  disabled: boolean
  /** Fields that are checked again when this one changes. */
  deps: FieldPath<V> | FieldPath<V>[]
}> &
  ({ pattern?: ValidationRule<RegExp>; valueAsNumber?: false; valueAsDate?: false } | { pattern?: undefined; valueAsNumber?: false; valueAsDate?: true } | { pattern?: undefined; valueAsNumber?: true; valueAsDate?: false })
export type InputValidationRules = { max: 'max'; min: 'min'; maxLength: 'maxLength'; minLength: 'minLength'; pattern: 'pattern'; required: 'required'; validate: 'validate' }
export type MaxType = 'max' | 'maxLength'
export type MinType = 'min' | 'minLength'
export type CustomElement<V extends FieldValues> = Partial<HTMLElement> & { name: FieldName<V>; type?: string; value?: Any; disabled?: boolean; checked?: boolean; options?: HTMLOptionsCollection; files?: FileList | null; focus?: Noop }
export type FieldElement<V extends FieldValues = FieldValues> = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | CustomElement<V>
export type Ref = FieldElement
export type MultipleFieldErrors = { [K in keyof RegisterOptions]?: ValidateResult } & { [key: string]: ValidateResult }
export type FieldError = {
  type: LiteralUnion<keyof RegisterOptions, string>
  root?: FieldError
  ref?: Ref
  types?: MultipleFieldErrors
  message?: Message
}
export type ErrorOption = { message?: Message | undefined; type?: LiteralUnion<keyof RegisterOptions, string> | undefined; types?: MultipleFieldErrors | undefined }
export type GlobalError = Partial<{ type: string | number; message: Message }>
export type FieldErrorsImpl<T extends FieldValues = FieldValues> = {
  [K in keyof T]?: T[K] extends BrowserNativeObject | OpaqueType ? FieldError : K extends 'root' | `root.${string}` ? GlobalError : T[K] extends object ? Merge<FieldError, FieldErrorsImpl<T[K]>> : FieldError
}
export type FieldErrors<T extends FieldValues = FieldValues> = Partial<FieldErrorsImpl<DeepRequired<T>>> & {
  root?: Record<string, GlobalError> & GlobalError
  form?: GlobalError & (string extends keyof T ? unknown : { [K in keyof T]?: GlobalError })
}
export type InternalFieldErrors = Partial<Record<InternalFieldName, FieldError>>
export type FieldPathError<V extends FieldValues, P extends FieldPath<V>> = P extends FieldPath<V>
  ? P extends `${string}.root`
    ? GlobalError
    : DeepRequired<NonNullable<FieldPathValue<V, P>>> extends infer T
      ? IsAny<T> extends true
        ? FieldError
        : NonNullable<FieldErrorsImpl<{ value: T }>['value']>
      : never
  : never
export type ErrorNamespacePath = 'root' | `root.${string}` | 'form' | `form.${string}`
type ErrorOf<V extends FieldValues, P> = P extends FieldPath<V> ? FieldPathError<V, P> | undefined : P extends 'root' ? FieldErrors<V>['root'] : P extends 'form' ? FieldErrors<V>['form'] : GlobalError | undefined

// ---- types of a resolver
export type CriteriaMode = 'firstError' | 'all'
export type ResolverSuccess<T> = { values: T; errors: Record<string, never> }
export type ResolverError<V extends FieldValues = FieldValues> = { values: Record<string, never>; errors: FieldErrors<V> }
export type ResolverResult<V extends FieldValues = FieldValues, T = V> = ResolverSuccess<T> | ResolverError<V>
export interface ResolverOptions<V extends FieldValues> {
  criteriaMode?: CriteriaMode | undefined
  fields: Record<InternalFieldName, Field['_f']>
  names?: FieldName<V>[]
  shouldUseNativeValidation: boolean | undefined
}
export type Resolver<V extends FieldValues = FieldValues, C = Any, T = V> = (values: V, context: C | undefined, options: ResolverOptions<V>) => Promise<ResolverResult<V, T>> | ResolverResult<V, T>
export type Field = { _f: { ref: Ref; name: InternalFieldName; refs?: HTMLInputElement[]; mount?: boolean } & RegisterOptions }

// ---- types of the form
export type Mode = 'onBlur' | 'onChange' | 'onSubmit' | 'onTouched' | 'all'
export type ValidationMode = { [K in Mode]: K }
export type FieldNamesMarkedBoolean<V extends FieldValues> = DeepMap<DeepPartial<V>, boolean>
export type FormState<V extends FieldValues> = {
  isDirty: boolean
  isLoading: boolean
  isSubmitted: boolean
  isSubmitSuccessful: boolean
  isSubmitting: boolean
  isValidating: boolean
  isValid: boolean
  disabled: boolean
  submitCount: number
  defaultValues?: undefined | Readonly<DeepPartial<V>>
  dirtyFields: Partial<Readonly<FieldNamesMarkedBoolean<V>>>
  touchedFields: Partial<Readonly<FieldNamesMarkedBoolean<V>>>
  validatingFields: Partial<Readonly<FieldNamesMarkedBoolean<V>>>
  errors: FieldErrors<V>
  isReady: boolean
}
export type UseFormStateReturn<V extends FieldValues> = FormState<V>
type StateKey = keyof FormState<Any>
export type ReadFormState = Partial<Record<StateKey, boolean | 'all'>> & { values?: boolean }
export type FormStateProxy<V extends FieldValues = FieldValues> = Pick<FormState<V>, 'isDirty' | 'isValidating' | 'isValid'> & { dirtyFields: FieldNamesMarkedBoolean<V>; touchedFields: FieldNamesMarkedBoolean<V>; validatingFields: FieldNamesMarkedBoolean<V>; errors: boolean }
type AsyncDefaultValues<V> = (payload?: unknown) => Promise<V>
export type DefaultValues<V> = V extends AsyncDefaultValues<V> ? DeepPartial<Awaited<V>> : DeepPartial<V>
export type KeepStateOptions = Partial<
  Record<
    'keepDirtyValues' | 'keepErrors' | 'keepDirty' | 'keepValues' | 'keepDefaultValues' | 'keepIsSubmitted' | 'keepIsSubmitSuccessful' | 'keepTouched' | 'keepIsValidating' | 'keepIsValid' | 'keepSubmitCount' | 'keepFieldsRef',
    boolean
  >
>
type ResetAction<V> = (formValues: V) => V
export type UseFormReset<V extends FieldValues> = (values?: DefaultValues<V> | V | ResetAction<V>, keepStateOptions?: KeepStateOptions) => void
export interface UseFormProps<V extends FieldValues = FieldValues, C = Any, T = V> {
  /** When the first check of a field happens. The default is onSubmit. */
  mode?: Mode | undefined
  /** When a field with an error is checked again after the form was sent. The default is onChange. */
  reValidateMode?: Exclude<Mode, 'onTouched' | 'all'> | undefined
  defaultValues?: DefaultValues<V> | AsyncDefaultValues<V> | undefined
  /** Values that come from outside, such as an answer of the server. The form follows them. */
  values?: V | undefined
  errors?: FieldErrors<V> | undefined
  resetOptions?: KeepStateOptions | undefined
  /** Checks all the values at once with a schema: resolver: zodResolver(esquema). */
  resolver?: Resolver<V, C, T> | undefined
  context?: C | undefined
  disabled?: boolean | undefined
  shouldFocusError?: boolean | undefined
  shouldUnregister?: boolean | undefined
  shouldUseNativeValidation?: boolean | undefined
  progressive?: boolean | undefined
  criteriaMode?: CriteriaMode | undefined
  /** Milliseconds before an error appears while the visitor types. */
  delayError?: number | undefined
  formControl?: Omit<UseFormReturn<V, C, T>, 'formState'> | undefined
  validate?: ValidateForm<V> | undefined
}
export type SubmitHandler<V, R = unknown> = (data: V, event?: Any) => R
export type SubmitErrorHandler<V extends FieldValues> = (errors: FieldErrors<V>, event?: Any) => unknown | Promise<unknown>
export type SetValueConfig = Partial<{ shouldValidate: boolean; shouldDirty: boolean; shouldTouch: boolean; delayError: boolean }>
export type TriggerConfig = Partial<{ shouldFocus: boolean; shouldTouch: boolean }>
export type SetFocusOptions = Partial<{ shouldSelect: boolean }>
export type ResetFieldConfig<V extends FieldValues, P extends FieldPath<V> = FieldPath<V>> = Partial<{ keepDirty: boolean; keepTouched: boolean; keepError: boolean; defaultValue: FieldPathValue<V, P> }>
export type ChangeHandler = (event: { target: Any; type?: Any }) => Promise<void | boolean>
export type RefCallBack = (instance: Any) => void
export type UseFormRegisterReturn<P extends InternalFieldName = InternalFieldName> = {
  onChange: ChangeHandler
  onBlur: ChangeHandler
  ref: RefCallBack
  name: P
  min?: string | number
  max?: string | number
  maxLength?: number
  minLength?: number
  pattern?: string
  required?: boolean
  disabled?: boolean
}
type Names<V extends FieldValues> = FieldPath<V> | FieldPath<V>[] | readonly FieldPath<V>[]
export type UseFormRegister<V extends FieldValues> = <P extends FieldPath<V> = FieldPath<V>>(name: P, options?: RegisterOptions<V, P>) => UseFormRegisterReturn<P>
export type UseFormSetFocus<V extends FieldValues> = <P extends FieldPath<V> = FieldPath<V>>(name: P, options?: SetFocusOptions) => void
export type GetValuesConfig = { dirtyFields: boolean; touchedFields?: never } | { touchedFields: boolean; dirtyFields?: never }
export type UseFormGetValues<V extends FieldValues> = {
  (name?: undefined, config?: GetValuesConfig): V
  <P extends FieldPath<V>>(name: P, config?: GetValuesConfig): FieldPathValue<V, P>
  <P extends FieldPath<V>[]>(names: readonly [...P], config?: GetValuesConfig): [...FieldPathValues<V, P>]
}
export type UseFormGetErrors<V extends FieldValues> = {
  (name?: undefined): FieldErrors<V>
  <P extends FieldPath<V> | ErrorNamespacePath>(name: P): ErrorOf<V, P>
  <P extends (FieldPath<V> | ErrorNamespacePath)[]>(names: readonly [...P]): { [K in keyof P]: ErrorOf<V, P[K]> }
}
export type ControllerFieldState = { invalid: boolean; isTouched: boolean; isDirty: boolean; isValidating: boolean; error?: FieldError }
export type UseFormGetFieldState<V extends FieldValues> = <P extends FieldPath<V>>(name: P, formState?: FormState<V>) => { invalid: boolean; isDirty: boolean; isTouched: boolean; isValidating: boolean; error?: FieldPathError<V, P> }
export type UseFormSubscribe<V extends FieldValues> = <P extends readonly FieldPath<V>[]>(payload: {
  name?: readonly [...P] | P[number] | undefined
  formState?: ReadFormState
  callback: (data: Partial<FormState<V>> & { values: V; name?: InternalFieldName; type?: EventType }) => void
  exact?: boolean | undefined
}) => () => void
export type WatchObserver<V extends FieldValues> = (value: DeepPartialSkipArrayKey<V>, info: { name?: FieldPath<V>; type?: EventType; values?: unknown }) => void
export type Subscription = { unsubscribe: Noop }
export type UseFormWatch<V extends FieldValues> = {
  (): V
  <P extends readonly FieldPath<V>[]>(names: readonly [...P], defaultValue?: DeepPartial<V>): FieldPathValues<V, P>
  <P extends FieldPath<V>>(name: P, defaultValue?: FieldPathValue<V, P>): FieldPathValue<V, P>
  (callback: WatchObserver<V>, defaultValues?: DeepPartial<V>): Subscription
}
export type UseFormTrigger<V extends FieldValues> = (name?: Names<V>, options?: TriggerConfig) => Promise<boolean>
export type UseFormClearErrors<V extends FieldValues> = (name?: Names<V> | ErrorNamespacePath) => void
export type UseFormSetValue<V extends FieldValues> = <P extends FieldPath<V> = FieldPath<V>>(name: P, value: FieldPathValue<V, P>, options?: SetValueConfig) => void
export type UseFormSetValues<V extends FieldValues> = (value: Partial<V> | ResetAction<V>, options?: SetValueConfig) => void
export type UseFormSetError<V extends FieldValues> = (name: FieldPath<V> | ErrorNamespacePath, error: ErrorOption, options?: { shouldFocus: boolean }) => void
export type UseFormUnregister<V extends FieldValues> = (name?: Names<V>, options?: Pick<KeepStateOptions, 'keepDirty' | 'keepTouched' | 'keepIsValidating' | 'keepIsValid'> & { keepValue?: boolean; keepDefaultValue?: boolean; keepError?: boolean }) => void
export type UseFormHandleSubmit<V extends FieldValues, T = V> = <R>(onValid: SubmitHandler<T, R>, onInvalid?: SubmitErrorHandler<V>) => (e?: Any) => Promise<Awaited<R> | undefined>
export type UseFormResetField<V extends FieldValues> = <P extends FieldPath<V> = FieldPath<V>>(name: P, options?: ResetFieldConfig<V, P>) => void
export type UseFormResetDefaultValues<V extends FieldValues> = (values: DefaultValues<V> | V, options?: Pick<KeepStateOptions, 'keepDirty' | 'keepIsValid'>) => void
/** What the parts of a form share: <Controller control={control} />. Its content is private. */
export interface Control<V extends FieldValues = FieldValues, C = Any, T = V> {
  register: UseFormRegister<V>
  unregister: UseFormUnregister<V>
  getFieldState: UseFormGetFieldState<V>
  handleSubmit: UseFormHandleSubmit<V, T>
  setError: UseFormSetError<V>
  readonly _formValues: FieldValues
  readonly _defaultValues: Partial<DefaultValues<V>>
  readonly _formState: FormState<V>
  readonly _options: UseFormProps<V, C, T>
}
export interface UseFormReturn<V extends FieldValues = FieldValues, C = Any, T = V> {
  watch: UseFormWatch<V>
  getValues: UseFormGetValues<V>
  getErrors: UseFormGetErrors<V>
  getFieldState: UseFormGetFieldState<V>
  setError: UseFormSetError<V>
  clearErrors: UseFormClearErrors<V>
  setValue: UseFormSetValue<V>
  setValues: UseFormSetValues<V>
  trigger: UseFormTrigger<V>
  formState: FormState<V>
  resetField: UseFormResetField<V>
  reset: UseFormReset<V>
  resetDefaultValues: UseFormResetDefaultValues<V>
  handleSubmit: UseFormHandleSubmit<V, T>
  unregister: UseFormUnregister<V>
  control: Control<V, C, T>
  register: UseFormRegister<V>
  setFocus: UseFormSetFocus<V>
  subscribe: UseFormSubscribe<V>
}

// ---- small tools. The values are never changed in place: who holds the old ones can compare.
const isNil = (value: unknown): value is null | undefined => value === null || value === undefined
const isDate = (value: unknown): value is Date => value instanceof Date
const isList = Array.isArray
const isObject = (value: unknown): value is Tree => typeof value === 'object' && value !== null && !isList(value) && !isDate(value)
const isFiles = (value: unknown): value is FileList => typeof FileList !== 'undefined' && value instanceof FileList
const isFunction = (value: unknown): value is (...given: Any[]) => Any => typeof value === 'function'
export const isEmpty = (value: unknown): boolean => isObject(value) && !Object.keys(value).length
const listOf = <T>(value: T | readonly T[]): T[] => (isList(value) ? [...value] : [value as T])
const unsafe = /^(__proto__|constructor|prototype)$/
const isIndex = (key: string | undefined) => key !== undefined && key !== '' && !Number.isNaN(+key)
/** 'itens[0].nome' is ['itens', '0', 'nome']. */
const partsOf = (path: string) => (/^\w*$/.test(path) ? [path] : path.split(/[.[\]'"]/).filter(Boolean))
const owns = (value: unknown, key: string) => typeof value === 'object' && value !== null && Object.hasOwn(value, key)

/** The value of a name: get(errors, 'cliente.nome'). */
export function get<T = Any>(object: unknown, path?: string | null, fallback?: unknown): T {
  if (!path || !isObject(object)) return fallback as T
  let found: Any = object
  for (const key of partsOf(path)) {
    if (unsafe.test(key)) return fallback as T
    if (isNil(found)) {
      found = undefined
      break
    }
    found = found[key]
  }
  if (found === undefined || found === object) found = object[path]
  return found === undefined ? (fallback as T) : found
}
/** Changes the object: set(errors, 'cliente.nome', { type: 'server' }). */
export function set(object: FieldValues, path: string, value?: unknown): void {
  const parts = partsOf(path)
  let place: Any = object
  parts.forEach((key, index) => {
    if (!place || unsafe.test(key)) {
      place = undefined
      return
    }
    if (index === parts.length - 1) place[key] = value
    else {
      if (!isObject(place[key]) && !isList(place[key])) place[key] = isIndex(parts[index + 1]) ? [] : {}
      place = place[key]
    }
  })
}
// A list of errors also has a root, which is not an item.
const copy = <T>(value: T): T => (isList(value) ? Object.assign(new Array(value.length), value) : { ...value })
function put<T>(tree: T, path: string, value: unknown): T {
  const parts = partsOf(path)
  if (parts.some((key) => unsafe.test(key))) return tree
  const step = (place: Any, index: number): Any => {
    if (index === parts.length) return value
    const key = parts[index] as string
    const next = step(place?.[key], index + 1)
    if (owns(place, key) && Object.is(place[key], next)) return place
    const made = isObject(place) || isList(place) ? copy(place) : isIndex(key) && index ? [] : {}
    ;(made as Tree)[key] = next
    return made
  }
  return step(tree, 0)
}
const isHollow = (value: unknown) => (isList(value) ? !Object.values(value).some((item) => item !== undefined) : isEmpty(value))
/** Without the value, and without the objects that become empty. */
function cut<T>(tree: T, path: string): T {
  const parts = owns(tree, path) ? [path] : partsOf(path)
  const step = (place: Any, index: number): Any => {
    const key = parts[index] as string
    if (!owns(place, key)) return place
    const next = index === parts.length - 1 ? undefined : step(place[key], index + 1)
    if (next !== undefined && next === place[key]) return place
    const made = copy(place)
    if (next === undefined || (isHollow(next) && !isHollow(place[key]))) delete made[key]
    else made[key] = next
    return made
  }
  return step(tree, 0) ?? tree
}
function has(tree: unknown, path: string): boolean {
  let place: Any = tree
  for (const key of partsOf(path)) {
    if (!owns(place, key)) return owns(tree, path)
    place = place[key]
  }
  return true
}
/** Files and objects of a class stay the same. */
export function clone<T>(value: T): T {
  if (typeof value !== 'object' || value === null) return value
  if (isDate(value)) return new Date(value) as T
  if (isList(value)) return Array.from(value, clone) as T
  const kind = Object.getPrototypeOf(value)
  if (kind && kind.constructor !== Object) return value
  const made = Object.create(kind)
  for (const key of Object.keys(value)) made[key] = clone((value as Tree)[key])
  return made
}
/** Two errors are the same when only the input that they point to is another. */
export function same(a: Any, b: Any, errors = false, seen = new Map<unknown, unknown>()): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  if (isDate(a) && isDate(b)) return Object.is(a.getTime(), b.getTime())
  if (isList(a) !== isList(b)) return false
  if (seen.get(a) === b) return true
  seen.set(a, b)
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length || (isList(a) && a.length !== b.length)) return false
  // A file has no keys of its own, so two files are the same only when they are one.
  if (!keys.length && !isList(a) && ![Object.prototype, null].includes(Object.getPrototypeOf(a))) return false
  return keys.every((key) => (errors && key === 'ref') || (Object.hasOwn(b, key) && same(a[key], b[key], errors, seen)))
}
/** Joins another failed rule to the error of a field, for criteriaMode: 'all'. */
export const appendErrors = (name: string, all: boolean, errors: Tree, type: string, message: ValidateResult): Tree => (all ? { ...errors[name], types: { ...errors[name]?.types, [type]: message || true } } : {})

// ---- the inputs
type Rules = Any
interface Entry {
  name: string
  ref: Any
  refs?: Any[] | undefined
  mount: boolean
  /** It already took its first value. */
  known?: boolean | undefined
  /** A component of the project draws it, so its value does not come from an element. */
  controlled?: boolean | undefined
  rules: Rules
}
const isElement = (value: Any): value is HTMLElement => typeof HTMLElement !== 'undefined' && value instanceof (value?.ownerDocument?.defaultView?.HTMLElement ?? HTMLElement)
const isLive = (ref: Any) => isElement(ref) && ref.isConnected
const isChoice = (ref: Any) => ref.type === 'radio' || ref.type === 'checkbox'
const canFocus = (ref: Any) => !!ref?.focus && !ref.disabled && ref.type !== 'hidden'
const inert = (option: Any) => option.disabled || option.closest?.('optgroup[disabled]')

/** The value of an event, or of a component that gives the value itself. */
export const eventValue = (event: Any): Any => {
  const target = isObject(event) && event.target
  if (!target) return event
  return target.type === 'checkbox' ? target.checked : target.type === 'file' ? target.files : target.value
}
const cast = (value: Any, { valueAsNumber, valueAsDate, setValueAs }: Rules) => {
  if (value === undefined) return value
  if (valueAsNumber) return value === '' ? Number.NaN : value ? +value : value
  if (valueAsDate && typeof value === 'string') return new Date(value)
  return setValueAs ? setValueAs(value) : value
}
const checkedValue = (refs: Any[] = []) => {
  const chosen = refs.filter((ref) => ref?.checked && !ref.disabled)
  if (refs.length > 1) return chosen.map((ref) => ref.value)
  if (!chosen[0]) return false
  // A box without a value of its own is only true or false.
  return !chosen[0].attributes || !('value' in chosen[0].attributes) || isNil(chosen[0].value) || chosen[0].value === '' ? true : chosen[0].value
}
const radioValue = (refs: Any[] = []) => refs.filter((ref) => ref?.checked && !ref.disabled).at(-1)?.value ?? null
function readInput({ ref, refs, rules }: Entry) {
  if (ref.type === 'file') return ref.files
  if (ref.type === 'radio') return radioValue(refs)
  if (ref.type === 'select-multiple') return [...ref.selectedOptions].filter((option) => !inert(option)).map((option) => option.value)
  if (ref.type === 'checkbox') return checkedValue(refs)
  return cast(ref.value, rules)
}
function writeInput({ ref, refs }: Entry, value: Any) {
  if (ref.type === 'select-multiple') {
    const chosen = isNil(value) ? [] : listOf(value)
    for (const option of ref.options) option.selected = chosen.includes(option.value)
  } else if (refs) {
    for (const input of refs)
      if (ref.type === 'radio') input.checked = input.value === value
      else if (!input.defaultChecked || !input.disabled) input.checked = isList(value) ? input.value !== undefined && value.includes(input.value) : value === input.value || !!value
  } else if (ref.type === 'file') ref.value = ''
  else {
    const next = isElement(ref) && isNil(value) ? '' : value
    // The same text again would move the cursor in some browsers.
    if (ref.value !== next) ref.value = next
  }
}
/** Did the visitor use the input before the code of the page arrived? */
function isEdited(ref: Any) {
  if (ref.type === 'checkbox') return ref.checked !== ref.defaultChecked
  if (/^select/.test(ref.type)) {
    const options = [...ref.options]
    if (!ref.multiple && ref.size < 2 && !options.some((option) => option.defaultSelected)) return ref.selectedIndex !== options.findIndex((option) => !inert(option))
    return options.some((option) => option.selected !== option.defaultSelected)
  }
  return !/^(radio|range|color)$/.test(ref.type) && 'defaultValue' in ref && ref.value !== ref.defaultValue
}

// ---- the rules of one field
const ruleOf = (rule: Any): { value: Any; message: string } => (isObject(rule) && !(rule instanceof RegExp) ? (rule as Any) : { value: rule, message: '' })
async function checkField(entry: Entry, value: Any, values: Any, all: boolean, native: boolean, asList: boolean): Promise<FieldError | undefined> {
  const { ref, refs, rules, controlled } = entry
  const { required, min, max, minLength, maxLength, pattern, validate, valueAsNumber } = rules
  const input = refs ? refs[0] : ref
  let error: Any
  const show = (message: string) => {
    if (!native || !isFunction(input.reportValidity)) return
    for (const each of refs ?? [input]) each.setCustomValidity?.(message)
    ;(refs?.find((each) => !each.disabled && isFunction(each.reportValidity)) ?? input).reportValidity()
  }
  /** true when there is nothing more to check. */
  const fail = (type: string, message: string, at: Any) => {
    error = { type, message, ref: at, ...error, ...(all && { types: { ...error?.types, [type]: message || true } }) }
    if (!all) show(message)
    return !all
  }
  const isRadio = !controlled && ref.type === 'radio'
  const isCheck = !controlled && ref.type === 'checkbox'
  const none = ((valueAsNumber || ref.type === 'file') && ref.value === undefined && value === undefined) || (isElement(ref) && (ref as Any).value === '' && !controlled) || value === '' || ((isList(value) || isFiles(value)) && !value.length)
  const missing = asList ? !isList(value) || !value.length : (!(isRadio || isCheck) && (none || isNil(value))) || value === false || (isCheck && ((chosen) => chosen === false || (isList(chosen) && !chosen.length))(checkedValue(refs))) || (isRadio && radioValue(refs) === null)
  if (required && missing) {
    const rule = typeof required === 'string' ? { value: true, message: required } : ruleOf(required)
    if (rule.value && fail('required', rule.message, input)) return error
  }
  if (!none && !(isNil(min) && isNil(max))) {
    const [low, high] = [ruleOf(min), ruleOf(max)]
    let under = false
    let over = false
    if (!isNil(value) && !isDate(value) && !Number.isNaN(+value)) {
      const number = (!controlled && ref.valueAsNumber) || (value ? +value : value)
      over = !isNil(high.value) && number > high.value
      under = !isNil(low.value) && number < low.value
    } else if (value) {
      const time = (text: string) => new Date(`${new Date().toDateString()} ${text}`)
      const moment = (text: string): Any => (ref.type === 'time' ? time(text) : ref.type === 'week' ? text : new Date(text))
      const now: Any = /^(time|week)$/.test(ref.type) ? moment(value) : (!controlled && ref.valueAsDate) || new Date(value)
      const [first, last] = [low.value, high.value].map((limit) => (typeof limit === 'string' ? moment(limit) : undefined))
      over = last !== undefined && now > last
      under = first !== undefined && now < first
      // From 22:00 to 06:00 passes midnight.
      if (ref.type === 'time' && first > last) [over, under] = [over && under, false]
    }
    if ((over || under) && (over ? fail('max', high.message, ref) : fail('min', low.message, ref))) return error
  }
  if (!none && (typeof value === 'string' || (asList && isList(value)))) {
    const [short, long] = [ruleOf(minLength), ruleOf(maxLength)]
    const over = !isNil(long.value) && value.length > +long.value
    const under = !isNil(short.value) && value.length < +short.value
    if ((over || under) && (over ? fail('maxLength', long.message, ref) : fail('minLength', short.message, ref))) return error
  }
  if (pattern && !none && typeof value === 'string') {
    const rule = ruleOf(pattern)
    if (rule.value instanceof RegExp && !value.match(rule.value) && fail('pattern', rule.message, ref)) return error
  }
  if (validate)
    for (const [type, run] of isFunction(validate) ? [['validate', validate] as const] : Object.entries(validate as Tree)) {
      const result = await run(value, values)
      const wrong = typeof result === 'string' || result === false || (isList(result) && !!result.length && result.every((item) => typeof item === 'string'))
      if (wrong && fail(type, typeof result === 'string' ? result : '', input)) return error
    }
  show(error?.message ?? '')
  return error
}

// ---- which fields differ from the start
type Leaf = (path: string) => boolean
const isBranch = (value: unknown): value is Tree => isList(value) || (isObject(value) && !Object.values(value).some(isFunction))
function differs(before: Any, now: Any, path: string, leaf: Leaf, known = true): Any {
  const whole = path !== '' && leaf(path)
  const [had, holds] = [isBranch(before) && !whole, isBranch(now) && !whole]
  if (!had && (!holds || known)) return same(before, now) ? undefined : true
  const [old, next] = [had ? before : {}, holds ? now : {}]
  const made: Any = isList(holds ? now : before) ? [] : {}
  for (const key of new Set([...Object.keys(next), ...Object.keys(old)])) {
    const found = differs(old[key], next[key], path ? `${path}.${key}` : key, leaf, owns(old, key))
    if (found !== undefined || isList(made)) made[key] = found
  }
  return isHollow(made) && path ? undefined : made
}
const picked = (marks: Any, values: Any): Any => {
  const made: Any = isList(marks) ? [] : {}
  for (const [key, mark] of Object.entries(marks)) if (mark) made[key] = isBranch(mark) && values[key] ? picked(mark, values[key]) : values[key]
  return made
}

// ---- who listens
type Keys = Set<StateKey>
export interface Change {
  keys: Keys
  name?: string | undefined
  /** Lists that hold the field: a change of itens.0.nome is also one of itens.0. */
  inside?: string[] | undefined
  type?: EventType | undefined
  values?: boolean | undefined
  /** The whole form started again. */
  all?: boolean | undefined
  /** The inputs gave their first values. */
  first?: boolean | undefined
}
const under = (name: string, parent: string) => name.startsWith(`${parent}.`)
export function concerns(wanted: string | readonly string[] | undefined, { name, inside = [] }: Change, exact?: boolean): boolean {
  if (!wanted?.length || !name) return true
  return listOf(wanted).some((mine) => [name, ...inside].some((other) => mine === other || under(mine, other) || (!exact && (mine.startsWith(other) || other.startsWith(mine)))))
}
export const stateKeys = ['isDirty', 'isLoading', 'isSubmitted', 'isSubmitSuccessful', 'isSubmitting', 'isValidating', 'isValid', 'disabled', 'submitCount', 'defaultValues', 'dirtyFields', 'touchedFields', 'validatingFields', 'errors', 'isReady'] as const satisfies readonly StateKey[]
const started = (): FormState<Any> => ({ isDirty: false, isLoading: false, isSubmitted: false, isSubmitSuccessful: false, isSubmitting: false, isValidating: false, isValid: false, disabled: false, submitCount: 0, defaultValues: undefined, dirtyFields: {}, touchedFields: {}, validatingFields: {}, errors: {}, isReady: false })

type Moves = (number | undefined)[]
const moved = (list: unknown, from: Moves) => {
  if (!isList(list)) return list
  const made = from.map((index) => (index === undefined ? undefined : list[index]))
  while (made.length && made.at(-1) === undefined) made.pop()
  const { root } = list as Tree
  return root ? Object.assign(made, { root }) : made
}
/** What the hooks and the components use of a form. */
export type Core = ReturnType<typeof createCore>
const cores = new WeakMap<object, Core>()
export const coreOf = (control: object | null | undefined): Core => {
  const core = control && cores.get(control)
  if (!core) throw new Error('This part needs a form: give it control={control}, or put it inside <FormProvider {...form}>.')
  return core
}

function createCore(given: UseFormProps<Any, Any, Any>) {
  let options: UseFormProps<Any, Any, Any> = given
  const loads = isFunction(given.defaultValues)
  const first = given.values ?? given.defaultValues
  let defaults: Tree = isObject(first) ? clone(first) : {}
  let values: Tree = given.shouldUnregister ? {} : clone(defaults)
  let state: FormState<Any> = { ...started(), isLoading: loads, errors: clone(given.errors) ?? {}, disabled: !!given.disabled, defaultValues: defaults }
  let entries = new Map<string, Entry>()
  let arrays = new Set<string>()
  let disabled = new Set<string>()
  let gone = new Set<string>()
  /** The names that watch() read while the form was drawn. */
  let watched = new Set<string>()
  let watchedAll = false
  let mounted = false
  let keepValid = false
  /** Lists that changed and were not drawn again yet, with the size they had. */
  const acting = new Map<string, number>()
  let focus = ''
  let ids = 0
  /** The id of each row, by the name of the list. */
  const rowIds = new Map<string, string[]>()
  /** A reset makes old answers useless. */
  let epoch = 0
  let turn = 0
  const forgotten = new Map<string, number>()
  const delays = new Map<string, { timer: ReturnType<typeof setTimeout>; show: () => void }>()
  const tracked = new Map<string, number>()
  const listeners = new Set<(change: Change) => void>()
  const lists = new Set<(name?: string) => void>()

  const isLeaf: Leaf = (path) => entries.has(path) && !arrays.has(path)
  const allErrors = () => options.criteriaMode === 'all'
  const follows = (...keys: StateKey[]) => keys.some((key) => tracked.get(key))
  const source = () => (mounted ? values : defaults)
  const isDirtyNow = () => !same(source(), defaults)
  const dirtyTree = () => differs(defaults, values, '', isLeaf) ?? {}
  const isWatched = (name?: string) => watchedAll || (name ? [...watched].some((mine) => mine === name || under(mine, name) || under(name, mine)) : !!watched.size)
  const insideLists = (name: string) => {
    const parts = name.split('.')
    return parts.flatMap((part, index) => (index && isIndex(part) && arrays.has(parts.slice(0, index).join('.')) && index < parts.length - 1 ? [parts.slice(0, index + 1).join('.')] : []))
  }
  const inList = (name: string) => name.split('.').some((part, index, parts) => isIndex(part) && arrays.has(parts.slice(0, index).join('.')))

  function tell(patch: Partial<FormState<Any>>, change: Omit<Change, 'keys'> = {}, before?: Keys) {
    const keys = keep(patch, before)
    if (keys.size || change.values || change.all) for (const listen of [...listeners]) listen({ ...change, keys })
  }
  /** Changes the state without a word. tell() takes the keys later, so one key press draws only once. */
  function keep(patch: Partial<FormState<Any>>, before?: Keys): Keys {
    const keys: Keys = new Set(before)
    let changed = false
    for (const key of Object.keys(patch) as StateKey[]) if (!same(state[key], patch[key], key === 'errors')) {
        keys.add(key)
        changed = true
      }
    if (changed) state = { ...state, ...patch }
    return keys
  }
  function track(key: string) {
    const count = tracked.get(key) ?? 0
    tracked.set(key, count + 1)
    // Nobody read it until now, so it was not kept up to date.
    if (!count && key === 'isDirty' && mounted) state = { ...state, isDirty: isDirtyNow() }
    // A component that React takes away and puts back at once must not find another answer.
    return () => key !== 'isDirty' && tracked.set(key, Math.max(0, (tracked.get(key) ?? 0) - 1))
  }

  // ---- checks
  const isStale = (name: string, since: number) => (forgotten.get(name) ?? -1) > since
  const forget = (names: Iterable<string>) => {
    turn++
    for (const name of names) forgotten.set(name, turn)
  }
  function validating(names: Iterable<string>, on: boolean) {
    if (options.disabled || !follows('isValidating', 'validatingFields')) return
    let marks: Any = state.validatingFields
    for (const name of names) marks = on ? put(marks, name, true) : cut(marks, name)
    tell({ validatingFields: marks, isValidating: !isEmpty(marks) })
  }
  /** Says that fields are being checked, but only when the answer does not come at once. */
  function busy(names: Iterable<string>) {
    const all = [...names]
    const timer = setTimeout(validating, 0, all, true)
    return (rest = all) => {
      clearTimeout(timer)
      validating(rest, false)
    }
  }
  function resolve(names: string[] | undefined, quiet: boolean) {
    const fields: Tree = {}
    const wanted = names ?? [...entries.keys()]
    for (const name of wanted) {
      const entry = entries.get(name)
      if (entry) set(fields, name, { ...entry.rules, name, mount: entry.mount, ref: entry.ref, ...(entry.refs && { refs: entry.refs }) })
    }
    return (options.resolver as Resolver)(values, options.context, { criteriaMode: options.criteriaMode, names: wanted, fields, shouldUseNativeValidation: options.shouldUseNativeValidation && !quiet })
  }
  const check = (entry: Entry, quiet = false) => (entry.mount && !disabled.has(entry.name) ? checkField(entry, get(values, entry.name), values, allErrors(), !!options.shouldUseNativeValidation && !quiet, arrays.has(entry.name)) : undefined)
  const waits = ({ rules: { validate } }: Entry) => (isFunction(validate) ? [validate] : Object.values((validate ?? {}) as Tree)).some((run) => run.constructor.name === 'AsyncFunction')
  /** The error of a list goes next to the errors of its items. */
  const errorsWith = (errors: Any, name: string, error: Any): Any => {
    if (!arrays.has(name) || (isList(error) && error)) return error ? put(errors, name, error) : cut(errors, name)
    const items = get(errors, name)
    if (error) return put(errors, name, Object.assign(isList(items) ? copy(items) : [], { root: error.root ?? error }))
    return cut(errors, `${name}.root`)
  }
  let formTurn = 0
  /** The rule of the whole form, in the option validate. */
  async function checkForm(eventType: ValidateFormEventType, name?: Any, quiet = false): Promise<boolean> {
    if (!options.validate) return true
    const [round, mine] = [epoch, quiet ? formTurn : ++formTurn]
    const result: Any = await options.validate({ formValues: values, formState: state, name, eventType })
    if (round !== epoch || (eventType !== 'submit' && mine !== formTurn)) return true
    const wrong = isObject(result) ? Object.entries(result).filter(([, error]) => error) : []
    const valid = isObject(result) ? !wrong.length : !(typeof result === 'string' || !result)
    if (quiet) return valid
    let errors: Any = cut(state.errors, 'form')
    for (const [key, error] of wrong) errors = put(errors, `form.${key}`, { message: typeof error.message === 'string' ? error.message : '', type: error.type || 'validate' })
    if (!valid && !wrong.length) errors = put(errors, 'form', { message: result || '', type: 'validate' })
    tell({ errors, ...(!valid && { isValid: false }) }, { name: 'form' })
    return valid
  }
  async function checkAll(list: Iterable<Entry>, quiet = false): Promise<boolean> {
    let valid = true
    const round = epoch
    for (const entry of list) {
      const { name } = entry
      const done = waits(entry) && busy([name])
      const since = turn
      const error = await check(entry, quiet)
      if (done) done(round !== epoch || isStale(name, since) ? [] : undefined)
      if (round !== epoch) return valid
      if (!entries.has(name) || isStale(name, since)) continue
      if (error) valid = false
      if (quiet && error) break
      if (!quiet) {
        undelay(name)
        const errors = errorsWith(state.errors, name, error)
        // Who draws hears of all the errors at the end.
        state = { ...state, errors }
        if (error && options.shouldUseNativeValidation) break
      }
    }
    return valid
  }
  let validTurn = 0
  let validSoon = false
  /** Checks again if the form is valid, without showing errors. Many calls in a row make one check. */
  function updateValid(always = false) {
    if (keepValid || options.disabled || !(always || follows('isValid')) || validSoon) return
    validSoon = true
    queueMicrotask(async () => {
      validSoon = false
      const [mine, round] = [++validTurn, epoch]
      let valid: boolean
      if (options.resolver) {
        const done = busy(entries.keys())
        valid = isEmpty((await resolve(undefined, true)).errors)
        done(mine === validTurn ? undefined : [])
      } else valid = (await checkForm('valid', undefined, true)) && (await checkAll([...entries.values()], true))
      if (round !== epoch) updateValid(always)
      else if (mine === validTurn) tell({ isValid: valid })
    })
  }
  const undelay = (name: string) => {
    for (const [key, { timer }] of delays)
      if (key === name || under(key, name)) {
        clearTimeout(timer)
        delays.delete(key)
      }
  }
  const undelayAll = () => {
    for (const key of [...delays.keys()]) undelay(key)
  }
  function delay(name: string, error: Any) {
    undelay(name)
    const show = () => {
      undelay(name)
      tell({ errors: put(state.errors, name, error) }, { name })
    }
    delays.set(name, { show, timer: setTimeout(show, options.delayError) })
  }

  // ---- values
  function mark(name: string, value: Any, { dirty = false, touch = false }): Partial<FormState<Any>> {
    const patch: Partial<FormState<Any>> = {}
    if (options.disabled && !dirty) return patch
    if (dirty) {
      const before = get(defaults, name)
      const pristine = same(before, value)
      const change = pristine ? undefined : !isLeaf(name) && isBranch(before) ? (differs(before, value, name, isLeaf) ?? true) : true
      if (follows('isDirty')) patch.isDirty = !pristine || isDirtyNow()
      const marks = change ? put(state.dirtyFields, name, change) : cut(state.dirtyFields, name)
      patch.dirtyFields = staleDirt || (pristine && (patch.isDirty ?? isDirtyNow())) ? dirtyTree() : marks
      staleDirt = false
    }
    if (touch && !get(state.touchedFields, name)) patch.touchedFields = put(state.touchedFields, name, true)
    return patch
  }
  /** A row that left the list, or whose object became null, may still draw once: its value must not come back. */
  function isLost(name: string) {
    const parts = partsOf(name)
    let now: Any = values
    let before: Any = defaults
    /** The row had another content before the list changed, so its first values are not for this one. */
    let reused = false
    for (const [index, key] of parts.entries()) {
      if (index && now === null && before !== null) return true
      const size = acting.get(parts.slice(0, index).join('.'))
      if (size !== undefined && isList(now)) {
        reused = +key < size
        if (reused && +key >= now.length) return true
      }
      now = now?.[key]
      before = before?.[key]
      if (reused && now === undefined) return true
    }
    return false
  }
  const isPastEnd = (name: string) => {
    let place: Any = values
    return partsOf(name).some((key) => {
      const past = isList(place) && +key >= place.length
      place = place?.[key]
      return past
    })
  }
  /** Joins the value of the form and the one of the input. */
  function connect(entry: Entry, given?: Any, ref?: Any) {
    const { name } = entry
    if (isLost(name)) return
    const absent = get(values, name) === undefined
    const value = get(values, name, given === undefined ? get(defaults, name) : given)
    const early = ref && !state.isReady && isEdited(ref)
    if (!ref || value === undefined || ref.defaultChecked || early) {
      const next = ref ? readInput(entry) : clone(value)
      if (next !== undefined || !isPastEnd(name)) {
        if (follows('dirtyFields') && !same(get(values, name), next)) staleDirt = true
        values = put(values, name, next)
        if (early) state = { ...state, ...mark(name, next, { dirty: true }) }
      }
    } else {
      if (!entry.rules.disabled) values = put(values, name, cast(value, entry.rules))
      writeInput(entry, value)
    }
    if (!mounted || acting.size) return
    updateValid()
    // This may be the middle of a drawing.
    if (absent && state.isDirty && follows('isDirty') && !isDirtyNow()) queueMicrotask(() => isDirtyNow() || tell({ isDirty: false }))
    if (absent && options.shouldUnregister && get(values, name) !== undefined) late = true
  }
  /** An input brought a value that the start did not have. */
  let staleDirt = false
  let late = false
  function register(name: string, rules: Rules = {}) {
    let entry = entries.get(name)
    const again = !!entry && !entry.mount && !attaching
    if (entry) {
      entry.rules = { ...(entry.rules.shouldUnregister !== undefined && { shouldUnregister: entry.rules.shouldUnregister }), ...rules }
      entry.mount = true
      if (again) {
        entry.ref = { name }
        entry.refs = undefined
      }
    } else entries.set(name, (entry = { name, ref: { name }, mount: true, rules }))
    disable(name, typeof rules.disabled === 'boolean' ? rules.disabled : options.disabled)
    if (again || !entry.known) {
      entry.known = true
      connect(entry, rules.value)
    }
    const text = (rule: Any) => {
      const value = isObject(rule) && !(rule instanceof RegExp) ? rule.value : rule
      return value instanceof RegExp ? value.source : value
    }
    return {
      ...((typeof rules.disabled === 'boolean' || typeof options.disabled === 'boolean') && { disabled: rules.disabled || options.disabled }),
      ...(options.progressive && { required: !!text(rules.required), min: text(rules.min), max: text(rules.max), minLength: text(rules.minLength), maxLength: text(rules.maxLength), pattern: text(rules.pattern) }),
      name,
      onChange,
      onBlur: onChange,
      ref: (element: Any) => attach(name, rules, element),
    }
  }
  let attaching = false
  function attach(name: string, rules: Rules, element: Any) {
    if (!element) {
      const entry = entries.get(name)
      if (entry) entry.mount = false
      if (options.shouldUnregister || rules.shouldUnregister) if (!(inList(name) && acting.size)) gone.add(name)
      return
    }
    attaching = true
    register(name, rules)
    attaching = false
    const entry = entries.get(name) as Entry
    const input = (element.value === undefined && element.querySelectorAll?.('input,select,textarea')[0]) || element
    if (isChoice(input)) {
      const refs = entry.refs ?? []
      if (refs.includes(input)) return
      // With a list as the first value, one box alone also gives a list.
      entry.refs = [...refs.filter(isLive), input, ...(isList(get(defaults, name)) ? [{}] : [])]
      entry.ref = { type: input.type, name }
    } else {
      if (entry.ref === input) return
      entry.ref = input
      entry.refs = undefined
    }
    connect(entry, undefined, input)
  }
  function disable(name: string, off: boolean | undefined) {
    if (disabled.has(name) === !!off) return
    if (off) disabled.add(name)
    else disabled.delete(name)
    if (mounted && !acting.size) updateValid()
  }
  function assign(name: string, value: Any, config: SetValueConfig = {}, silent = false) {
    const next = clone(value)
    const unchanged = same(get(values, name), next)
    if (!unchanged) values = put(values, name, next)
    let patch: Partial<FormState<Any>> = {}
    let rowsChanged = false
    const step = (path: string, part: Any) => {
      const entry = entries.get(path)
      const branch = !entry && [...entries.keys()].some((key) => under(key, path))
      if (arrays.has(path)) {
        // Its rows are drawn again, and the new inputs take the values.
        rowsChanged = true
        for (const list of [...lists]) list(path)
        return
      }
      if (!isDate(part) && (isObject(part) || isList(part)) && branch && !isHollow(part)) {
        for (const key of Object.keys(part)) step(`${path}.${key}`, (part as Any)[key])
        return
      }
      if (entry) {
        const real = cast(part, entry.rules)
        if (!entry.rules.disabled) values = put(values, path, real)
        writeInput(entry, part)
        part = real
        for (const child of entries.values()) if (under(child.name, path)) writeInput(child, get(values, child.name))
      }
      if (config.shouldDirty || config.shouldTouch) {
        state = { ...state, ...patch }
        patch = { ...patch, ...mark(path, part, { dirty: !!config.shouldDirty, touch: !!config.shouldTouch }) }
      }
    }
    const before = state
    step(name, next)
    if (rowsChanged && config.shouldDirty) patch = { ...patch, dirtyFields: dirtyTree(), isDirty: isDirtyNow() }
    state = before
    if (!silent) tell(patch, { name, inside: insideLists(name), values: !unchanged })
    else state = { ...state, ...patch }
    if (config.shouldValidate) {
      void trigger(name, { delayError: !!config.delayError })
      const deps = entries.get(name)?.rules.deps
      if (deps?.length) void trigger(deps)
    }
  }
  function assignAll(given: Any, config: SetValueConfig = {}) {
    const next = isFunction(given) ? given(values) : given
    if (same(values, next) && !config.shouldValidate && !config.shouldDirty && !config.shouldTouch) return
    const before = state
    for (const name of Object.keys(next)) assign(name, next[name], { ...config, shouldValidate: false }, true)
    const after = state
    state = before
    tell({ dirtyFields: after.dirtyFields, touchedFields: after.touchedFields, isDirty: after.isDirty }, { values: true, all: true })
    if (config.shouldValidate) {
      void trigger(Object.keys(next))
      updateValid()
    }
  }

  // ---- what the visitor does
  const onChange = async (event: Any): Promise<void> => {
    mounted = true
    const { target } = event
    let name: string = target.name
    const entry = entries.get(name)
    if (!entry) return
    keepValid = false
    const { rules } = entry
    const value = target.type ? readInput(entry) : eventValue(event)
    const blur = event.type === 'blur' || event.type === 'focusout'
    const [round, since] = [epoch, turn]
    const { isSubmitted } = state
    const mode = (isSubmitted ? options.reValidateMode : options.mode) ?? (isSubmitted ? 'onChange' : 'onSubmit')
    const ruled = rules.required || ['min', 'max', 'minLength', 'maxLength'].some((key) => rules[key] !== undefined) || rules.pattern || rules.validate
    const free = !(entry.mount && ruled) && !options.validate && !options.resolver && !get(state.errors, name) && !rules.deps
    const touched = blur || get(state.touchedFields, name)
    const skip = free || (options.mode !== 'all' && (mode === 'onSubmit' || (!isSubmitted && mode === 'onTouched' ? !touched : mode === 'onBlur' ? !blur : mode === 'onChange' && blur)))
    let hurry = false
    values = put(values, name, clone(value))
    if (!blur) rules.onChange?.(event)
    else if (!target.readOnly) {
      rules.onBlur?.(event)
      hurry = delays.has(name)
      delays.get(name)?.show()
    }
    const pending = keep(mark(name, value, { dirty: !blur, touch: blur }))
    const where = name
    const release = () => tell({}, { name: where }, pending)
    if (!blur) tell({}, { name, inside: insideLists(name), type: event.type, values: true }, skip ? pending : undefined)
    else if (skip) release()
    if (skip) {
      if ((!free || !state.isValid) && (options.mode === 'onBlur') === blur) updateValid()
      return
    }
    if (!options.resolver && options.validate) await checkForm(event.type, name)
    const outdated = () => round !== epoch || !entries.has(name) || isStale(name, since) || !same(value, get(values, name, value))
    if (round !== epoch) return
    let error: Any
    // The answer is for a value that is no longer there.
    const stale = () => outdated() && (release(), true)
    let isValid: boolean | undefined
    if (options.resolver) {
      const done = busy([name])
      const { errors } = await resolve([name], false)
      done(round !== epoch || isStale(name, since) ? [] : undefined)
      if (round !== epoch) return
      if (stale()) return
      // The error may belong to a group, such as the pair of passwords, and not to the field.
      name = errorPlace(state.errors, name)
      name = errorPlace(errors, name)
      error = errorAt(errors, name)
      isValid = isEmpty(errors)
    } else {
      const mine = ++validTurn
      const done = busy([name])
      error = await check(entry)
      done(round !== epoch || isStale(name, since) ? [] : undefined)
      if (round !== epoch) return
      if (stale()) return
      if (error) isValid = false
      else if (follows('isValid')) {
        isValid = (await checkForm('valid', name, true)) && (await checkAll([...entries.values()], true))
        if (stale()) return
        if (mine !== validTurn) isValid = undefined
      }
    }
    if (rules.deps?.length) void trigger(rules.deps)
    const valid = isValid !== undefined && follows('isValid') ? { isValid } : {}
    if (options.delayError && error) {
      if (!same(get(state.errors, name), error, true)) delay(name, error)
      tell(valid, { name }, pending)
      if (hurry) delays.get(name)?.show()
    } else {
      undelay(name)
      tell({ ...valid, errors: error ? put(state.errors, name, error) : cut(state.errors, name) }, { name }, pending)
    }
  }
  const errorAt = (errors: Any, name: string) => {
    const error = get(errors, name)
    return error && (error.type || error.message || isList(error)) ? error : undefined
  }
  const errorPlace = (errors: Any, name: string): string => {
    if (errorAt(errors, name)) return name
    const parts = name.split('.')
    while (parts.pop() && parts.length) {
      const parent = parts.join('.')
      const error = get(errors, parent)
      // The group shows its own error only when all of it is checked.
      if (entries.has(parent) || !isIndex(name.split('.')[parts.length])) return name
      if (error?.type) return parent
      if (error?.root?.type) return `${parent}.root`
    }
    return name
  }
  const within = (name: string) => [...entries.values()].filter((entry) => entry.name === name || under(entry.name, name))
  const focusFirst = (names?: string[]) => {
    const list = names ? names.flatMap(within) : [...entries.values()]
    for (const entry of list) {
      const input = entry.refs?.find((ref) => !ref.disabled) ?? entry.ref
      if (get(state.errors, entry.name) && canFocus(input)) return input.focus()
    }
  }
  const focusError = () => {
    if (options.shouldFocusError !== false && !options.shouldUseNativeValidation) focusFirst()
  }
  async function trigger(name?: Any, config: Any = {}): Promise<boolean> {
    keepValid = false
    const names: string[] | undefined = name === undefined ? undefined : listOf(name)
    const round = epoch
    let isValid: boolean | undefined
    let result: boolean
    const before = state.errors
    if (options.resolver) {
      const since = turn
      const known = names?.filter((each) => within(each).length)
      const done = busy(names ?? entries.keys())
      let { errors }: Any = await resolve(names, false)
      done(round !== epoch ? [] : [...(names ?? entries.keys())].filter((each) => !isStale(each, since)))
      if (round !== epoch) return names ? !names.some((each) => get(errors, each)) : isEmpty(errors)
      if (names) {
        let next: Any = state.errors
        for (const each of names) {
          if (isStale(each, since) || (known?.includes(each) && !within(each).length)) {
            errors = cut(errors, each)
            continue
          }
          undelay(each)
          const error = get(errors, each)
          const onlyRoot = arrays.has(each) && isObject(error) && !Object.keys(error).some(isIndex)
          next = onlyRoot ? errorsWith(next, each, error) : errorAt(errors, each) || (isObject(error) && within(each).some((entry) => entry.name !== each)) ? put(next, each, error) : cut(next, each)
        }
        state = { ...state, errors: next }
      } else {
        undelayAll()
        for (const each of entries.keys())
          if (isStale(each, since)) {
            const old = get(state.errors, each)
            errors = old ? put(errors, each, old) : cut(errors, each)
          }
        state = { ...state, errors }
      }
      isValid = isEmpty(errors)
      result = names ? !names.some((each) => get(errors, each)) : isValid
    } else if (names) {
      const whole = await checkForm('trigger', name)
      result = (await checkAll(new Set(names.flatMap(within)))) && whole
      if (result || state.isValid) updateValid()
    } else {
      const whole = await checkForm('trigger')
      result = isValid = (await checkAll([...entries.values()])) && whole
    }
    if (round !== epoch) return result
    let { errors } = state
    if (config.delayError && options.delayError && typeof name === 'string') {
      const error = get(errors, name)
      undelay(name)
      if (error) {
        errors = cut(errors, name)
        delay(name, error)
      }
    }
    let { touchedFields } = state
    if (config.shouldTouch) for (const entry of names ? names.flatMap(within) : entries.values()) if (!arrays.has(entry.name)) touchedFields = put(touchedFields, entry.name, true)
    state = { ...state, errors: before }
    tell({ errors, touchedFields, ...(isValid !== undefined && (options.resolver || !names) && { isValid }) }, typeof name === 'string' ? { name } : {})
    if (config.shouldFocus && !result) focusFirst(names)
    return result
  }
  const submit = (onValid: Any, onInvalid?: Any) => async (event?: Any) => {
    event?.preventDefault?.()
    event?.persist?.()
    const round = epoch
    let data: Any = clone(values)
    tell({ isSubmitting: true })
    const before = state.errors
    try {
      if (options.resolver) {
        const done = busy(entries.keys())
        const answer: Any = await resolve(undefined, false)
        done(round !== epoch ? [] : undefined)
        if (round !== epoch) return undefined
        undelayAll()
        state = { ...state, errors: answer.errors }
        data = clone(answer.values)
      } else {
        await checkForm('submit')
        await checkAll([...entries.values()])
        if (round !== epoch) return undefined
        state = { ...state, errors: cut(state.errors, 'root') }
      }
    } catch (error) {
      if (round === epoch) tell({ isSubmitting: false })
      throw error
    }
    for (const name of disabled) data = cut(data, name)
    const { errors } = state
    state = { ...state, errors: before }
    tell({ errors })
    let result: Any
    let failure: { error: unknown } | undefined
    if (isEmpty(errors)) {
      try {
        result = await onValid(data, event)
      } catch (error) {
        failure = { error }
      }
    } else {
      try {
        await onInvalid?.({ ...errors }, event)
      } catch (error) {
        if (round === epoch) tell({ isSubmitting: false })
        throw error
      }
      if (round === epoch) {
        focusError()
        setTimeout(focusError)
      }
    }
    if (round === epoch) tell({ isSubmitted: true, isSubmitting: false, isSubmitSuccessful: isEmpty(state.errors) && !failure, submitCount: state.submitCount + 1 })
    if (failure) throw failure.error
    return result
  }

  // ---- errors that the project gives
  const quietInputs = (names?: string[]) => {
    if (options.shouldUseNativeValidation) for (const entry of names ? names.flatMap(within) : entries.values()) for (const ref of entry.refs ?? [entry.ref]) ref?.setCustomValidity?.('')
  }
  function clearErrors(name?: Any) {
    const names: string[] | undefined = name === undefined ? undefined : listOf(name)
    quietInputs(names)
    if (!names) undelayAll()
    let errors: Any = names ? state.errors : {}
    for (const each of names ?? []) {
      undelay(each)
      errors = cut(errors, each)
    }
    tell({ errors }, names?.length === 1 ? { name: names[0] } : {})
  }
  function setError(name: string, error: ErrorOption, config?: { shouldFocus?: boolean }) {
    undelay(name)
    const entry = entries.get(name)
    const { ref: _ref, message: _message, type: _type, types: _types, ...rest } = get(state.errors, name) ?? {}
    tell({ errors: put(state.errors, name, { ...rest, ...error, ref: entry?.ref }), isValid: false }, { name })
    if (config?.shouldFocus) (entry?.refs ? (entry.refs.find((ref) => !ref.disabled) ?? entry.refs[0]) : entry?.ref)?.focus?.()
  }

  // ---- leaving and starting again
  function unregister(name?: Any, config: Any = {}) {
    const asked: string[] = name === undefined ? [...entries.keys()] : listOf(name)
    const names = new Set([...asked, ...[...entries.keys()].filter((key) => asked.some((parent) => under(key, parent)))])
    if (!names.size) return
    forget(names)
    let { errors, dirtyFields, touchedFields, validatingFields }: Any = state
    for (const each of names) {
      entries.delete(each)
      arrays.delete(each)
      disabled.delete(each)
      if (!config.keepIsValidating) validatingFields = cut(validatingFields, each)
      if (!config.keepValue) values = cut(values, each)
      if (!config.keepError) {
        undelay(each)
        errors = cut(errors, each)
      }
      if (!config.keepDirty) dirtyFields = cut(dirtyFields, each)
      if (!config.keepTouched) touchedFields = cut(touchedFields, each)
      if (!options.shouldUnregister && !config.keepDefaultValue) defaults = cut(defaults, each)
    }
    tell({ errors, dirtyFields, touchedFields, validatingFields, isValidating: !isEmpty(validatingFields), defaultValues: defaults, ...(!config.keepDirty && { isDirty: isDirtyNow() }) }, { values: true, all: true })
    if (!config.keepIsValid) updateValid()
  }
  function removeGone() {
    const names = [...gone].filter((name) => {
      const entry = entries.get(name)
      return entry && !(entry.refs ?? [entry.ref]).some(isLive)
    })
    gone = new Set()
    if (names.length) unregister(names)
  }
  function resetField(name: string, config: Any = {}) {
    if (!within(name).length) return
    forget([name, ...within(name).map((entry) => entry.name)])
    const before = state
    if (config.defaultValue !== undefined) {
      defaults = put(defaults, name, clone(config.defaultValue))
      assign(name, config.defaultValue)
    } else assign(name, get(defaults, name))
    let { touchedFields, dirtyFields, errors, validatingFields, isDirty } = state as Any
    validatingFields = cut(validatingFields, name)
    if (!config.keepTouched) touchedFields = cut(touchedFields, name)
    if (!config.keepDirty) {
      dirtyFields = cut(dirtyFields, name)
      isDirty = isDirtyNow()
    }
    if (!config.keepError) {
      undelay(name)
      quietInputs([name])
      errors = cut(errors, name)
      updateValid()
    }
    tell({ touchedFields, dirtyFields, errors, isDirty, validatingFields, isValidating: !isEmpty(validatingFields), defaultValues: defaults }, { name, all: before !== state })
  }
  function reset(given?: Any, keeps: KeepStateOptions = {}) {
    epoch++
    const wanted = isFunction(given) ? given(values) : given
    const next: Tree = clone(wanted ?? defaults)
    const none = isEmpty(wanted)
    const old = { entries, state }
    undelayAll()
    if (!keeps.keepDefaultValues) defaults = wanted ? clone(next) : defaults
    if (!keeps.keepValues) {
      let filled = next
      if (keeps.keepDirtyValues) {
        const marks = state.dirtyFields
        const leaves = (tree: Any, path = ''): string[] => Object.entries(tree ?? {}).flatMap(([key, value]) => (isBranch(value) ? leaves(value, path + key + '.') : value ? [path + key] : []))
        for (const name of new Set([...entries.keys(), ...leaves(marks)])) if (get(marks, name) && !arrays.has(name) && has(values, name)) filled = put(filled, name, get(values, name))
        for (const name of arrays) if (get(marks, name)) filled = put(filled, name, get(values, name))
      } else if (wanted === undefined) {
        const input = [...entries.values()].map((entry) => entry.refs?.[0] ?? entry.ref).find(isElement)
        const form = input?.closest('form')
        if (form) HTMLFormElement.prototype.reset.call(form)
      }
      const stay = keeps.keepDirtyValues || keeps.keepFieldsRef
      if (options.shouldUnregister) {
        values = keeps.keepDefaultValues ? clone(filled) : {}
        if (stay) for (const name of entries.keys()) values = put(values, name, get(filled, name))
      } else values = clone(filled)
      if (stay) {
        for (const entry of entries.values())
          if (!arrays.has(entry.name)) {
            const value = get(filled, entry.name)
            values = put(values, entry.name, cast(value, entry.rules))
            writeInput(entry, value)
          }
      } else {
        // The inputs that stay on the page register again when the form is drawn, and take the new values then.
        entries = new Map()
        arrays = new Set()
        disabled = new Set()
      }
    }
    gone = new Set()
    if (!keeps.keepValues) {
      watched = new Set()
      watchedAll = false
    }
    mounted = !follows('isValid') || !!keeps.keepIsValid || !!keeps.keepValues || !!keeps.keepDirtyValues || (!options.shouldUnregister && !isEmpty(next))
    keepValid = !!keeps.keepIsValid
    late = !!options.shouldUnregister
    acting.clear()
    if (!keeps.keepErrors) for (const entry of old.entries.values()) for (const ref of entry.refs ?? [entry.ref]) if (options.shouldUseNativeValidation) ref?.setCustomValidity?.('')
    const tree = () => differs(defaults, keeps.keepValues || keeps.keepDirtyValues ? values : next, '', (path) => old.entries.has(path) && !isList(get(defaults, path))) ?? {}
    tell(
      {
        submitCount: keeps.keepSubmitCount ? state.submitCount : 0,
        isDirty: none ? false : keeps.keepDirty ? state.isDirty : keeps.keepValues || keeps.keepDirtyValues ? !same(values, defaults) : !!(keeps.keepDefaultValues && wanted && !same(wanted, defaults)),
        isSubmitted: !!keeps.keepIsSubmitted && state.isSubmitted,
        dirtyFields: none ? {} : keeps.keepDirtyValues ? (keeps.keepDefaultValues ? tree() : state.dirtyFields) : keeps.keepDefaultValues && wanted ? tree() : keeps.keepDirty ? state.dirtyFields : keeps.keepValues ? tree() : {},
        touchedFields: keeps.keepTouched ? state.touchedFields : {},
        ...(!keeps.keepIsValidating && { validatingFields: {}, isValidating: false }),
        errors: keeps.keepErrors ? state.errors : {},
        isSubmitSuccessful: !!keeps.keepIsSubmitSuccessful && state.isSubmitSuccessful,
        isSubmitting: false,
        defaultValues: defaults,
      },
      { values: !keeps.keepValues, all: true },
    )
    if (!keeps.keepValues) for (const list of [...lists]) list()
  }
  function resetDefaults(given: Any, config: Any = {}) {
    defaults = clone(given)
    const dirtyFields = dirtyTree()
    if (!config.keepIsValid) updateValid()
    tell({ ...(!config.keepDirty && { dirtyFields, isDirty: !isEmpty(dirtyFields) }), defaultValues: defaults }, { all: true })
  }

  // ---- lists of fields
  const rows = (name: string): Any[] => {
    const list = get(source(), name, options.shouldUnregister ? get(defaults, name) : undefined)
    return isList(list) ? list.filter(Boolean) : []
  }
  function rearrange(name: string, next: Any[], from: Moves, focusOn: string) {
    if (!acting.has(name)) acting.set(name, rows(name).length)
    keepValid = false
    focus = focusOn
    mounted = true
    // Each input keeps its place in the page, so its record goes with the row to the new number.
    const kept = [...entries.values()].filter((entry) => !under(entry.name, name))
    const inside = [...entries.values()].filter((entry) => under(entry.name, name))
    const lost = new Set([...arrays].filter((list) => under(list, name)))
    for (const list of lost) arrays.delete(list)
    const at = (path: string) => +(path.slice(name.length + 1).split('.')[0] as string)
    const renamed = (path: string, index: number) => [name, index, ...path.slice(name.length + 1).split('.').slice(1)].join('.')
    entries = new Map(kept.map((entry) => [entry.name, entry]))
    const oldIds = [...rowIds].filter(([list]) => under(list, name))
    for (const [list] of oldIds) rowIds.delete(list)
    from.forEach((old, index) => {
      if (old === undefined) return
      for (const [list, made] of oldIds) if (at(list) === old) rowIds.set(renamed(list, index), made)
      for (const entry of inside) if (at(entry.name) === old) entries.set(renamed(entry.name, index), { ...entry, name: renamed(entry.name, index) })
      for (const list of lost) if (at(list) === old) arrays.add(renamed(list, index))
    })
    values = put(values, name, next)
    const shift = (tree: Any) => {
      const list = get(tree, name)
      if (!isList(list)) return tree
      const made = moved(list, from)
      return isHollow(made) ? cut(tree, name) : put(tree, name, made)
    }
    tell({ errors: shift(state.errors), touchedFields: shift(state.touchedFields), dirtyFields: dirtyTree(), isDirty: isDirtyNow() }, { name, values: true })
  }
  /** After the rows were drawn: checks the list, and puts the cursor in the new row. */
  function settle(name: string, acted: boolean, isNew: (index: number) => boolean) {
    acting.delete(name)
    const { isSubmitted } = state
    const { mode = 'onSubmit', reValidateMode: again = 'onChange' } = options
    if (acted && (mode !== 'onSubmit' || isSubmitted) && !(isSubmitted && again === 'onSubmit') && (mode !== 'onBlur' || (isSubmitted && again === 'onChange'))) {
      const list = get(values, name)
      const outdated = () => list !== get(values, name)
      if (options.resolver) {
        validating([name], true)
        void Promise.resolve(resolve([name], false)).then(({ errors }: Any) => {
          validating([name], false)
          if (outdated()) return
          let error = get(errors, name)
          const before = get(state.errors, name)
          // A row that has just arrived has no errors until the visitor uses it.
          for (const key of Object.keys(error ?? {})) if (isIndex(key) && isNew(+key) && !before?.[key]) error = cut(error, key)
          if (!error || isHollow(error)) tell({ errors: cut(state.errors, name) }, { name })
          else tell({ errors: isObject(error) && !Object.keys(error).some(isIndex) ? errorsWith(state.errors, name, error) : put(state.errors, name, error) }, { name })
        })
      } else {
        const entry = entries.get(name)
        if (entry)
          void Promise.resolve(check(entry)).then((error) => {
            if (!outdated()) tell({ errors: errorsWith(state.errors, name, error) }, { name })
          })
      }
    }
    if (focus) {
      const place = focus
      focus = ''
      for (const entry of entries.values()) {
        const input = entry.refs?.find((ref) => !ref.disabled) ?? entry.ref
        if (entry.name.startsWith(place) && canFocus(input)) {
          input.focus()
          break
        }
      }
    }
    updateValid()
  }

  // ---- for the hooks
  const read = (names?: Any, fallback?: Any) => {
    const from = mounted ? values : fallback !== undefined && names === undefined ? fallback : defaults
    if (names === undefined) return from
    return isList(names) ? names.map((name) => get(from, name as string, get(fallback, name as string))) : get(from, names, fallback)
  }
  const watch = (names?: Any, fallback?: Any) => {
    if (isFunction(names)) return { unsubscribe: listen((change) => change.values && !change.first && names(values, { name: change.name, type: change.type, values })) }
    if (names === undefined) watchedAll = true
    else for (const name of listOf(names)) watched.add(name as string)
    return read(names, fallback)
  }
  const listen = (listener: (change: Change) => void) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }
  const subscribe = ({ name, formState = {}, callback, exact }: Any) => {
    mounted = true
    const wanted = (Object.keys(formState) as (StateKey | 'values')[]).filter((key) => formState[key])
    const stops = [
      ...wanted.map(track),
      listen((change) => {
        if (!change.first && concerns(name, change, exact) && wanted.some((key) => (key === 'values' ? change.values : change.keys.has(key)))) callback({ ...state, values, name: change.name, type: change.type })
      }),
    ]
    return () => {
      for (const stop of stops.splice(0)) stop()
    }
  }
  const fieldState = (name: string, from: Any = state) => ({ invalid: !!get(from.errors, name), isDirty: !!get(from.dirtyFields, name), error: get(from.errors, name), isValidating: !!get(from.validatingFields, name), isTouched: !!get(from.touchedFields, name) })
  const setFocus = (name: string, config: SetFocusOptions = {}) => {
    const entry = entries.get(name)
    const input = entry?.refs ? (entry.refs.find((ref) => !ref.disabled) ?? entry.refs[0]) : entry?.ref
    if (input?.focus)
      setTimeout(() => {
        input.focus()
        if (config.shouldSelect) input.select?.()
      })
  }
  const getValues = (names?: Any, config: Any = {}) => {
    const marks = config.dirtyFields ? state.dirtyFields : config.touchedFields ? state.touchedFields : undefined
    const from = marks ? picked(marks, source()) : source()
    return names === undefined ? { ...from } : isList(names) ? names.map((name) => get(from, name as string)) : get(from, names)
  }
  const getErrors = (names?: Any) => (names === undefined ? { ...state.errors } : isList(names) ? names.map((name) => get(state.errors, name as string)) : get(state.errors, names))
  const control = {
    register,
    unregister,
    getFieldState: fieldState,
    handleSubmit: submit,
    setError,
    get _formValues() {
      return values
    },
    get _defaultValues() {
      return defaults
    },
    get _formState() {
      return state
    },
    get _options() {
      return options
    },
  } as unknown as Control<Any, Any, Any>
  const methods = { control, subscribe, trigger: (name?: Any, config?: TriggerConfig) => trigger(name, config), register, handleSubmit: submit, watch, setValue: (name: string, value: Any, config?: SetValueConfig) => assign(name, value, config), setValues: assignAll, getValues, getErrors, reset: (given?: Any, keep?: KeepStateOptions) => reset(given, { ...options.resetOptions, ...keep }), resetField, resetDefaultValues: resetDefaults, clearErrors, unregister, setError, setFocus, getFieldState: fieldState } as unknown as Omit<UseFormReturn<Any, Any, Any>, 'formState'>
  const core = {
    control,
    methods,
    listen,
    track,
    tell,
    read,
    watch,
    isWatched,
    register,
    unregister,
    disable,
    reset,
    updateValid,
    focusError,
    rows,
    rearrange,
    settle,
    inList,
    isActing: (name: string) => [...acting.keys()].some((list) => under(name, list)),
    lists,
    get state() {
      return state
    },
    get values() {
      return values
    },
    get defaults() {
      return defaults
    },
    get options() {
      return options
    },
    entry: (name: string) => entries.get(name),
    configure: (next: UseFormProps<Any, Any, Any>) => {
      options = next
    },
    addList: (name: string) => void arrays.add(name),
    nextId: (name: string) => `${name}-${++ids}`,
    rowIds,
    /** An input left the page. */
    leave: (name: string, rules: Rules = {}) => attach(name, rules, null),
    fill: (name: string, value: Any) => {
      if (get(values, name) === undefined && !isLost(name)) values = put(values, name, value)
    },
    setDefault: (name: string, value: Any) => {
      defaults = put(defaults, name, clone(value))
      tell({ defaultValues: defaults })
    },
    setInitial: (name: string, value: Any) => {
      if (get(values, name) !== undefined) return
      values = put(values, name, clone(value))
      tell({ isDirty: isDirtyNow() }, { name, values: true })
    },
    setErrors: (errors: Any) => {
      undelayAll()
      tell({ errors: clone(errors), ...(!isEmpty(errors) && { isValid: false }) })
      if (isEmpty(errors) && mounted) updateValid()
    },
    setDisabled: (off: boolean) => {
      tell({ disabled: off })
      for (const entry of entries.values()) for (const ref of [entry.ref, ...(entry.refs ?? [])]) ref.disabled = !!entry.rules.disabled || off
    },
    load: async () => {
      if (!isFunction(options.defaultValues)) return
      const found = await options.defaultValues()
      reset(found, options.resetOptions)
      tell({ isLoading: false })
    },
    /** After each drawing of the form. */
    drawn: () => {
      if (!mounted) {
        mounted = true
        if (!same(values, defaults)) tell({}, { values: true, first: true })
        updateValid()
      }
      if (late) {
        late = false
        if (isWatched()) tell({}, { values: true })
      }
      removeGone()
    },
  }
  cores.set(control, core)
  return core
}

/** A form without a component around it: other parts of the page can read it and change it. */
export function createFormControl<V extends FieldValues = FieldValues, C = Any, T = V>(props: UseFormProps<V, C, T> = {}): Omit<UseFormReturn<V, C, T>, 'formState'> & { formControl: Omit<UseFormReturn<V, C, T>, 'formState'> } {
  const { methods } = createCore(props as UseFormProps<Any, Any, Any>)
  return { ...methods, formControl: methods } as never
}

// ---- lists of fields
export type FieldArray<V extends FieldValues = FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>> = FieldArrayPathValue<V, P> extends readonly (infer U)[] | null | undefined ? U : never
export type FieldArrayWithId<V extends FieldValues = FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>, K extends string = 'id'> = FieldArray<V, P> & Record<K, string>
export type FieldArrayMethodProps = { shouldFocus?: boolean; focusIndex?: number; focusName?: string }
export type UseFieldArraySwap = (indexA: number, indexB: number) => void
export type UseFieldArrayMove = (indexA: number, indexB: number) => void
export type UseFieldArrayRemove = (index?: number | number[]) => void
type AddRows<V extends FieldValues, P extends FieldArrayPath<V>> = (value: FieldArray<V, P> | FieldArray<V, P>[], options?: FieldArrayMethodProps) => void
export type UseFieldArrayPrepend<V extends FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>> = AddRows<V, P>
export type UseFieldArrayAppend<V extends FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>> = AddRows<V, P>
export type UseFieldArrayInsert<V extends FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>> = (index: number, value: FieldArray<V, P> | FieldArray<V, P>[], options?: FieldArrayMethodProps) => void
export type UseFieldArrayUpdate<V extends FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>> = (index: number, value: FieldArray<V, P>) => void
export type UseFieldArrayReplace<V extends FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>> = (value: FieldArray<V, P> | FieldArray<V, P>[]) => void
export interface FieldArrayMethods<V extends FieldValues = FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>> {
  swap: UseFieldArraySwap
  move: UseFieldArrayMove
  prepend: UseFieldArrayPrepend<V, P>
  append: UseFieldArrayAppend<V, P>
  remove: UseFieldArrayRemove
  insert: UseFieldArrayInsert<V, P>
  update: UseFieldArrayUpdate<V, P>
  replace: UseFieldArrayReplace<V, P>
}
export type UseFieldArrayProps<V extends FieldValues = FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>, K extends string = 'id', T = V> = {
  name: P
  keyName?: K
  control?: Control<V, Any, T> | undefined
  rules?: { validate?: Validate<FieldArray<V, P>[], V> | Record<string, Validate<FieldArray<V, P>[], V>> } & Pick<RegisterOptions<V>, 'maxLength' | 'minLength' | 'required'>
  shouldUnregister?: boolean | undefined
  disabled?: boolean | undefined
}
export interface Rows {
  methods: FieldArrayMethods<Any, Any>
  get: () => Any[]
  subscribe: (run: () => void) => () => void
  /** The rows are on the page. */
  drawn: () => void
}
/** The rows of a list, each with an id that stays with it when the others move. */
export function createRows(core: Core, name: string, keyName = 'id'): Rows {
  let shown = core.rows(name)
  const known = core.rowIds.get(name)
  let ids = known?.length === shown.length ? known : shown.map(() => core.nextId(name))
  let fields: Any[]
  let acted = false
  let added = new Set<string>()
  const draws = new Set<() => void>()
  const refresh = () => {
    core.addList(name)
    core.rowIds.set(name, ids)
    fields = shown.map((row, index) => ({ ...row, [keyName]: ids[index] }))
  }
  refresh()
  const draw = () => {
    refresh()
    for (const run of [...draws]) run()
  }
  const heard = (changed?: string) => {
    if (changed && changed !== name && !under(name, changed)) return
    shown = core.rows(name)
    ids = shown.map(() => core.nextId(name))
    draw()
  }
  const change = (next: Any[], from: Moves, focus = '', fresh = false) => {
    const kept = ids
    ids = from.map((index) => {
      const id = fresh || index === undefined ? undefined : kept[index]
      if (id) return id
      const made = core.nextId(name)
      if (!fresh) added.add(made)
      return made
    })
    acted = true
    core.rearrange(name, next, from, focus)
    shown = next
    draw()
  }
  const add = (index: number, value: Any, options: FieldArrayMethodProps = {}, last = false) => {
    const more = listOf(clone(value))
    const rows = core.rows(name)
    const from: Moves = rows.map((_, at) => at)
    from.splice(index, 0, ...more.map(() => undefined))
    const next = [...rows.slice(0, index), ...more, ...rows.slice(index)]
    const target = options.focusIndex ?? (last ? next.length - 1 : index)
    change(next, from, options.shouldFocus === false ? '' : (options.focusName ?? `${name}.${target}.`))
  }
  const reorder = (work: (from: Moves) => void) => {
    const rows = core.rows(name)
    const from: Moves = rows.map((_, index) => index)
    work(from)
    change(
      from.map((index) => (index === undefined ? undefined : rows[index])),
      from,
    )
  }
  const methods: FieldArrayMethods<Any, Any> = {
    append: (value, options) => add(core.rows(name).length, value, options, true),
    prepend: (value, options) => add(0, value, options),
    insert: (index, value, options) => add(index, value, options),
    remove: (index) =>
      reorder((from) => {
        const size = from.length
        const out = new Set(index === undefined ? from : listOf(index).map((at) => (at < 0 ? Math.max(0, size + at) : at)))
        from.splice(0, size, ...from.filter((at) => !out.has(at as number)))
      }),
    swap: (a, b) => reorder((from) => ([from[a], from[b]] = [from[b], from[a]])),
    move: (a, b) =>
      reorder((from) => {
        while (from.length <= b) from.push(undefined)
        from.splice(b, 0, ...from.splice(a, 1))
      }),
    update: (index, value) => {
      const rows = core.rows(name)
      const next = [...rows]
      next[index] = clone(value)
      change(
        next,
        Array.from(next, (_, at) => (at === index || at >= rows.length ? undefined : at)),
      )
    },
    replace: (value) => {
      const next = listOf(clone(value))
      const size = core.rows(name).length
      change(
        next,
        next.map((_, at) => (at < size ? at : undefined)),
        '',
        true,
      )
    },
  }
  return {
    methods,
    get: () => fields,
    subscribe: (run: () => void) => {
      draws.add(run)
      core.lists.add(heard)
      if (!same(shown, core.rows(name)) && !acted && !fields.length) heard()
      return () => {
        draws.delete(run)
        if (!draws.size) core.lists.delete(heard)
      }
    },
    drawn: () => {
      const fresh = added
      added = new Set()
      core.settle(name, acted, (index) => fresh.has(ids[index] as string))
      acted = false
    },
  }
}

// ---- for components of Tessurix
type Given<V extends FieldValues> = { [K in 'name' | 'ref' | 'onInput' | 'onBlur']: K extends 'name' ? FieldPath<V> : K extends 'ref' ? (element: HTMLElement) => () => void : (event: Event) => void } & { disabled?: boolean }
export interface Form<V extends FieldValues = FieldValues, C = Any, T = V> extends Omit<UseFormReturn<V, C, T>, 'formState' | 'watch' | 'register'> {
  /** The attributes of an input: <input {...form.register('email', { required: 'Diga o e-mail' })} />. */
  register: <P extends FieldPath<V>>(name: P, options?: RegisterOptions<V, P>) => Given<V>
  /** Errors, what changed, and if it is being sent. */
  state: Readable<FormState<V>>
  /** The value of a field as a signal, or all the values. */
  watch: { (): Readable<V>; <P extends FieldPath<V>>(name: P): Readable<FieldPathValue<V, P>> }
  /** The message of the error of a field, or an empty text. */
  error: (name: FieldPath<V> | ErrorNamespacePath) => Readable<string>
}
const follow = <T>(core: Core, read: () => T): Readable<T> => {
  const value = signal(read())
  effect(() => {
    value.set(read())
    return core.listen(() => value.set(read()))
  })
  return value
}
const messageOf = (core: Core, name: string): string => get(core.state.errors, name)?.message ?? get(core.state.errors, `${name}.root`)?.message ?? ''
/** now: the name after the rows moved, or nothing when the row left. */
function attributes(core: Core, name: string, options?: Any, now: () => string | undefined = () => name) {
  const { ref, onChange, onBlur, ...rest } = core.register(name, options)
  return {
    ...rest,
    ref: (element: HTMLElement) => {
      ref(element)
      return () => {
        const last = now()
        if (last) core.leave(last, options)
        core.drawn()
      }
    },
    onInput: (event: Event) => void onChange({ target: event.target, type: 'change' }),
    onBlur: (event: Event) => void onBlur(event),
  }
}
/** A form with signals: const { register, handleSubmit, error } = useForm({ defaultValues: { email: '' } }). */
export function useForm<V extends FieldValues = FieldValues, C = Any, T = V>(props: UseFormProps<V, C, T> = {}): Form<V, C, T> {
  const core = props.formControl ? coreOf(props.formControl.control) : createCore(props as UseFormProps<Any, Any, Any>)
  effect(() => {
    const stops = stateKeys.map((key) => core.track(key))
    core.tell({ isReady: true })
    core.drawn()
    void core.load()
    return () => {
      for (const stop of stops) stop()
    }
  })
  return {
    ...core.methods,
    // The page is not drawn again, so the inputs stay and take the new values.
    reset: (values?: Any, keep?: KeepStateOptions) => core.methods.reset(values, { keepFieldsRef: true, ...keep }),
    register: (name: string, options?: Any) => attributes(core, name, options),
    state: follow(core, () => core.state),
    watch: (name?: string) => follow(core, () => core.read(name)),
    error: (name: string) => follow(core, () => messageOf(core, name)),
  } as unknown as Form<V, C, T>
}
export interface FieldList<V extends FieldValues, P extends FieldArrayPath<V>, K extends string = 'id'> extends FieldArrayMethods<V, P> {
  /** The rows, for <List each={fields} by={(row) => row.id}>. */
  fields: Readable<FieldArrayWithId<V, P, K>[]>
  /** The attributes of an input of a row. They follow the row when it moves. */
  register: <R extends FieldPath<FieldArray<V, P> & FieldValues>>(row: Record<K, string>, name: R, options?: RegisterOptions<Any>) => Omit<Given<V>, 'name'> & { name: Binding }
  /** The message of the error of an input of a row, or of the whole list without a row. */
  error: { (): Readable<string>; <R extends FieldPath<FieldArray<V, P> & FieldValues>>(row: Record<K, string>, name: R): Readable<string> }
}
/** A list of rows that the visitor changes: const { fields, register, append, remove } = useFieldArray({ control: form.control, name: 'itens' }). */
export function useFieldArray<V extends FieldValues, P extends FieldArrayPath<V>, K extends string = 'id'>(props: UseFieldArrayProps<V, P, K, Any> & { control: Control<V, Any, Any> }): FieldList<V, P, K> {
  const core = coreOf(props.control)
  const list: string = props.name
  const keyName = props.keyName ?? 'id'
  if (props.rules) core.register(list, props.rules as Rules)
  core.fill(list, [])
  const rows = createRows(core, list, keyName)
  const fields = signal(rows.get())
  effect(() =>
    rows.subscribe(() => {
      fields.set(rows.get())
      // By then the rows are on the page.
      queueMicrotask(() => {
        core.drawn()
        rows.drawn()
      })
    }),
  )
  /** The name of an input now, or nothing when its row left. */
  const nameIn = (row: Any, name: string) => {
    const index = rows.get().findIndex((each) => each[keyName] === row[keyName])
    return index < 0 ? undefined : `${list}.${index}.${name}`
  }
  return {
    ...rows.methods,
    fields,
    register: (row: Any, name: string, options?: Any) => {
      let last = nameIn(row, name) ?? `${list}.0.${name}`
      return { ...attributes(core, last, options, () => nameIn(row, name)), name: fields.bind(() => (last = nameIn(row, name) ?? last)) }
    },
    error: (row?: Any, name = '') =>
      follow(core, () => {
        const place = row ? nameIn(row, name) : list
        return place ? messageOf(core, place) : ''
      }),
  } as never
}
