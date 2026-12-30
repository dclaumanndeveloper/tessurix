// biome-ignore-all lint/complexity/noBannedTypes: the types of the package.
/**
 * Forms with values, errors and touched fields kept in one place, with the names, the behaviour and the types of `formik` 2.
 */
import {
  type ChangeEvent,
  Children,
  Component,
  type ComponentClass,
  type ComponentType,
  type Consumer,
  type Context,
  createContext,
  createElement as h,
  type DetailedHTMLProps,
  type FC,
  type FocusEvent,
  type FormEvent,
  type FormHTMLAttributes,
  forwardRef,
  type ForwardRefExoticComponent,
  type FunctionComponent,
  type JSX,
  type Provider,
  type ReactNode,
  type Ref,
  type RefAttributes,
  type SetStateAction,
  type SyntheticEvent,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { clone, cloneDeep, isPlainObject, toPath } from '../../small/lodash-lang.js'
import isEqual from '../../small/react-fast-compare.js'

declare const process: { env: { NODE_ENV?: string } }
// biome-ignore lint/suspicious/noExplicitAny: a form keeps values of any type.
type Any = any

/** The values of the fields. */
export interface FormikValues {
  [field: string]: Any
}
/** The message of each field, with the shape of the values. */
export type FormikErrors<Values> = {
  [K in keyof Values]?: Values[K] extends Any[] ? (Values[K][number] extends object ? FormikErrors<Values[K][number]>[] | string | string[] : string | string[]) : Values[K] extends object ? FormikErrors<Values[K]> : string
}
/** Which fields were visited, with the shape of the values. */
export type FormikTouched<Values> = {
  [K in keyof Values]?: Values[K] extends Any[] ? (Values[K][number] extends object ? FormikTouched<Values[K][number]>[] : boolean) : Values[K] extends object ? FormikTouched<Values[K]> : boolean
}
export interface FormikState<Values> {
  values: Values
  errors: FormikErrors<Values>
  touched: FormikTouched<Values>
  isSubmitting: boolean
  isValidating: boolean
  /** Anything of yours about the whole form. */
  status?: Any
  /** How many times the form was sent. */
  submitCount: number
}
export interface FormikComputedProps<Values> {
  /** The values are not the first ones. */
  readonly dirty: boolean
  /** There is no error. */
  readonly isValid: boolean
  readonly initialValues: Values
  readonly initialErrors: FormikErrors<Values>
  readonly initialTouched: FormikTouched<Values>
  readonly initialStatus?: Any
}
export interface FormikHelpers<Values> {
  setStatus: (status?: Any) => void
  setErrors: (errors: FormikErrors<Values>) => void
  setSubmitting: (isSubmitting: boolean) => void
  setTouched: (touched: FormikTouched<Values>, shouldValidate?: boolean) => Promise<void | FormikErrors<Values>>
  setValues: (values: SetStateAction<Values>, shouldValidate?: boolean) => Promise<void | FormikErrors<Values>>
  setFieldValue: (field: string, value: Any, shouldValidate?: boolean) => Promise<void | FormikErrors<Values>>
  setFieldError: (field: string, message: string | undefined) => void
  setFieldTouched: (field: string, isTouched?: boolean, shouldValidate?: boolean) => Promise<void | FormikErrors<Values>>
  validateForm: (values?: Any) => Promise<FormikErrors<Values>>
  validateField: (field: string) => Promise<void> | Promise<string | undefined>
  resetForm: (nextState?: Partial<FormikState<Values>>) => void
  submitForm: () => Promise<void>
  setFormikState: (f: FormikState<Values> | ((prevState: FormikState<Values>) => FormikState<Values>), cb?: () => void) => void
}
export interface FormikHandlers {
  handleSubmit: (e?: FormEvent<HTMLFormElement>) => void
  handleReset: (e?: SyntheticEvent<Any>) => void
  handleBlur: {
    (e: FocusEvent<Any>): void
    /** With a name, returns the function for that field. */
    <T = string | Any>(fieldOrEvent: T): T extends string ? (e: Any) => void : void
  }
  handleChange: {
    (e: ChangeEvent<Any>): void
    /** With a name, returns the function for that field. */
    <T = string | ChangeEvent<Any>>(field: T): T extends ChangeEvent<Any> ? void : (e: string | ChangeEvent<Any>) => void
  }
  getFieldProps: <Value = Any>(props: string | FieldConfig<Value>) => FieldInputProps<Value>
  getFieldMeta: <Value>(name: string) => FieldMetaProps<Value>
  getFieldHelpers: <Value = Any>(name: string) => FieldHelperProps<Value>
}
export interface FormikSharedConfig<Props = {}> {
  validateOnChange?: boolean
  validateOnBlur?: boolean
  validateOnMount?: boolean
  /** The answer of `isValid` before any change. */
  isInitialValid?: boolean | ((props: Props) => boolean)
  /** Starts again when `initialValues` changes. */
  enableReinitialize?: boolean
}
export interface FormikConfig<Values> extends FormikSharedConfig {
  component?: ComponentType<FormikProps<Values>>
  /** @deprecated Give a function as the child. */
  render?: (props: FormikProps<Values>) => ReactNode
  children?: ((props: FormikProps<Values>) => ReactNode) | ReactNode
  initialValues: Values
  initialStatus?: Any
  initialErrors?: FormikErrors<Values>
  initialTouched?: FormikTouched<Values>
  onReset?: (values: Values, formikHelpers: FormikHelpers<Values>) => void
  onSubmit: (values: Values, formikHelpers: FormikHelpers<Values>) => void | Promise<Any>
  /** A Yup schema, or anything with its `validate`; or a function that returns one. */
  validationSchema?: Any | (() => Any)
  /** Returns the errors, or a promise of them. */
  validate?: (values: Values) => void | object | Promise<FormikErrors<Values>>
  innerRef?: Ref<FormikProps<Values>>
}
/** Everything that a form receives. */
export type FormikProps<Values> = FormikSharedConfig & FormikState<Values> & FormikHelpers<Values> & FormikHandlers & FormikComputedProps<Values> & FormikRegistration & { submitForm: () => Promise<Any> }
export interface FormikRegistration {
  registerField: (name: string, fns: { validate?: FieldValidator }) => void
  unregisterField: (name: string) => void
}
export type FormikContextType<Values> = FormikProps<Values> & Pick<FormikConfig<Values>, 'validate' | 'validationSchema'>
export interface SharedRenderProps<T> {
  component?: keyof JSX.IntrinsicElements | ComponentType<T | void>
  render?: (props: T) => ReactNode
  children?: (props: T) => ReactNode
}
export type GenericFieldHTMLAttributes = JSX.IntrinsicElements['input'] | JSX.IntrinsicElements['select'] | JSX.IntrinsicElements['textarea']
export interface FieldMetaProps<Value> {
  value: Value
  error?: string
  touched: boolean
  initialValue?: Value
  initialTouched: boolean
  initialError?: string
}
export interface FieldHelperProps<Value> {
  setValue: (value: Value, shouldValidate?: boolean) => Promise<void | FormikErrors<Value>>
  setTouched: (value: boolean, shouldValidate?: boolean) => Promise<void | FormikErrors<Value>>
  setError: (value: string | undefined) => void
}
export interface FieldInputProps<Value> {
  value: Value
  name: string
  multiple?: boolean
  checked?: boolean
  onChange: FormikHandlers['handleChange']
  onBlur: FormikHandlers['handleBlur']
}
export type FieldValidator = (value: Any) => string | void | Promise<string | void>

export interface FieldProps<V = Any, FormValues = Any> {
  field: FieldInputProps<V>
  form: FormikProps<FormValues>
  meta: FieldMetaProps<V>
}
export interface FieldConfig<V = Any> {
  /** A tag, or a component that receives `field` and `form`. */
  component?: string | ComponentType<FieldProps<V>> | ComponentType | ForwardRefExoticComponent<Any>
  /** A tag, or a component that receives the props of an input. */
  as?: ComponentType<FieldProps<V>['field']> | string | ComponentType | ForwardRefExoticComponent<Any>
  /** @deprecated Give a function as the child. */
  render?: (props: FieldProps<V>) => ReactNode
  children?: ((props: FieldProps<V>) => ReactNode) | ReactNode
  /** Validates only this field. */
  validate?: FieldValidator
  multiple?: boolean
  name: string
  type?: string
  value?: Any
  innerRef?: (instance: Any) => void
}
export type FieldAttributes<T> = { className?: string } & GenericFieldHTMLAttributes & FieldConfig<T> & T & { name: string }
export type FieldHookConfig<T> = GenericFieldHTMLAttributes & FieldConfig<T>
export interface FastFieldProps<V = Any> {
  field: FieldInputProps<V>
  meta: FieldMetaProps<V>
  form: FormikProps<V>
}
export type FastFieldConfig<T> = FieldConfig & { shouldUpdate?: (nextProps: T & GenericFieldHTMLAttributes, props: {}) => boolean }
export type FastFieldAttributes<T> = GenericFieldHTMLAttributes & FastFieldConfig<T> & T
export type FormikFormProps = Pick<FormHTMLAttributes<HTMLFormElement>, Exclude<keyof FormHTMLAttributes<HTMLFormElement>, 'onReset' | 'onSubmit'>>

const say = (message: string) => console.warn(`Warning: ${message}`)

/* What the package gives about values */

export const isEmptyArray = (value?: Any): boolean => Array.isArray(value) && value.length === 0
export const isFunction = (obj: Any): obj is Function => typeof obj === 'function'
export const isObject = (obj: Any): obj is Object => obj !== null && typeof obj === 'object'
export const isInteger = (obj: Any): boolean => String(Math.floor(Number(obj))) === obj
export const isString = (obj: Any): obj is string => Object.prototype.toString.call(obj) === '[object String]'
const notNumber = (obj: Any): boolean => Number.isNaN(obj)
export { notNumber as isNaN }
export const isEmptyChildren = (children: Any): boolean => Children.count(children) === 0
export const isPromise = (value: Any): value is PromiseLike<Any> => isObject(value) && isFunction((value as Any).then)
export const isInputEvent = (value: Any): value is SyntheticEvent<Any, Event> => value && isObject(value) && isObject((value as Any).target)
export function getActiveElement(doc: Document | undefined = typeof document === 'undefined' ? undefined : document): Element | null {
  return doc ? doc.activeElement || doc.body : null
}

/** Most names have one part: those do not need the reader of paths. */
const parts = (path: string | string[]): string[] => (typeof path === 'string' && path && !/[.[]/.test(path) ? [path] : toPath(path))

/** The value at a path such as `friends[0].name`. */
export function getIn(obj: Any, key: string | string[], def?: Any, p = 0): Any {
  const path = parts(key)
  let at = p
  let value = obj
  while (value && at < path.length) value = value[path[at++] as string]
  return (at !== path.length && !value) || value === undefined ? def : value
}
/** A copy of the object with another value at the path. Only what is on the path is copied; without a change, the same object. */
export function setIn(obj: Any, path: string, value: Any): Any {
  const result = clone(obj)
  const names = parts(path), last = names.length - 1
  let place = result
  let old = obj
  for (let i = 0; i < last; i++) {
    const name = names[i] as string, next = names[i + 1]
    old = old ? old[name] : undefined
    place[name] = old && typeof old === 'object' ? clone(old) : isInteger(next) && Number(next) >= 0 ? [] : {}
    place = place[name]
  }
  const name = names.at(-1) as string
  if ((last > 0 ? place : obj)[name] === value) return obj
  if (value === undefined) delete place[name]
  else place[name] = value
  return result
}
/** The same shape with `value` in every place. */
export function setNestedObjectValues<T>(object: Any, value: Any, visited: Any = new WeakMap(), response: Any = {}): T {
  for (const key of Object.keys(object)) {
    const own = object[key]
    if (!isObject(own)) response[key] = value
    else if (!visited.get(own)) {
      visited.set(own, true)
      response[key] = Array.isArray(own) ? [] : {}
      setNestedObjectValues(own, value, visited, response[key])
    }
  }
  return response
}

/* The errors of the fields, of the schema and of the function are joined in one object */

const joins = (value: Any) => isObject(value) && !(value instanceof RegExp) && !(value instanceof Date) && !(value as Any).$$typeof
const copied = (value: Any): Any => (joins(value) ? join(Array.isArray(value) ? [] : {}, value) : value)
function join(target: Any, source: Any): Any {
  const list = Array.isArray(source)
  if (list !== Array.isArray(target)) return copied(source)
  if (list) {
    const result = target.slice()
    source.forEach((item: Any, index: number) => {
      if (result[index] === undefined) result[index] = copied(item)
      else if (joins(item)) result[index] = join(target[index], item)
      else if (!target.includes(item)) result.push(item)
    })
    return result
  }
  const result: Any = {}
  if (joins(target)) for (const key of Object.keys(target)) result[key] = copied(target[key])
  for (const key of Object.keys(source)) result[key] = joins(source[key]) && target[key] ? join(target[key], source[key]) : copied(source[key])
  return result
}

/** The errors of Yup, by field. Only the first of each field stays. */
export function yupToFormErrors<Values>(yupError: Any): FormikErrors<Values> {
  let errors: Any = {}
  if (!yupError.inner) return errors
  if (yupError.inner.length === 0) return setIn(errors, yupError.path, yupError.message)
  for (const error of yupError.inner) if (!getIn(errors, error.path)) errors = setIn(errors, error.path, error.message)
  return errors
}
export function validateYupSchema<T extends FormikValues>(values: T, schema: Any, sync = false, context?: Any): Promise<Partial<T>> {
  const ready = prepareDataForValidation(values)
  return schema[sync ? 'validateSync' : 'validate'](ready, { abortEarly: false, context: context || ready })
}
/** A copy with `undefined` in place of the empty texts, for a required field to be missing. */
export function prepareDataForValidation<T extends FormikValues>(values: T): FormikValues {
  const result: Any = Array.isArray(values) ? [] : {}
  const ready = (value: Any) => (value === '' ? undefined : value)
  for (const key of Object.keys(values)) {
    const value = values[key]
    result[key] = Array.isArray(value) ? value.map((item) => (Array.isArray(item) || isPlainObject(item) ? prepareDataForValidation(item) : ready(item))) : isPlainObject(value) ? prepareDataForValidation(value) : ready(value)
  }
  return result
}

const checkboxValue = (old: Any, checked: boolean, value: Any): Any => {
  if (typeof old === 'boolean') return Boolean(checked)
  const list = Array.isArray(old) ? old : []
  if (!Array.isArray(old) && (!value || String(value) === 'true' || String(value) === 'false')) return Boolean(checked)
  const at = list.indexOf(value)
  if (at < 0) return checked && value ? list.concat(value) : list
  return checked ? (value ? list : without(list, at)) : without(list, at)
}
const without = (list: Any[], at: number) => list.slice(0, at).concat(list.slice(at + 1))

const noErrors = {}
const noTouched = {}
/** What the field is called: the name given, or `name`, or `id`. */
const nameOf = (path: string | undefined, { name, id, outerHTML }: Any, handler: string, anchor: string): string => {
  const field = path || name || id
  if (!field && process.env.NODE_ENV !== 'production')
    console.warn(`Warning: Formik called \`${handler}\`, but you forgot to pass an \`id\` or \`name\` attribute to your input:\n    ${outerHTML}\n    Formik cannot determine which value to update. For more info see https://formik.org/docs/api/formik#${anchor}\n  `)
  return field
}
const stop = (e: Any) => {
  if (isFunction(e?.preventDefault)) e.preventDefault()
  if (isFunction(e?.stopPropagation)) e.stopPropagation()
}

type Formed<Values> = {
  initialValues: Values
  initialErrors: FormikErrors<unknown>
  initialTouched: FormikTouched<unknown>
  initialStatus: Any
  handleBlur: { (e: FocusEvent<Any, Element>): void; <T = Any>(fieldOrEvent: T): T extends string ? (e: Any) => void : void }
  handleChange: { (e: ChangeEvent<Any>): void; <T = string | ChangeEvent<Any>>(field: T): T extends ChangeEvent<Any> ? void : (e: string | ChangeEvent<Any>) => void }
  handleReset: (e: Any) => void
  handleSubmit: (e?: FormEvent<HTMLFormElement>) => void
  resetForm: (nextState?: Partial<FormikState<Values>>) => void
  setErrors: (errors: FormikErrors<Values>) => void
  setFormikState: (stateOrCb: FormikState<Values> | ((state: FormikState<Values>) => FormikState<Values>)) => void
  setFieldTouched: (field: string, touched?: boolean, shouldValidate?: boolean) => Promise<FormikErrors<Values>> | Promise<void>
  setFieldValue: (field: string, value: SetStateAction<Any>, shouldValidate?: boolean) => Promise<FormikErrors<Values>> | Promise<void>
  setFieldError: (field: string, value: string | undefined) => void
  setStatus: (status: Any) => void
  setSubmitting: (isSubmitting: boolean) => void
  setTouched: (touched: FormikTouched<Values>, shouldValidate?: boolean) => Promise<FormikErrors<Values>> | Promise<void>
  setValues: (values: SetStateAction<Values>, shouldValidate?: boolean) => Promise<FormikErrors<Values>> | Promise<void>
  submitForm: () => Promise<Any>
  validateForm: (values?: Values) => Promise<FormikErrors<Values>>
  validateField: (name: string) => Promise<void> | Promise<string | undefined>
  isValid: boolean
  dirty: boolean
  unregisterField: (name: string) => void
  registerField: (name: string, { validate }: Any) => void
  getFieldProps: (nameOrOptions: string | FieldConfig<Any>) => FieldInputProps<Any>
  getFieldMeta: (name: string) => FieldMetaProps<Any>
  getFieldHelpers: (name: string) => FieldHelperProps<Any>
  validateOnBlur: boolean
  validateOnChange: boolean
  validateOnMount: boolean
  values: Values
  errors: FormikErrors<Values>
  touched: FormikTouched<Values>
  isSubmitting: boolean
  isValidating: boolean
  status?: Any
  submitCount: number
}

/** The form without a component. The fields inside need `<Formik>` or `<FormikProvider value={…}>`. */
export function useFormik<Values extends FormikValues = FormikValues>({ validateOnChange = true, validateOnBlur = true, validateOnMount = false, isInitialValid, enableReinitialize = false, onSubmit, ...rest }: FormikConfig<Values>): Formed<Values> {
  const props: Any = { validateOnChange, validateOnBlur, validateOnMount, onSubmit, ...rest }
  const first = useRef({ values: props.initialValues, errors: props.initialErrors || noErrors, touched: props.initialTouched || noTouched, status: props.initialStatus }).current as Any
  const mounted = useRef(false)
  const [, draw] = useState(0)
  const [store] = useState(() => {
    const fields: Record<string, { validate?: FieldValidator }> = {}
    return {
      fields,
      state: { values: cloneDeep(props.initialValues), errors: cloneDeep(props.initialErrors) || noErrors, touched: cloneDeep(props.initialTouched) || noTouched, status: cloneDeep(props.initialStatus), isSubmitting: false, isValidating: false, submitCount: 0 } as Any,
    }
  })
  // The functions below read what was drawn last, as in the package: two changes in the same event see the same values
  const state = store.state as FormikState<Any>

  if (process.env.NODE_ENV !== 'production') {
    useEffect(() => {
      if (isInitialValid !== undefined) say('isInitialValid has been deprecated and will be removed in future versions of Formik. Please use initialErrors or validateOnMount instead.')
    }, [])
  }

  /* What does not need the last props */
  const [own] = useState(() => {
    const put = (change: Partial<FormikState<Any>>) => update((old) => ({ ...old, ...change }))
    const update = (change: (old: FormikState<Any>) => FormikState<Any>) => {
      const old = store.state
      store.state = change(old)
      if (old !== store.state) draw((count) => count + 1)
    }
    const setFieldError = (field: string, value: string | undefined) => put({ errors: setIn(store.state.errors, field, value) })
    return {
      put,
      setFieldError,
      setErrors: (errors: Any) => {
        if (!isEqual(store.state.errors, errors)) put({ errors })
      },
      setStatus: (status: Any) => put({ status }),
      setSubmitting: (isSubmitting: boolean) => put({ isSubmitting }),
      setFormikState: (next: Any) => update(isFunction(next) ? (next as Any) : () => next),
      registerField: (name: string, { validate }: Any) => {
        store.fields[name] = { validate }
      },
      unregisterField: (name: string) => {
        delete store.fields[name]
      },
      getFieldHelpers: (name: string): FieldHelperProps<Any> => ({
        setValue: (value, shouldValidate) => stable.setFieldValue(name, value, shouldValidate) as Any,
        setTouched: (value, shouldValidate) => stable.setFieldTouched(name, value, shouldValidate) as Any,
        setError: (value) => setFieldError(name, value),
      }),
    }
  })
  const { put, setErrors, setFieldError, setStatus, setSubmitting, setFormikState, registerField, unregisterField, getFieldHelpers } = own

  const runFields = (values: Any) => {
    const names = Object.keys(store.fields).filter((name) => isFunction(store.fields[name]?.validate))
    return Promise.all(names.map((name) => new Promise((resolve) => resolve(store.fields[name]?.validate?.(getIn(values, name)))))).then((list) => list.reduce((errors: Any, error, index) => (error ? setIn(errors, names[index] as string, error) : errors), {}))
  }
  const failed = (prop: string) => (error: Any) => {
    if (process.env.NODE_ENV !== 'production') console.warn(`Warning: An unhandled error was caught during validation in <Formik ${prop} />`, error)
    throw error
  }
  const runFunction = (values: Any) =>
    new Promise((resolve) => {
      const errors = props.validate(values)
      resolve(isPromise(errors) ? errors.then((found) => found || noErrors, failed('validate')) : (errors ?? noErrors))
    })
  const runSchema = (values: Any, field?: string): Promise<Any> => {
    const { validationSchema } = props
    const schema = isFunction(validationSchema) ? validationSchema(field) : validationSchema
    const found: Promise<Any> = field && schema.validateAt ? schema.validateAt(field, values) : validateYupSchema(values, schema)
    return found.then(
      () => noErrors,
      (error) => (error.name === 'ValidationError' ? yupToFormErrors(error) : failed('validationSchema')(error)),
    )
  }

  /** The functions of this drawing. The form gives others, that never change and call the newest of these. */
  const now = {
    validateForm(values: Any = state.values): Promise<Any> {
      put({ isValidating: true })
      return Promise.all([runFields(values), props.validationSchema ? runSchema(values) : {}, props.validate ? runFunction(values) : {}]).then((found) => {
        const errors = found.reduce((all: Any, some) => join(all, some))
        if (mounted.current) {
          put({ isValidating: false })
          setErrors(errors)
        }
        return errors
      })
    },
    validateField(name: string): Promise<Any> {
      const validate = store.fields[name]?.validate
      if (isFunction(validate)) {
        const error: Any = validate(getIn(state.values, name))
        if (!isPromise(error)) {
          setFieldError(name, error)
          return Promise.resolve(error)
        }
        put({ isValidating: true })
        return Promise.resolve(error).then((found) => {
          setFieldError(name, found)
          put({ isValidating: false })
        })
      }
      if (!props.validationSchema) return Promise.resolve()
      put({ isValidating: true })
      return runSchema(state.values, name).then((errors) => {
        setFieldError(name, getIn(errors, name))
        put({ isValidating: false })
      })
    },
    setTouched(touched: Any, shouldValidate = validateOnBlur): Promise<Any> {
      put({ touched })
      return shouldValidate ? stable.validateForm(state.values) : Promise.resolve()
    },
    setValues(values: Any, shouldValidate = validateOnChange): Promise<Any> {
      const next = isFunction(values) ? values(state.values) : values
      put({ values: next })
      return shouldValidate ? stable.validateForm(next) : Promise.resolve()
    },
    setFieldValue(field: string, value: Any, shouldValidate = validateOnChange): Promise<Any> {
      const next = isFunction(value) ? value(getIn(state.values, field)) : value
      put({ values: setIn(store.state.values, field, next) })
      return shouldValidate ? stable.validateForm(setIn(state.values, field, next)) : Promise.resolve()
    },
    setFieldTouched(field: string, touched = true, shouldValidate = validateOnBlur): Promise<Any> {
      put({ touched: setIn(store.state.touched, field, touched) })
      return shouldValidate ? stable.validateForm(state.values) : Promise.resolve()
    },
    change(given: Any, path?: string): void {
      let field = path as string, value = given
      // A text comes from a field of React Native
      if (!isString(given)) {
        given.persist?.()
        const target = given.target || given.currentTarget, { type, checked, options, multiple } = target
        field = nameOf(path, target, 'handleChange', 'handlechange-e-reactchangeeventany--void')
        value = target.value
        if (/number|range/.test(type)) {
          value = Number.parseFloat(value)
          if (Number.isNaN(value)) value = ''
        } else if (/checkbox/.test(type)) value = checkboxValue(getIn(state.values, field), checked, value)
        else if (options && multiple) value = Array.from(options as Any[]).flatMap((option) => (option.selected ? [option.value] : []))
      }
      if (field) stable.setFieldValue(field, value)
    },
    blur(e: Any, path?: string): void {
      e.persist?.()
      stable.setFieldTouched(nameOf(path, e.target, 'handleBlur', 'handleblur-e-any--void'), true)
    },
    submitForm(): Promise<Any> {
      put({ touched: setNestedObjectValues(store.state.values, true), isSubmitting: true, submitCount: store.state.submitCount + 1 })
      return stable.validateForm().then((errors) => {
        const broken = errors instanceof Error
        if (broken || Object.keys(errors).length) {
          if (!mounted.current) return
          setSubmitting(false)
          if (broken) throw errors
          return
        }
        const sent = stable.send()
        // Without a promise, the page says when it ended, with setSubmitting(false)
        if (sent === undefined) return
        return Promise.resolve(sent).then(
          (result) => {
            if (mounted.current) setSubmitting(false)
            return result
          },
          (error) => {
            if (!mounted.current) return
            setSubmitting(false)
            throw error
          },
        )
      })
    },
    send: (): Any => onSubmit(state.values as Values, helpers as Any),
    handleSubmit(e?: Any): void {
      stop(e)
      if (process.env.NODE_ENV !== 'production') {
        const active = getActiveElement()
        if (active instanceof HTMLButtonElement && !active.hasAttribute('type')) say('You submitted a Formik form using a button with an unspecified `type` attribute.  Most browsers default button elements to `type="submit"`. If this is not a submit button, please add `type="button"`.')
      }
      stable.submitForm().catch((reason) => console.warn('Warning: An unhandled error was caught from submitForm()', reason))
    },
    reset(next?: Any): void {
      first.values = next?.values || first.values
      first.errors = next?.errors || first.errors || props.initialErrors || {}
      first.touched = next?.touched || first.touched || props.initialTouched || {}
      first.status = next?.status || first.status || props.initialStatus
      const { values, errors, touched, status } = first
      const finish = () => put({ values, errors, touched, status, isSubmitting: Boolean(next?.isSubmitting), isValidating: Boolean(next?.isValidating), submitCount: typeof next?.submitCount === 'number' ? next.submitCount || 0 : 0 })
      const waits = props.onReset?.(state.values, helpers)
      if (isPromise(waits)) waits.then(finish)
      else finish()
    },
  }
  const newest = useRef(now)
  useLayoutEffect(() => {
    newest.current = now
  })
  const [stable] = useState(() => {
    const call = <Name extends keyof typeof now>(name: Name) => ((...args: Any[]) => (newest.current[name] as Any)(...args)) as (typeof now)[Name]
    const either = (name: 'change' | 'blur') => (given: Any) => (isString(given) ? (e: Any) => newest.current[name](e, given) : newest.current[name](given))
    return {
      validateForm: call('validateForm'),
      validateField: call('validateField'),
      setTouched: call('setTouched'),
      setValues: call('setValues'),
      setFieldValue: call('setFieldValue'),
      setFieldTouched: call('setFieldTouched'),
      submitForm: call('submitForm'),
      send: call('send'),
      handleSubmit: call('handleSubmit'),
      handleChange: either('change') as Any,
      handleBlur: either('blur') as Any,
      reset: call('reset'),
    }
  })
  const { validateForm, validateField, setTouched, setValues, setFieldValue, setFieldTouched, submitForm, handleSubmit, handleChange, handleBlur } = stable
  const { initialErrors, initialStatus, initialTouched, initialValues, onReset } = props
  // As in the package, it is another function when one of these changes
  const resetForm = useCallback((next?: Any) => stable.reset(next), [initialErrors, initialStatus, initialTouched, onReset])
  const resetNow = useRef(resetForm)
  useLayoutEffect(() => {
    resetNow.current = resetForm
  })
  const [handleReset] = useState(() => (e: Any) => {
    stop(e)
    resetNow.current()
  })
  const helpers = { resetForm, validateForm, validateField, setErrors, setFieldError, setFieldTouched, setFieldValue, setStatus, setSubmitting, setTouched, setValues, setFormikState, submitForm }

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (validateOnMount && isEqual(first.values, initialValues)) validateForm(first.values)
  }, [validateOnMount, validateForm])
  // The page gave other first values
  useEffect(() => {
    if (!enableReinitialize || isEqual(first.values, initialValues)) return
    first.values = initialValues
    resetForm()
    if (validateOnMount) validateForm(first.values)
  }, [enableReinitialize, initialValues, resetForm, validateOnMount, validateForm])
  useEffect(() => {
    if (!enableReinitialize || isEqual(first.errors, initialErrors)) return
    first.errors = initialErrors || noErrors
    setErrors(first.errors)
  }, [enableReinitialize, initialErrors])
  useEffect(() => {
    if (!enableReinitialize || isEqual(first.touched, initialTouched)) return
    first.touched = initialTouched || noTouched
    put({ touched: first.touched })
  }, [enableReinitialize, initialTouched])
  useEffect(() => {
    if (!enableReinitialize || isEqual(first.status, initialStatus)) return
    first.status = initialStatus
    setStatus(initialStatus)
  }, [enableReinitialize, initialStatus, initialTouched])

  const { values, errors, touched } = state
  const getFieldMeta = useCallback(
    (name: string): FieldMetaProps<Any> => ({
      value: getIn(values, name),
      error: getIn(errors, name),
      touched: Boolean(getIn(touched, name)),
      initialValue: getIn(first.values, name),
      initialTouched: Boolean(getIn(first.touched, name)),
      initialError: getIn(first.errors, name),
    }),
    [errors, touched, values],
  )
  const getFieldProps = useCallback(
    (given: string | FieldConfig<Any>): FieldInputProps<Any> => {
      const options: Any = isObject(given) ? given : { name: given }
      const value = getIn(values, options.name)
      const field: FieldInputProps<Any> = { name: options.name, value, onChange: handleChange, onBlur: handleBlur }
      if (options.type === 'checkbox') {
        if (options.value === undefined) field.checked = Boolean(value)
        else {
          field.checked = Array.isArray(value) && value.includes(options.value)
          field.value = options.value
        }
      } else if (options.type === 'radio') {
        field.checked = value === options.value
        field.value = options.value
      } else if (options.as === 'select' && options.multiple) {
        field.value = field.value || []
        field.multiple = true
      }
      return field
    },
    [handleBlur, handleChange, values],
  )

  const dirty = useMemo(() => !isEqual(first.values, values), [first.values, values])
  const clean = errors && Object.keys(errors).length === 0
  const isValid = isInitialValid === undefined || dirty ? clean : isFunction(isInitialValid) ? (isInitialValid as Any)(props) : isInitialValid

  return {
    ...(state as FormikState<Values>),
    initialValues: first.values,
    initialErrors: first.errors,
    initialTouched: first.touched,
    initialStatus: first.status,
    handleBlur,
    handleChange,
    handleReset,
    handleSubmit,
    resetForm,
    setErrors,
    setFormikState,
    setFieldTouched,
    setFieldValue,
    setFieldError,
    setStatus,
    setSubmitting,
    setTouched,
    setValues,
    submitForm,
    validateForm,
    validateField,
    isValid,
    dirty,
    unregisterField,
    registerField,
    getFieldProps,
    getFieldMeta,
    getFieldHelpers,
    validateOnBlur,
    validateOnChange,
    validateOnMount,
  }
}

export const FormikContext: Context<FormikContextType<Any>> = /* @__PURE__ */ Object.assign(/* @__PURE__ */ createContext<Any>(undefined), { displayName: 'FormikContext' })
export const FormikProvider: Provider<FormikContextType<Any>> = FormikContext as Any
export const FormikConsumer: Consumer<FormikContextType<Any>> = /* @__PURE__ */ (() => FormikContext.Consumer)()
export function useFormikContext<Values>(): FormikContextType<Values> {
  const formik = useContext(FormikContext)
  if (!formik && process.env.NODE_ENV !== 'production') say('Formik context is undefined, please verify you are calling useFormikContext() as child of a <Formik> component.')
  return formik
}

/** What is inside: a component, a function or one element. */
const inner = ({ component, render, children }: Any, given: Any) => (component ? h(component, given) : render ? render(given) : isFunction(children) ? children(given) : children && !isEmptyChildren(children) ? Children.only(children) : null)

/** The form. Inside it, `<Form>`, `<Field>`, `<FieldArray>` and `<ErrorMessage>` find their values. */
export function Formik<Values extends FormikValues = FormikValues, ExtraProps = {}>(props: FormikConfig<Values> & ExtraProps): JSX.Element {
  const formik = useFormik(props)
  useImperativeHandle(props.innerRef, () => formik as Any)
  if (process.env.NODE_ENV !== 'production') {
    useEffect(() => {
      if (props.render) say('<Formik render> has been deprecated and will be removed in future versions of Formik. Please use a child callback function instead. To get rid of this warning, replace <Formik render={(props) => ...} /> with <Formik>{(props) => ...}</Formik>')
    }, [])
  }
  return h(FormikContext, { value: formik as Any }, inner(props, formik))
}

export function useField<Val = Any>(propsOrFieldName: string | FieldHookConfig<Val>): [FieldInputProps<Val>, FieldMetaProps<Val>, FieldHelperProps<Val>] {
  const formik = useFormikContext<Any>()
  const { getFieldProps, getFieldMeta, getFieldHelpers, registerField, unregisterField } = formik
  const props: Any = isObject(propsOrFieldName) ? propsOrFieldName : { name: propsOrFieldName }
  const { name, validate } = props
  useEffect(() => {
    if (!name) return
    registerField(name, { validate })
    return () => unregisterField(name)
  }, [registerField, unregisterField, name, validate])
  if (!name && process.env.NODE_ENV !== 'production') say('Invalid field name. Either pass `useField` a string or an object containing a `name` key.')
  const helpers = useMemo(() => getFieldHelpers<Val>(name), [getFieldHelpers, name])
  return [getFieldProps<Val>(props), getFieldMeta<Val>(name), helpers]
}

/** Two ways of drawing the same field do not go together. */
const mixed = (kind: string, { as, component, render, children }: Any) => {
  const call = isFunction(children)
  if (as && call) say(`You should not use <${kind} as> and <${kind} children> as a function in the same <${kind}> component; <${kind} as> will be ignored.`)
  if (component && call) say(`You should not use <${kind} component> and <${kind} children> as a function in the same <${kind}> component; <${kind} component> will be ignored.`)
  if (render && children && !isEmptyChildren(children)) say(`You should not use <${kind} render> and <${kind} children> in the same <${kind}> component; <${kind} children> will be ignored`)
}
const withoutRules = ({ validate: _validate, validationSchema: _schema, ...form }: Any) => form
/** `extra` is what only one of the two components gives. */
const drawField = ({ as, component, render, children }: Any, props: Any, field: Any, meta: Any, form: Any, whole: Any, extra?: Any) => {
  if (render) return render({ field, form, meta })
  if (isFunction(children)) return children({ field, form, meta })
  const tag = component || as || 'input'
  if (typeof tag === 'string') {
    const { innerRef, ...rest } = props
    return h(tag, { ref: innerRef, ...field, ...rest, ...extra }, children)
  }
  return component ? h(component, { field, form: whole, ...props, ...extra }, children) : h(tag, { ...field, ...props, ...extra }, children)
}

/** A field of the form: an `<input>`, or what `as`, `component` or a function draws. */
export function Field({ validate, name, render, children, as, component, className, ...props }: FieldAttributes<Any>): Any {
  const formik = useFormikContext<Any>()
  if (process.env.NODE_ENV !== 'production') {
    useEffect(() => {
      if (render) say(`<Field render> has been deprecated and will be removed in future versions of Formik. Please use a child callback function instead. To get rid of this warning, replace <Field name="${name}" render={({field, form}) => ...} /> with <Field name="${name}">{({field, form, meta}) => ...}</Field>`)
      mixed('Field', { as, component, render, children })
    }, [])
  }
  const { registerField, unregisterField } = formik
  useEffect(() => {
    registerField(name, { validate })
    return () => unregisterField(name)
  }, [registerField, unregisterField, name, validate])
  const form = withoutRules(formik)
  return drawField({ as, component, render, children }, props, formik.getFieldProps({ name, ...props } as Any), formik.getFieldMeta(name), form, form, { className })
}

/** The `<form>`, with the functions that send and reset. */
export const Form: ForwardRefExoticComponent<Omit<DetailedHTMLProps<FormHTMLAttributes<HTMLFormElement>, HTMLFormElement>, 'ref'> & RefAttributes<HTMLFormElement>> = /* @__PURE__ */ (() => {
  const component = forwardRef<HTMLFormElement, Any>(({ action, ...rest }, ref) => {
    const { handleReset, handleSubmit } = useFormikContext<Any>()
    // iOS shows the key to send only when there is an action
    return h('form', { onSubmit: handleSubmit, ref, onReset: handleReset, action: action ?? '#', ...rest })
  })
  component.displayName = 'Form'
  return component
})()

const reactOnly = new Set(['$$typeof', 'render', 'compare', 'type', 'childContextTypes', 'contextType', 'contextTypes', 'defaultProps', 'displayName', 'getDefaultProps', 'getDerivedStateFromError', 'getDerivedStateFromProps', 'mixins', 'propTypes', 'name', 'length', 'prototype', 'caller', 'callee', 'arguments', 'arity'])
/** Gives the static members of a component to the one around it. */
const withStatics = (target: Any, source: Any): Any => {
  if (typeof source === 'string') return target
  for (let from = source; from && from !== Object.prototype && from !== Function.prototype && from !== Component && from !== Component.prototype; from = Object.getPrototypeOf(from))
    for (const key of Reflect.ownKeys(from)) if (!reactOnly.has(key as string) && !Object.hasOwn(target, key)) Object.defineProperty(target, key, Object.getOwnPropertyDescriptor(from, key) as PropertyDescriptor)
  return target
}
const titleOf = (component: Any): string => component.displayName || component.name || component.constructor?.name || 'Component'

/** The static members that go with the component. */
type Statics<C> = Omit<C, 'prototype' | 'displayName' | 'defaultProps' | 'propTypes' | 'contextType' | 'contextTypes' | 'getDerivedStateFromProps' | 'getDerivedStateFromError'>
/** Gives the form to a component, in the prop `formik`. */
export function connect<OuterProps, Values = {}>(Comp: ComponentType<OuterProps & { formik: FormikContextType<Values> }>): FC<OuterProps> & Statics<ComponentClass<OuterProps & { formik: FormikContextType<Values> }>> {
  const Connected: Any = (props: Any) => {
    const formik = useContext(FormikContext)
    if (!formik && process.env.NODE_ENV !== 'production') say(`Formik context is undefined, please verify you are rendering <Form>, <Field>, <FastField>, <FieldArray>, or your custom context-using component as a child of a <Formik> component. Component name: ${Comp.name}`)
    return h(Comp as Any, { ...props, formik })
  }
  Connected.WrappedComponent = Comp
  Connected.displayName = `FormikConnect(${titleOf(Comp)})`
  return withStatics(Connected, Comp)
}

/** @deprecated Write `OuterProps & FormikProps<Values>`. */
export type InjectedFormikProps<Props, Values> = Props & FormikProps<Values>
export type FormikBag<P, V> = { props: P } & FormikHelpers<V>
export interface WithFormikConfig<Props, Values extends FormikValues = FormikValues, DeprecatedPayload = Values> extends FormikSharedConfig<Props> {
  displayName?: string
  handleSubmit: (values: Values, formikBag: FormikBag<Props, Values>) => void
  mapPropsToValues?: (props: Props) => Values
  mapPropsToStatus?: (props: Props) => Any
  mapPropsToTouched?: (props: Props) => FormikTouched<Values>
  mapPropsToErrors?: (props: Props) => FormikErrors<Values>
  /** @deprecated It does nothing. */
  mapValuesToPayload?: (values: Values) => DeprecatedPayload
  validationSchema?: Any | ((props: Props) => Any)
  validate?: (values: Values, props: Props) => void | object | Promise<Any>
}
export type CompositeComponent<P> = ComponentClass<P> | FunctionComponent<P>
export type ComponentDecorator<TOwnProps, TMergedProps> = (component: CompositeComponent<TMergedProps>) => ComponentType<TOwnProps>
export type InferableComponentDecorator<TOwnProps> = <T extends CompositeComponent<TOwnProps>>(component: T) => T
const plainProps = (props: Any): Any => Object.fromEntries(Object.entries(props).filter(([, value]) => typeof value !== 'function'))
/** Puts a component inside a form made from its props. */
export function withFormik<OuterProps extends object, Values extends FormikValues, Payload = Values>({ mapPropsToValues = plainProps, ...config }: WithFormikConfig<OuterProps, Values, Payload>): ComponentDecorator<OuterProps, OuterProps & FormikProps<Values>> {
  return (Inner: Any): Any => {
    class WithFormik extends Component<Any> {
      static displayName = `WithFormik(${titleOf(Inner)})`
      _validate = (values: Any) => config.validate?.(values, this.props as Any)
      _schema = () => (isFunction(config.validationSchema) ? config.validationSchema(this.props) : config.validationSchema)
      _submit = (values: Any, actions: Any) => config.handleSubmit(values, { ...actions, props: this.props })
      _draw = (formik: Any) => h(Inner, { ...this.props, ...formik })
      override render() {
        const { children: _children, ...props } = this.props
        return h(Formik as Any, {
          ...props,
          ...config,
          validate: config.validate && this._validate,
          validationSchema: config.validationSchema && this._schema,
          initialValues: mapPropsToValues(this.props as Any),
          initialStatus: config.mapPropsToStatus?.(this.props as Any),
          initialErrors: config.mapPropsToErrors?.(this.props as Any),
          initialTouched: config.mapPropsToTouched?.(this.props as Any),
          onSubmit: this._submit,
          children: this._draw,
        })
      }
    }
    return withStatics(WithFormik, Inner)
  }
}

export type FieldArrayRenderProps = ArrayHelpers & { form: FormikProps<Any>; name: string }
export type FieldArrayConfig = {
  /** The path of the list. */
  name: string
  /** Validates the form after a change of the list. */
  validateOnChange?: boolean
} & SharedRenderProps<FieldArrayRenderProps>
/** The changes of a list. Each one has a `handle…`, that returns the function for a button. */
export interface ArrayHelpers<T extends Any[] = Any[]> {
  push<X extends T[number] = T[number]>(obj: X): void
  handlePush<X extends T[number] = T[number]>(obj: X): () => void
  swap: (indexA: number, indexB: number) => void
  handleSwap: (indexA: number, indexB: number) => () => void
  move: (from: number, to: number) => void
  handleMove: (from: number, to: number) => () => void
  insert<X extends T[number] = T[number]>(index: number, value: X): void
  handleInsert<X extends T[number] = T[number]>(index: number, value: X): () => void
  replace<X extends T[number] = T[number]>(index: number, value: X): void
  handleReplace<X extends T[number] = T[number]>(index: number, value: X): () => void
  /** Returns the new length. */
  unshift<X extends T[number] = T[number]>(value: X): number
  handleUnshift<X extends T[number] = T[number]>(value: X): () => void
  handleRemove: (index: number) => () => void
  handlePop: () => () => void
  remove<X extends T[number] = T[number]>(index: number): X | undefined
  pop<X extends T[number] = T[number]>(): X | undefined
}

/** A new list, also from an object with numbers as the names. */
const listOf = (list: Any): Any[] => {
  if (!list) return []
  if (Array.isArray(list)) return [...list]
  return Array.from({ ...list, length: Object.keys(list).reduce((max, key) => Math.max(max, Number.parseInt(key, 10) || 0), 0) + 1 })
}
const changed = (list: Any, change: (copy: Any[]) => void) => {
  const copy = listOf(list)
  change(copy)
  return copy
}
export const move = <T>(array: T[], from: number, to: number): unknown[] =>
  changed(array, (copy) => {
    const value = copy[from]
    copy.splice(from, 1)
    copy.splice(to, 0, value)
  })
export const swap = <T>(arrayLike: ArrayLike<T>, indexA: number, indexB: number): unknown[] =>
  changed(arrayLike, (copy) => {
    const value = copy[indexA]
    copy[indexA] = copy[indexB]
    copy[indexB] = value
  })
export const insert = <T>(arrayLike: ArrayLike<T>, index: number, value: T): unknown[] => changed(arrayLike, (copy) => copy.splice(index, 0, value))
export const replace = <T>(arrayLike: ArrayLike<T>, index: number, value: T): unknown[] =>
  changed(arrayLike, (copy) => {
    copy[index] = value
  })

class FieldArrayInner extends Component<Any> {
  static defaultProps = { validateOnChange: true }

  /** Changes the list, and the touched fields and the errors that go with it: `beside` is the change for these. */
  _change(change: (list: Any) => Any, beside?: (list: Any) => Any) {
    const { name, formik } = this.props
    formik.setFormikState((old: Any) => {
      const values = setIn(old.values, name, change(getIn(old.values, name)))
      if (!beside) return { ...old, values }
      const other = (all: Any) => {
        const list = getIn(all, name)
        // The message of the whole list is a text
        const next = isObject(list) ? beside(listOf(list)) : list
        return setIn(all, name, isEmptyArray(next) ? undefined : next)
      }
      const errors = other(old.errors)
      return { ...old, values, errors, touched: other(old.touched) }
    })
  }
  _same(change: (list: Any) => Any) {
    this._change(change, change)
  }
  /** Changes the three and returns what went out of the values. */
  _take(change: (list: Any, keep: (value: Any) => void) => Any) {
    let taken: Any
    let first = true
    this._same((list) =>
      change(list, (value) => {
        if (first) taken = value
        first = false
      }),
    )
    return taken
  }
  push = (value: Any) => this._change((list) => [...listOf(list), cloneDeep(value)])
  swap = (a: number, b: number) => this._same((list) => swap(list, a, b))
  move = (from: number, to: number) => this._same((list) => move(list, from, to))
  insert = (index: number, value: Any) =>
    this._change(
      (list) => insert(list, index, value),
      (list) => insert(list, index, null),
    )
  replace = (index: number, value: Any) => this._change((list) => replace(list, index, value))
  unshift = (value: Any) => {
    let length = -1
    this._change(
      (list) => {
        const next = list ? [value].concat(list) : [value]
        length = next.length
        return next
      },
      (list) => [null, ...list],
    )
    return length
  }
  remove = (index: number) =>
    this._take((list, keep) => {
      const copy = listOf(list)
      keep(copy[index])
      copy.splice(index, 1)
      // Only empty places left: there is no list
      return copy.every((value) => value === undefined) ? [] : copy
    })
  pop = () => {
    let taken: Any
    let left = 0
    this._change(
      (list) => {
        const copy = list.slice()
        taken = copy.pop?.()
        left = copy.length
        return copy
      },
      // The others keep their errors, also when the list of them is shorter
      (list) => list.slice(0, left),
    )
    return taken
  }
  helpers = {
    push: this.push,
    pop: this.pop,
    swap: this.swap,
    move: this.move,
    insert: this.insert,
    replace: this.replace,
    unshift: this.unshift,
    remove: this.remove,
    handlePush: (value: Any) => () => this.push(value),
    handlePop: () => () => this.pop(),
    handleSwap: (a: number, b: number) => () => this.swap(a, b),
    handleMove: (from: number, to: number) => () => this.move(from, to),
    handleInsert: (index: number, value: Any) => () => this.insert(index, value),
    handleReplace: (index: number, value: Any) => () => this.replace(index, value),
    handleUnshift: (value: Any) => () => this.unshift(value),
    handleRemove: (index: number) => () => this.remove(index),
  }
  override componentDidUpdate(old: Any) {
    const { validateOnChange, formik, name } = this.props
    if (validateOnChange && formik.validateOnChange && !isEqual(getIn(old.formik.values, old.name), getIn(formik.values, name))) formik.validateForm(formik.values)
  }
  override render() {
    const { formik, name } = this.props
    return inner(this.props, { ...this.helpers, form: withoutRules(formik), name })
  }
}
/** The functions that change a list of the form. */
export const FieldArray: FC<FieldArrayConfig> & Statics<ComponentClass<FieldArrayConfig & { formik: FormikContextType<Any> }>> = /* @__PURE__ */ connect(FieldArrayInner as Any)

export interface ErrorMessageProps {
  id?: string
  name: string
  className?: string
  component?: string | ComponentType
  children?: (errorMessage: string) => ReactNode
  render?: (errorMessage: string) => ReactNode
}
const other = (one: Any, two: Any, keys: string[], name: string) => keys.some((key) => getIn(one.formik[key], name) !== getIn(two.formik[key], name)) || Object.keys(one).length !== Object.keys(two).length
class ErrorMessageImpl extends Component<Any> {
  override shouldComponentUpdate(props: Any) {
    return props.name !== this.props.name || other(this.props, props, ['errors', 'touched'], this.props.name)
  }
  override render() {
    const { component, formik, render, children, name, ...rest } = this.props
    const touched = getIn(formik.touched, name)
    const error = getIn(formik.errors, name)
    if (!touched || !error) return null
    const draw = render || children
    if (draw) return isFunction(draw) ? draw(error) : null
    return component ? h(component, rest, error) : error
  }
}
/** The message of a field, after it was visited. */
export const ErrorMessage: FC<ErrorMessageProps> & Statics<ComponentClass<ErrorMessageProps & { formik: FormikContextType<ErrorMessageProps & { formik: FormikContextType<Any> }> }>> = /* @__PURE__ */ connect(ErrorMessageImpl as Any)

class FastFieldInner extends Component<Any> {
  constructor(props: Any) {
    super(props)
    if (process.env.NODE_ENV === 'production') return
    if (props.render) say(`<FastField render> has been deprecated. Please use a child callback function instead: <FastField name={${props.name}}>{props => ...}</FastField> instead.`)
    if (props.component && props.render) say('You should not use <FastField component> and <FastField render> in the same <FastField> component; <FastField component> will be ignored')
    mixed('FastField', props)
  }
  override shouldComponentUpdate(props: Any) {
    const old = this.props
    if (old.shouldUpdate) return old.shouldUpdate(props, old)
    return props.name !== old.name || props.formik.isSubmitting !== old.formik.isSubmitting || other(old, props, ['values', 'errors', 'touched'], old.name)
  }
  override componentDidMount() {
    const { formik, name, validate } = this.props
    formik.registerField(name, { validate })
  }
  override componentDidUpdate(old: Any) {
    const { formik, name, validate } = this.props
    if (name !== old.name) formik.unregisterField(old.name)
    if (name !== old.name || validate !== old.validate) formik.registerField(name, { validate })
  }
  override componentWillUnmount() {
    this.props.formik.unregisterField(this.props.name)
  }
  override render() {
    const { validate: _validate, name, render, as, children, component, shouldUpdate: _shouldUpdate, formik, ...props } = this.props
    const meta = {
      value: getIn(formik.values, name),
      error: getIn(formik.errors, name),
      touched: Boolean(getIn(formik.touched, name)),
      initialValue: getIn(formik.initialValues, name),
      initialTouched: Boolean(getIn(formik.initialTouched, name)),
      initialError: getIn(formik.initialErrors, name),
    }
    return drawField({ as, component, render, children }, props, formik.getFieldProps({ name, ...props }), meta, withoutRules(formik), formik)
  }
}
/** A `<Field>` that draws again only when its own value, message or visit changes. */
export const FastField: FC<Any> & Statics<ComponentClass<Any>> = /* @__PURE__ */ connect(FastFieldInner as Any)
