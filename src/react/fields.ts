import {
  type ComponentPropsWithoutRef,
  createContext,
  createElement,
  type ElementType,
  Fragment,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  type Control,
  type ControllerFieldState,
  type Core,
  concerns,
  coreOf,
  createFormControl,
  createRows,
  type DeepPartialSkipArrayKey,
  eventValue,
  type FieldArray as Row,
  type FieldArrayMethods,
  type FieldArrayPath,
  type FieldArrayWithId,
  type FieldPath,
  type FieldPathValue,
  type FieldPathValues,
  type FieldValues,
  type FormState as State,
  get,
  type Message,
  type MultipleFieldErrors,
  type Noop,
  type RefCallBack,
  type RegisterOptions,
  same,
  stateKeys,
  type UseFieldArrayProps,
  type UseFormProps,
  type UseFormReturn,
  type UseFormStateReturn,
} from '../fields.js'

// The signals of Tessurix have hooks of the same names, so each name is written here.
export { appendErrors, createFormControl, get, set } from '../fields.js'
export type {
  ArrayPath,
  BrowserNativeObject,
  ChangeHandler,
  Control,
  ControllerFieldState,
  CriteriaMode,
  CustomElement,
  DeepMap,
  DeepPartial,
  DeepPartialSkipArrayKey,
  DeepRequired,
  DefaultValues,
  EmptyObject,
  ErrorNamespacePath,
  ErrorOption,
  EventType,
  ExtractObjects,
  Field,
  FieldArrayMethodProps,
  FieldArrayPath,
  FieldArrayPathByValue,
  FieldArrayPathValue,
  FieldArrayWithId,
  FieldElement,
  FieldError,
  FieldErrors,
  FieldErrorsImpl,
  FieldName,
  FieldNamesMarkedBoolean,
  FieldPath,
  FieldPathByValue,
  FieldPathError,
  FieldPathValue,
  FieldPathValues,
  FieldValue,
  FieldValues,
  FormStateProxy,
  FormValidateResult,
  GetValuesConfig,
  GlobalError,
  InputValidationRules,
  InternalFieldErrors,
  InternalFieldName,
  IsAny,
  IsEqual,
  IsFlatObject,
  IsNever,
  KeepStateOptions,
  LiteralUnion,
  MaxType,
  Merge,
  Message,
  MinType,
  Mode,
  MultipleFieldErrors,
  NativeFieldValue,
  NestedValue,
  NonUndefined,
  Noop,
  OpaqueType,
  OpaqueTypes,
  Path,
  PathValue,
  Primitive,
  ReadFormState,
  Ref,
  RefCallBack,
  RegisterOptions,
  ResetFieldConfig,
  Resolver,
  ResolverError,
  ResolverOptions,
  ResolverResult,
  ResolverSuccess,
  SetFocusOptions,
  SetValueConfig,
  SubmitErrorHandler,
  SubmitHandler,
  Subscription,
  TriggerConfig,
  UseFieldArrayAppend,
  UseFieldArrayInsert,
  UseFieldArrayMove,
  UseFieldArrayPrepend,
  UseFieldArrayProps,
  UseFieldArrayRemove,
  UseFieldArrayReplace,
  UseFieldArraySwap,
  UseFieldArrayUpdate,
  UseFormClearErrors,
  UseFormGetErrors,
  UseFormGetFieldState,
  UseFormGetValues,
  UseFormHandleSubmit,
  UseFormProps,
  UseFormRegister,
  UseFormRegisterReturn,
  UseFormReset,
  UseFormResetDefaultValues,
  UseFormResetField,
  UseFormReturn,
  UseFormSetError,
  UseFormSetFocus,
  UseFormSetValue,
  UseFormSetValues,
  UseFormStateReturn,
  UseFormSubscribe,
  UseFormTrigger,
  UseFormUnregister,
  UseFormWatch,
  Validate,
  ValidateForm,
  ValidateFormEventType,
  ValidateResult,
  ValidationMode,
  ValidationRule,
  ValidationValue,
  ValidationValueMessage,
  WatchObserver,
} from '../fields.js'

// biome-ignore lint/suspicious/noExplicitAny: a form has values of many types
type Any = any
type AnyControl = Control<Any, Any, Any>
const useEarly = typeof window === 'undefined' ? useEffect : useLayoutEffect
type Key = (typeof stateKeys)[number]

// ---- drawing again only for what was read
interface View {
  subscribe: (run: () => void) => () => void
  version: () => number
  /** The state, whose reads are remembered. */
  state: () => State<Any>
}
function createView(core: Core, matches: () => { name?: string | readonly string[] | undefined; exact?: boolean | undefined; off?: boolean | undefined; root?: boolean }): View {
  const read = new Map<Key, () => void>()
  let version = 0
  let drawn: { version: number; seen: State<Any>; proxy: State<Any> } | undefined
  let runs = 0
  const look = (key: Key) => {
    // From now on, a change of this part draws the component again.
    if (!read.has(key)) read.set(key, core.track(key))
  }
  return {
    version: () => version,
    state: () => {
      if (drawn?.version !== version || (drawn.seen !== core.state && !matches().off)) {
        const seen = core.state
        const proxy = {}
        for (const key of stateKeys)
          Object.defineProperty(proxy, key, {
            get: () => {
              look(key)
              return key === 'isDirty' && core.state.isDirty !== seen.isDirty && version === drawn?.version ? core.state.isDirty : seen[key]
            },
          })
        drawn = { version, seen, proxy: proxy as State<Any> }
      }
      return drawn.proxy
    },
    subscribe: (run) => {
      runs++
      for (const key of read.keys()) if (runs > 1) read.set(key, core.track(key))
      // Something may have changed between the drawing and now.
      if (drawn && !matches().off) for (const key of read.keys()) if (!same(drawn.seen[key], core.state[key], true) && version === drawn.version) version++
      if (read.has('isValid')) core.updateValid()
      const stop = core.listen((change) => {
        const { name, exact, off, root } = matches()
        if (off) return
        // A part that was already drawn does not draw again.
        const mine = [...change.keys].some((key) => read.has(key) && drawn?.seen[key] !== core.state[key])
        if (root ? !(mine || change.all || (change.values && !change.first && core.isWatched(change.name))) : !mine || !concerns(name, change, exact)) return
        version++
        run()
      })
      return () => {
        stop()
        for (const release of read.values()) release()
      }
    },
  }
}
const useView = (view: View) => {
  useSyncExternalStore(view.subscribe, view.version, view.version)
  return view.state()
}

// ---- the form
/** const { register, handleSubmit, formState: { errors } } = useForm({ defaultValues: { email: '' } }). */
export function useForm<V extends FieldValues = FieldValues, C = Any, T = V>(props: UseFormProps<V, C, T> = {}): UseFormReturn<V, C, T> {
  const { formControl } = props
  const { core, form, view, base } = useMemo(() => {
    const made: Any = formControl ?? createFormControl(props)
    const own = coreOf(made.control)
    if (formControl && props.defaultValues && typeof props.defaultValues !== 'function') own.reset(props.defaultValues, props.resetOptions)
    return { core: own, base: formControl ? own.options : {}, form: { ...(formControl ?? made.formControl) } as Any, view: createView(own, () => ({ root: true })) }
    // Only another form starts again. The options below follow each drawing.
  }, [formControl])
  core.configure({ ...base, ...props } as Any)
  form.formState = useView(view)

  useEffect(() => {
    core.tell({ isReady: true })
    void core.load()
  }, [core])
  const { disabled, errors, values, shouldUnregister, validate } = props
  const last = useRef<Any>({ values })
  useEffect(() => {
    if (disabled !== undefined || last.current.disabled) if (!!disabled !== core.state.disabled || last.current.disabled !== disabled) core.setDisabled(!!disabled)
    last.current.disabled = disabled
  }, [core, disabled])
  useEffect(() => {
    if (errors) {
      core.setErrors(errors)
      core.focusError()
    } else if (last.current.errors) core.setErrors({})
    last.current.errors = errors
  }, [core, errors])
  useEffect(() => {
    if (last.current.validate && !validate) core.methods.clearErrors('form')
    last.current.validate = validate
  }, [core, validate])
  useEffect(() => {
    if (!values || same(values, last.current.values)) return
    last.current.values = values
    core.reset(values, { keepFieldsRef: true, ...core.options.resetOptions })
    if (!core.options.resetOptions?.keepIsValid) core.updateValid()
  }, [core, values])
  useEffect(() => {
    if (shouldUnregister) core.tell({}, { values: true })
  }, [core, shouldUnregister])
  useEffect(() => core.drawn())
  return form
}
const FormContext = createContext<Any>(null)
FormContext.displayName = 'FormContext'
const ControlContext = createContext<AnyControl | null>(null)
ControlContext.displayName = 'FormControlContext'
/** The form of the nearest FormProvider. */
export const useFormContext = <V extends FieldValues, C = Any, T = V>(): UseFormReturn<V, C, T> => useContext(FormContext)
export type FormProviderProps<V extends FieldValues = FieldValues, C = Any, T = V> = { children: ReactNode | ReactNode[] } & UseFormReturn<V, C, T>
/** Gives the form to the components inside: <FormProvider {...form}>. */
export function FormProvider<V extends FieldValues, C = Any, T = V>({ children, ...form }: FormProviderProps<V, C, T>): ReactElement {
  const kept = useRef<Any>(form)
  // The functions are always the same, so only another state makes another form.
  const now: Any = form
  if (Object.keys(now).some((key) => !Object.is(now[key], kept.current[key])) || Object.keys(now).length !== Object.keys(kept.current).length) kept.current = form
  return createElement(FormContext.Provider, { value: kept.current }, createElement(ControlContext.Provider, { value: form.control }, children))
}
const useCore = (control: AnyControl | undefined): Core => {
  const near = useContext(ControlContext)
  return coreOf(control ?? near)
}

// ---- parts of the form
export type UseFormStateProps<V extends FieldValues, T = V> = { control?: Control<V, Any, T> | undefined; disabled?: boolean | undefined; name?: FieldPath<V> | FieldPath<V>[] | readonly FieldPath<V>[] | undefined; exact?: boolean | undefined }
/** The state of the form, or of one field, in a component that draws alone. */
export function useFormState<V extends FieldValues = FieldValues, T = V>(props: UseFormStateProps<V, T> = {}): UseFormStateReturn<V> {
  const core = useCore(props.control)
  const now = useRef(props)
  now.current = props
  const view = useMemo(() => createView(core, () => ({ name: now.current.name, exact: now.current.exact, off: now.current.disabled })), [core])
  return useView(view) as UseFormStateReturn<V>
}
export type UseWatchProps<V extends FieldValues = FieldValues> = { defaultValue?: unknown; disabled?: boolean; name?: FieldPath<V> | FieldPath<V>[] | readonly FieldPath<V>[]; control?: Control<V>; exact?: boolean; compute?: (formValues: V) => Any }
type WatchOptions<V extends FieldValues, T, N, D, F> = { name: N; defaultValue?: D | undefined; control?: Control<V, Any, T> | undefined; disabled?: boolean | undefined; exact?: boolean | undefined } & F
type Plain = { compute?: undefined }
type AllOptions<V extends FieldValues, T, F> = Omit<WatchOptions<V, T, undefined, DeepPartialSkipArrayKey<V>, F>, 'name'> & { name?: undefined } & F
/** The value of a field, of many, or of the whole form. The component draws again when it changes. */
export function useWatch<V extends FieldValues = FieldValues, T = V>(props: AllOptions<V, T, Plain>): DeepPartialSkipArrayKey<V>
export function useWatch<V extends FieldValues = FieldValues, P extends FieldPath<V> = FieldPath<V>, T = V>(props: WatchOptions<V, T, P, FieldPathValue<V, P>, Plain>): FieldPathValue<V, P>
export function useWatch<V extends FieldValues = FieldValues, T = V, R = unknown>(props: AllOptions<V, T, { compute: (formValues: V) => R }>): R
export function useWatch<V extends FieldValues = FieldValues, P extends FieldPath<V> = FieldPath<V>, T = V, R = unknown>(props: WatchOptions<V, T, P, FieldPathValue<V, P>, { compute: (fieldValue: FieldPathValue<V, P>) => R }>): R
export function useWatch<V extends FieldValues = FieldValues, P extends readonly FieldPath<V>[] = readonly FieldPath<V>[], T = V>(props: WatchOptions<V, T, readonly [...P], DeepPartialSkipArrayKey<V>, Plain>): FieldPathValues<V, P>
export function useWatch<V extends FieldValues = FieldValues, P extends readonly FieldPath<V>[] = readonly FieldPath<V>[], T = V, R = unknown>(props: WatchOptions<V, T, readonly [...P], DeepPartialSkipArrayKey<V>, { compute: (fieldValue: FieldPathValues<V, P>) => R }>): R
export function useWatch<V extends FieldValues = FieldValues>(): DeepPartialSkipArrayKey<V>
export function useWatch({ control, name, defaultValue, disabled, compute }: Any = {}): Any {
  const core = useCore(control)
  const key = JSON.stringify([name])
  const kept = useRef<{ core: Core; key: string; fallback: Any; value: Any; raw?: Any }>(undefined)
  const now = useRef({ disabled, compute })
  now.current = { disabled, compute }
  const read = () => {
    const old = kept.current
    const fresh = old?.core !== core || old.key !== key
    if (!fresh && now.current.disabled) return old.value
    const fallback = fresh ? defaultValue : old.fallback
    const raw = core.read(name, fallback)
    // Many names give a new list each time, and compute() may give a new object.
    if (!fresh && (raw === old.raw || (Array.isArray(name) && same(raw, old.raw))) && !now.current.compute) return old.value
    const next = now.current.compute ? now.current.compute(raw) : raw
    const value = !fresh && now.current.compute && same(next, old.value) ? old.value : next
    kept.current = { core, key, fallback, value, raw }
    return value
  }
  const subscribe = useCallback((run: () => void) => core.listen((change) => (change.values || change.all) && run()), [core])
  return useSyncExternalStore(subscribe, read, read)
}
export type UseControllerProps<V extends FieldValues = FieldValues, P extends FieldPath<V> = FieldPath<V>, T = V> = {
  name: P
  rules?: Omit<RegisterOptions<V, P>, 'valueAsNumber' | 'valueAsDate' | 'setValueAs' | 'disabled'> | undefined
  shouldUnregister?: boolean | undefined
  defaultValue?: FieldPathValue<V, P> | undefined
  control?: Control<V, Any, T> | undefined
  disabled?: boolean | undefined
  exact?: boolean | undefined
}
export type ControllerRenderProps<V extends FieldValues = FieldValues, P extends FieldPath<V> = FieldPath<V>> = { onChange: (...event: Any[]) => void; onBlur: Noop; value: FieldPathValue<V, P>; disabled?: boolean; name: P; ref: RefCallBack }
export type UseControllerReturn<V extends FieldValues = FieldValues, P extends FieldPath<V> = FieldPath<V>> = { field: ControllerRenderProps<V, P>; formState: UseFormStateReturn<V>; fieldState: ControllerFieldState }
/** Joins a component of a library to the form: const { field, fieldState } = useController({ name, control }). */
export function useController<V extends FieldValues = FieldValues, P extends FieldPath<V> = FieldPath<V>, T = V>(props: UseControllerProps<V, P, T>): UseControllerReturn<V, P>
export function useController(props: Any): Any {
  const { name, disabled, control, shouldUnregister, defaultValue, exact = true, rules } = props
  const core = useCore(control)
  const now = useRef({ rules, defaultValue, shouldUnregister, disabled })
  now.current = { rules, defaultValue, shouldUnregister, disabled }
  const value = useWatch({ control: core.control, name, defaultValue: get(core.defaults, name, defaultValue), exact } as Any)
  const formState = useFormState({ control: core.control, name, exact } as Any)
  const element = useRef<Any>(null)
  const join = useCallback(
    (start?: Any) => {
      const given = core.register(name, { ...now.current.rules, ...(start !== undefined && { value: start }), ...(typeof now.current.disabled === 'boolean' && { disabled: now.current.disabled }) })
      const entry = core.entry(name)
      if (entry) entry.controlled = true
      return given
    },
    [core, name],
  )
  join(value)
  const onChange = useCallback((event: Any) => join().onChange({ target: { value: eventValue(event), name }, type: 'change' }), [join, name])
  const onBlur = useCallback(() => join().onBlur({ target: { value: get(core.values, name), name }, type: 'blur' }), [join, core, name])
  const ref = useCallback(
    (given: Any) => {
      if (given) {
        const call = (method: string) => (text?: string) => typeof given[method] === 'function' && given[method](text)
        element.current = { focus: call('focus'), select: call('select'), setCustomValidity: call('setCustomValidity'), reportValidity: call('reportValidity') }
      }
      const entry = core.entry(name)
      if (entry && given) entry.ref = element.current
    },
    [core, name],
  )
  useEffect(() => {
    const leaves = () => now.current.shouldUnregister || core.options.shouldUnregister
    const inList = core.inList(name)
    if (leaves()) {
      const start = get(now.current.shouldUnregister ? core.defaults : (core.options.values ?? core.defaults), name, get(core.options.defaultValues, name, now.current.defaultValue))
      core.setDefault(name, start)
      core.setInitial(name, start)
    } else if (!inList && now.current.defaultValue !== undefined && get(core.defaults, name) === undefined) core.setDefault(name, now.current.defaultValue)
    join()
    const entry = core.entry(name)
    if (entry && element.current) entry.ref = element.current
    return () => {
      if (leaves() && !(inList && core.isActing(name))) core.unregister(name)
      else {
        const left = core.entry(name)
        if (left) left.mount = false
      }
    }
  }, [core, name, join])
  useEffect(() => core.disable(name, disabled ?? core.options.disabled), [core, name, disabled])
  const off = formState.disabled || disabled
  const field = useMemo(() => ({ name, value, ...((typeof disabled === 'boolean' || off) && { disabled: off }), onChange, onBlur, ref }), [name, value, disabled, off, onChange, onBlur, ref])
  const fieldState = useMemo(() => {
    const part = (key: 'errors' | 'dirtyFields' | 'touchedFields' | 'validatingFields') => () => get(formState[key], name)
    const is = (key: 'errors' | 'dirtyFields' | 'touchedFields' | 'validatingFields') => ({ enumerable: true, get: () => !!part(key)() })
    return Object.defineProperties({}, { invalid: is('errors'), isDirty: is('dirtyFields'), isTouched: is('touchedFields'), isValidating: is('validatingFields'), error: { enumerable: true, get: part('errors') } })
  }, [formState, name])
  return useMemo(() => ({ field, formState, fieldState }), [field, formState, fieldState])
}
export type UseFieldArrayReturn<V extends FieldValues = FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>, K extends string = 'id'> = FieldArrayMethods<V, P> & { fields: (FieldArrayWithId<V, P, K> & { disabled?: boolean })[] }
/** A list of rows that the visitor changes. Give key={field.id} to each row. */
export function useFieldArray<V extends FieldValues = FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>, K extends string = 'id', T = V>(props: UseFieldArrayProps<V, P, K, T>): UseFieldArrayReturn<V, P, K>
export function useFieldArray({ control, name, keyName = 'id', disabled, rules, shouldUnregister }: Any): Any {
  const core = useCore(control)
  const rows = useMemo(() => createRows(core, name, keyName), [core, name, keyName])
  if (!disabled) {
    core.addList(name)
    if (rules || core.entry(name)) core.register(name, rules)
  }
  const fields = useSyncExternalStore(rows.subscribe, rows.get, rows.get)
  useEarly(() => {
    if (!disabled) core.fill(name, [])
  }, [core, name, disabled])
  useEffect(() => {
    if (!disabled) rows.drawn()
  }, [rows, fields, disabled])
  const leaves = useRef(shouldUnregister)
  leaves.current = shouldUnregister
  useEffect(
    () => () => {
      if (disabled) return
      const entry = core.entry(name)
      if (!(core.options.shouldUnregister || leaves.current)) {
        if (entry) entry.mount = false
      } else if (!core.isActing(name)) core.unregister(name)
    },
    [core, name, disabled],
  )
  const methods = useMemo(() => (disabled ? Object.fromEntries(Object.keys(rows.methods).map((key) => [key, () => {}])) : rows.methods), [rows, disabled])
  const shown = useMemo(() => (typeof disabled === 'boolean' ? fields.map((field) => ({ ...field, disabled })) : fields), [fields, disabled])
  return { ...methods, fields: shown }
}

// ---- the same as components
export type ControllerProps<V extends FieldValues = FieldValues, P extends FieldPath<V> = FieldPath<V>, T = V> = { render: (parts: { field: ControllerRenderProps<V, P>; fieldState: ControllerFieldState; formState: UseFormStateReturn<V> }) => ReactElement } & UseControllerProps<V, P, T>
/** <Controller name="cor" control={control} render={({ field }) => <Paleta {...field} />} />. */
export const Controller = <V extends FieldValues = FieldValues, P extends FieldPath<V> = FieldPath<V>, T = V>(props: ControllerProps<V, P, T>): ReactElement => props.render(useController(props))
export type FieldArrayProps<V extends FieldValues = FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>, K extends string = 'id'> = { render: (fieldArray: UseFieldArrayReturn<V, P, K>) => ReactElement } & UseFieldArrayProps<V, P, K>
export type FieldArray<V extends FieldValues = FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>> = Row<V, P>
export const FieldArray = <V extends FieldValues = FieldValues, P extends FieldArrayPath<V> = FieldArrayPath<V>, K extends string = 'id'>(props: FieldArrayProps<V, P, K>): ReactElement => props.render(useFieldArray(props))
export type FormStateProps<V extends FieldValues, T = V> = UseFormStateProps<V, T> & { render: (values: UseFormStateReturn<V>) => ReactNode }
export type FormStateSubscribeProps<V extends FieldValues, T = V> = FormStateProps<V, T>
export type FormState<V extends FieldValues> = State<V>
export const FormState = <V extends FieldValues, T = V>({ render, ...props }: FormStateProps<V, T>): ReactNode => render(useFormState(props))
export const FormStateSubscribe: typeof FormState = FormState
export type WatchName<V extends FieldValues> = FieldPath<V> | FieldPath<V>[] | readonly FieldPath<V>[] | undefined
export type WatchDefaultValue<P, V extends FieldValues = FieldValues> = P extends FieldPath<V> ? FieldPathValue<V, P> : DeepPartialSkipArrayKey<V>
export type WatchValue<P, V extends FieldValues = FieldValues> = P extends readonly FieldPath<V>[] ? FieldPathValues<V, P> : P extends FieldPath<V> ? FieldPathValue<V, P> : V
export type WatchRenderValue<P, V extends FieldValues, R> = R extends undefined ? WatchValue<P, V> : R
export type WatchProps<P extends WatchName<V>, V extends FieldValues = FieldValues, C = Any, T = V, R = undefined> = {
  control?: Control<V, C, T> | undefined
  names?: P
  name?: P
  disabled?: boolean | undefined
  exact?: boolean | undefined
  defaultValue?: WatchDefaultValue<P, V>
  compute?: (value: WatchValue<P, V>) => R
  render: (value: WatchRenderValue<P, V, R>) => ReactNode | ReactNode[]
}
/** Draws only its content when a value changes. */
export const Watch = <V extends FieldValues = FieldValues, const P extends WatchName<V> = undefined, C = Any, T = V, R = undefined>(props: WatchProps<P, V, C, T, R>): ReactNode => props.render(useWatch({ name: props.names, ...props } as Any) as Any) as ReactNode
export type ErrorMessageProps<V extends FieldValues = FieldValues> = {
  as?: ElementType | ReactElement
  /** The errors of the form. Without them, the component looks for the form around it. */
  errors?: Any
  control?: Control<V> | undefined
  name: FieldPath<V> | `root.${string}` | 'root'
  message?: ReactNode
  render?: (data: { message: Message; messages?: MultipleFieldErrors }) => ReactNode
  [attribute: string]: Any
}
function Shown({ as, error, message, render, control: _control, name: _name, errors: _errors, ...rest }: Any) {
  if (!error) return null
  const text = error.message || message || ''
  if (render) return render({ message: text, messages: error.types })
  if (as && typeof as === 'object' && 'props' in as) return createElement(as.type, { ...as.props, ...rest }, text)
  return createElement(as ?? Fragment, as ? rest : null, text)
}
function NearError(props: Any) {
  const { errors } = useFormState({ control: props.control, name: props.name } as Any)
  return createElement(Shown, { ...props, error: get(errors, props.name) })
}
/** The message of the error of a field, when there is one. */
export const ErrorMessage = <V extends FieldValues = FieldValues>(props: ErrorMessageProps<V>): ReactElement | null => (props.errors ? createElement(Shown, { ...props, error: get(props.errors, props.name) }) : createElement(NearError, props))
export type FormSubmitHandler<T> = (payload: { data: T; event?: React.BaseSyntheticEvent; formData: FormData; formDataJson: string; method?: 'post' | 'put' | 'delete' }) => unknown | Promise<unknown>
export type FormProps<V extends FieldValues, T = V> = Omit<ComponentPropsWithoutRef<'form'>, 'onError' | 'onSubmit' | 'method' | 'encType'> & {
  control?: Control<V, Any, T> | undefined
  headers?: Record<string, string> | undefined
  validateStatus?: ((status: number) => boolean) | undefined
  onError?: ((failure: { response: Response; error?: undefined } | { response?: undefined; error: unknown }) => void) | undefined
  onSuccess?: ((answer: { response: Response }) => void) | undefined
  onSubmit?: FormSubmitHandler<T> | undefined
  method?: 'post' | 'put' | 'delete' | undefined
  render?: ((props: { submit: (event?: React.FormEvent) => void }) => ReactNode | ReactNode[]) | undefined
  encType?: 'application/x-www-form-urlencoded' | 'multipart/form-data' | 'text/plain' | 'application/json' | undefined
}
function pack(data: Any): FormData {
  const made = new FormData()
  const step = (value: Any, path: string) => {
    if (value === undefined) return
    if (typeof FileList !== 'undefined' && value instanceof FileList) for (const file of value) made.append(path, file)
    else if (typeof value === 'object' && value !== null && !(value instanceof Date) && !(value instanceof Blob)) for (const [key, part] of Object.entries(value)) step(part, path ? `${path}.${key}` : key)
    else made.append(path, value)
  }
  step(data, '')
  return made
}
const textOf = (value: FormDataEntryValue) => (typeof value === 'string' ? value : value.name)
/** A form that sends itself: <Form action="/api/contato" control={control}>. */
export function Form<V extends FieldValues, T = V>(props: FormProps<V, T>): ReactNode
export function Form({ control, onSubmit, children, action, method = 'post', headers, encType, onError, onSuccess, render, validateStatus = (status: number) => status >= 200 && status < 300, ...rest }: Any): ReactNode {
  const core = useCore(control)
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  const send = async (data: Any, event: Any) => {
    const formData = pack(data)
    let formDataJson = ''
    try {
      formDataJson = JSON.stringify(data)
    } catch {
      // A value with a circle has no JSON.
    }
    await onSubmit?.({ data, event, method, formData, formDataJson })
    if (!action) return undefined
    try {
      if (typeof action === 'function') {
        await action(formData)
        return undefined
      }
      const given = Object.entries((headers ?? {}) as Record<string, string>)
      const isParts = (type: string) => /^\s*multipart\/form-data\s*(;|$)/i.test(type)
      const type = encType && !isParts(encType) ? encType : given.find(([name]) => name.toLowerCase() === 'content-type')?.[1]
      const body = /json/i.test(type) ? formDataJson : /x-www-form-urlencoded/i.test(type) ? new URLSearchParams([...formData].map(([name, value]) => [name, textOf(value)])) : /text\/plain/i.test(type) ? [...formData].map(([name, value]) => `${name}=${textOf(value)}\r\n`).join('') : formData
      // The browser writes the header of a body in parts, with its boundary.
      const kept = given.filter(([name]) => name.toLowerCase() !== 'content-type')
      const response = await fetch(action, { method, body, headers: Object.fromEntries([...kept, ...(type && !isParts(type) ? [['Content-Type', type]] : [])]) })
      if (validateStatus(response.status)) onSuccess?.({ response })
      else {
        onError?.({ response })
        return { type: String(response.status) }
      }
    } catch (error) {
      onError?.({ error })
      return { type: '' }
    }
    return undefined
  }
  const submit = async (event?: Any) => {
    const failure = (await core.methods.handleSubmit(send)(event)) as { type: string } | undefined
    if (!failure) return
    core.tell({ isSubmitSuccessful: false })
    core.methods.setError('root.server', failure)
  }
  if (render) return render({ submit })
  return createElement('form', { noValidate: ready, action, ...(typeof action !== 'function' && { method, encType }), onSubmit: submit, ...rest }, children)
}

