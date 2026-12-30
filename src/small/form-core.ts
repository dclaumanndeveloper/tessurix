/** The form of TanStack Form: its values, what each field knows, its validators and how it is sent. */
import { formEventClient, throttleFormState } from './form-events.js'
import {
  bumpArrayVersion, defaultFieldMeta, defaultValidationLogic, deleteBy, determineFormLevelErrorSourceAndValue, evaluate, functionalUpdate, getAsyncValidatorArray, getBy, getSyncValidatorArray, isFieldInGroup,
  isGlobalFormValidationError, isNonEmptyArray, isStandardSchemaValidator, mergeOpts, metaInsert, metaMove, metaRemove, metaSwap, setBy, standardSchemaValidators, uuid,
} from './form-parts.js'
import { batch, createStore } from './tanstack-store.js'

// biome-ignore lint/suspicious/noExplicitAny: the types are the ones of form-types.ts
type Any = any
type Name = string

const keys: Record<string, string> = { submit: 'onSubmit', blur: 'onBlur', mount: 'onMount', server: 'onServer', dynamic: 'onDynamic' }
/** 'blur' -> 'onBlur': its place in an errorMap. */
export const keyOf = (cause: string) => keys[cause] ?? 'onChange'
export const noControllers = () => ({ onChange: undefined, onBlur: undefined, onSubmit: undefined, onMount: undefined, onServer: undefined, onDynamic: undefined })
export const noTimeouts = (): Any => ({ validations: {}, listeners: {}, formListeners: {} })
/** An empty object that is always the same one, so that nobody sees a change. */
const EMPTY = {}

/** One more error, and where it came from: 'form' or 'field'. */
export const withError = (key: string, value: unknown, source: unknown) => (prev: Any) => ({
  ...prev,
  errorMap: { ...prev?.errorMap, [key]: value },
  errorSourceMap: { ...prev?.errorSourceMap, [key]: source },
})
export const touch = (owner: Any) => {
  if (!owner.store.state.meta.isTouched) owner.setMeta((prev: Any) => ({ ...prev, isTouched: true }))
}
export function runValidator({ validate, value, type }: Any) {
  return isStandardSchemaValidator(validate) ? (standardSchemaValidators as Any)[type](value, validate) : validate(value)
}
/** Runs after some time, if nothing newer started. What it throws is its error. */
export async function runLater(controller: AbortController, ms: number, run: () => unknown, keep?: (id: unknown) => void) {
  try {
    return await new Promise((ok, no) => {
      const id = setTimeout(async () => {
        if (controller.signal.aborted) return ok(undefined)
        try {
          ok(await run())
        } catch (error) {
          no(error)
        }
      }, ms)
      keep?.(id)
    })
  } catch (error) {
    return error
  }
}
/** A new check of the same kind makes the one before give up. */
export function newController(controllers: Any, key: string) {
  // A state that was copied (mergeForm) has a controller that is only an object.
  controllers[key]?.lastAbortController.abort?.()
  const controller = new AbortController()
  controllers[key] = { lastAbortController: controller }
  return controller
}

function startState(given: Any) {
  return {
    values: given.values ?? {},
    errorMap: given.errorMap ?? {},
    fieldMetaBase: given.fieldMetaBase ?? {},
    formGroupStateBase: given.formGroupStateBase ?? {},
    isSubmitted: given.isSubmitted ?? false,
    isSubmitting: given.isSubmitting ?? false,
    isValidating: given.isValidating ?? false,
    submissionAttempts: given.submissionAttempts ?? 0,
    isSubmitSuccessful: given.isSubmitSuccessful ?? false,
    validationMetaMap: given.validationMetaMap ?? noControllers(),
  }
}
/** What a group knows about its last time it was sent. */
export const groupState = (given: Any = {}) => ({
  isSubmitted: given.isSubmitted ?? false,
  isSubmitting: given.isSubmitting ?? false,
  isValidating: given.isValidating ?? false,
  submissionAttempts: given.submissionAttempts ?? 0,
  isSubmitSuccessful: given.isSubmitSuccessful ?? false,
})
/** `{ form, fields }`: one error of the form, and one for each field. */
function split(raw: Any): { formError: unknown; fieldErrors?: Any } {
  if (!raw) return { formError: undefined }
  return isGlobalFormValidationError(raw) ? { formError: split((raw as Any).form).formError, fieldErrors: (raw as Any).fields } : { formError: raw }
}
/** What the fields say together. */
function together(metas: Any[]) {
  const all = { isFieldsValidating: false, isFieldsValid: true, isTouched: false, isBlurred: false, isDefaultValue: true, isDirty: false }
  let onMount = false
  for (const meta of metas) {
    if (!meta) continue
    if (meta.isValidating) all.isFieldsValidating = true
    if (!meta.isValid) all.isFieldsValid = false
    if (meta.isTouched) all.isTouched = true
    if (meta.isBlurred) all.isBlurred = true
    if (!meta.isDefaultValue) all.isDefaultValue = false
    if (meta.isDirty) all.isDirty = true
    if (meta.errorMap?.onMount) onMount = true
  }
  return { all, onMount }
}
const canSend = (state: Any, all: Any, onMount: boolean, isValidating: boolean, isValid: boolean, options: Any) =>
  (state.submissionAttempts === 0 && !all.isTouched && !onMount) || (!isValidating && !state.isSubmitting && isValid) || (options.canSubmitWhenInvalid ?? false)
/** The object of before, when nothing in it changed: who reads it does not run again. */
const sameParts = (before: Any, after: Any, but?: string) => Object.keys(after).every((key) => key === but || before[key] === after[key])

/** The fields, with what comes from the others: errors as a list, and whether the value is the first one. */
function fieldMetaOf(form: Any) {
  let base: Any
  /** The answers of isDefaultValue. The same objects give the same answer: a form with many fields compares only the one that changed. */
  const known: Any = {}
  return createStore((prev: Any) => {
    const before = base
    base = form.baseStore.get()
    const names = Object.keys(base.fieldMetaBase)
    const metas: Any = {}
    let kept = 0
    for (const name of names) {
      const meta = base.fieldMetaBase[name]
      const was = prev?.[name]
      const wasBase = before?.fieldMetaBase[name]
      const instance = form.getFieldInfo(name).instance
      let errors = was?.errors
      if (!errors || meta.errorMap !== wasBase?.errorMap) {
        errors = Object.values(meta.errorMap ?? {}).filter((error) => error !== undefined)
        if (!instance?.options.disableErrorFlat) errors = errors.flat(1)
      }
      const isValid = !isNonEmptyArray(errors)
      const { values } = base
      const { defaultValues } = form.options
      const own = instance?.options.defaultValue
      let last = known[name]
      if (!last || last.values !== values || last.defaultValues !== defaultValues || last.own !== own) {
        last = { values, defaultValues, own, is: evaluate(getBy(values, name), own ?? getBy(defaultValues, name)) }
        known[name] = last
      }
      const isDefaultValue = last.is
      if (was && meta === wasBase && was.isValid === isValid && was.isDefaultValue === isDefaultValue && was.errors === errors) {
        metas[name] = was
        kept++
      } else metas[name] = { ...meta, errors, isPristine: !meta.isDirty, isValid, isDefaultValue }
    }
    return prev && names.length && kept === names.length ? prev : metas
  })
}
function groupMetaOf(form: Any) {
  return createStore((prev: Any) => {
    const { formGroupStateBase } = form.baseStore.get()
    const metas = form.fieldMetaDerived.get()
    const groups: Any = {}
    for (const { name, options } of form.formGroupApis) {
      const state = formGroupStateBase[name] ?? groupState()
      const own = metas[name]
      const was = prev?.[name]
      const { all, onMount } = together(Object.keys(metas).map((field) => (field !== name && isFieldInGroup(name, field) ? metas[field] : undefined)))
      const errorMap = own?.errorMap ?? EMPTY
      const errors =
        was?.errorMap === errorMap
          ? was.errors
          : Object.values(errorMap as Any)
              .filter((error) => error !== undefined)
              .map((error: Any) => (isGlobalFormValidationError(error) ? (error as Any).group : error))
              .filter((error) => error !== undefined)
      const isValidating = all.isFieldsValidating || state.isValidating
      const isGroupValid = !errors.length
      const isValid = all.isFieldsValid && isGroupValid
      const meta = {
        ...state,
        ...all,
        errorMap,
        errorSourceMap: own?.errorSourceMap ?? EMPTY,
        _arrayVersion: own?._arrayVersion ?? 0,
        isPristine: !all.isDirty,
        isValid,
        errors,
        isValidating,
        isGroupValid,
        canSubmit: canSend(state, all, !!(errorMap as Any).onMount || onMount, isValidating, isValid, options),
      }
      groups[name] = was && sameParts(was, meta, '_arrayVersion') ? was : meta
    }
    return groups
  })
}
function stateOf(form: Any) {
  let base: Any
  return createStore((prev: Any) => {
    const now = form.baseStore.get()
    const fieldMeta = form.fieldMetaDerived.get()
    const { all, onMount } = together(Object.values(fieldMeta))
    const { errorMap } = now
    let errors = prev?.errors ?? []
    if (!base || errorMap !== base.errorMap)
      errors = Object.values(errorMap)
        .filter((error) => error !== undefined)
        .map((error: Any) => (isGlobalFormValidationError(error) ? (error as Any).form : error))
    const isFormValid = !errors.length
    const isValid = all.isFieldsValid && isFormValid
    const canSubmit = canSend(now, all, !!errorMap?.onMount || onMount, all.isFieldsValidating, isValid, form.options)
    // The error of the start goes away when someone uses the form.
    if (all.isTouched && errorMap?.onMount) {
      errors = errors.filter((error: unknown) => error !== errorMap.onMount)
      errorMap.onMount = undefined
    }
    const { isFieldsValidating, isFieldsValid, isTouched, isBlurred, isDefaultValue, isDirty } = all
    const parts = { errorMap, fieldMeta, errors, isFieldsValidating, isFieldsValid, isFormValid, isValid, canSubmit, isTouched, isBlurred, isPristine: !isDirty, isDefaultValue, isDirty }
    if (prev && base && sameParts(prev, parts) && evaluate(base, now)) return prev
    base = now
    return { ...now, ...parts }
  })
}

export class Form {
  options: Any = {}
  baseStore: Any
  fieldMetaDerived: Any
  formGroupMetaDerived: Any
  store: Any
  fieldInfo: Any = {}
  formGroupApis = new Set<Any>()
  timeoutIds = noTimeouts()
  _formId: string
  _devtoolsSubmissionOverride = false
  get state() {
    return this.store.state
  }
  get formId() {
    return this._formId
  }
  constructor(opts?: Any) {
    this._formId = opts?.formId ?? uuid()
    let state: Any = startState({ ...opts?.defaultState, values: opts?.defaultValues ?? opts?.defaultState?.values })
    if (opts?.transform) {
      state = opts.transform({ state }).state
      // The errors that the server gave to the fields.
      for (const [key, errors] of Object.entries<Any>(state.errorMap)) {
        if (!isGlobalFormValidationError(errors)) continue
        for (const [name, error] of Object.entries((errors as Any).fields)) {
          if (error === undefined) continue
          const meta = state.fieldMetaBase[name]
          state.fieldMetaBase[name] = {
            isTouched: false, isValidating: false, isBlurred: false, isDirty: false, _arrayVersion: 0, _pendingValidationsCount: 0, ...meta,
            errorSourceMap: { ...meta?.errorSourceMap, onChange: 'form' },
            errorMap: { ...meta?.errorMap, [key]: error },
          }
        }
      }
    }
    this.baseStore = createStore(state)
    this.fieldMetaDerived = fieldMetaOf(this)
    this.formGroupMetaDerived = groupMetaOf(this)
    this.store = stateOf(this)
    this.handleSubmit = this.handleSubmit.bind(this)
    this.update(opts || {})
  }
  runValidator(props: Any) {
    return runValidator(props)
  }
  /** Changes some parts of the state. */
  #patch(part: Any) {
    this.baseStore.setState((prev: Any) => ({ ...prev, ...part }))
  }
  #setError(key: string, error: unknown) {
    this.baseStore.setState((prev: Any) => ({ ...prev, errorMap: { ...prev.errorMap, [key]: error } }))
  }
  #tell() {
    formEventClient.emit('form-api', { id: this._formId, state: this.store.state, options: this.options })
  }

  mount = () => {
    const { unsubscribe } = this.store.subscribe(() => throttleFormState(this as Any))
    const on = (name: Any, run: () => void) => formEventClient.on(name, (event: Any) => event.payload.id === this._formId && run())
    const offs = [
      on('request-form-force-submit', () => {
        this._devtoolsSubmissionOverride = true
        this.handleSubmit()
        this._devtoolsSubmissionOverride = false
      }),
      on('request-form-reset', () => this.reset()),
      on('request-form-state', () => this.#tell()),
      unsubscribe,
    ]
    this.options.listeners?.onMount?.({ formApi: this })
    this.#tell()
    if (this.options.validators?.onMount) this.validateSync('mount')
    return () => {
      for (const off of offs) off()
      formEventClient.emit('form-unmounted', { id: this._formId })
    }
  }
  update = (options: Any) => {
    if (!options) return
    const before = this.options
    this.options = options
    const newValues = options.defaultValues && !evaluate(options.defaultValues, before.defaultValues) && !this.state.isTouched
    const newState = !evaluate(options.defaultState, before.defaultState) && !this.state.isTouched
    if (!newValues && !newState) return
    this.baseStore.setState(() => startState({ ...this.state, ...(newState && options.defaultState), ...(newValues && { values: options.defaultValues }) }))
    if (newValues) for (const field of Object.keys(this.fieldInfo)) if (Array.isArray(this.getFieldValue(field))) bumpArrayVersion(this, field)
    this.#tell()
  }
  reset = (values?: Any, opts?: Any) => {
    const fieldMetaBase = this.resetFieldMeta(this.state.fieldMeta)
    if (values && !opts?.keepDefaultValues) this.options = { ...this.options, defaultValues: values }
    this.baseStore.setState(() => {
      let next = values ?? this.options.defaultValues ?? this.options.defaultState?.values
      if (!values) for (const { instance } of Object.values<Any>(this.fieldInfo)) if (instance && instance.options.defaultValue !== undefined) next = setBy(next, instance.name, instance.options.defaultValue)
      return startState({ ...this.options.defaultState, values: next, fieldMetaBase })
    })
  }

  // Validation

  validateAllFields = async (cause: Any) => {
    const fields = Object.values<Any>(this.fieldInfo).flatMap(({ instance }) => instance ?? [])
    return checkFields(fields, cause)
  }
  validateArrayFieldsStartingFrom = async (field: Name, index: number, cause: Any) => {
    const value = this.getFieldValue(field)
    const items = [`${field}[${index}]`]
    for (let i = index + 1; i < (Array.isArray(value) ? value.length : 0); i++) items.push(`${field}[${i}]`)
    const fields = Object.keys(this.fieldInfo).filter((key) => items.some((item) => key.startsWith(item)))
    return (await Promise.all(fields.map((key) => Promise.resolve().then(() => this.validateField(key, cause))))).flat()
  }
  validateField = (field: Name, cause: Any): Any => {
    const instance = this.fieldInfo[field]?.instance
    if (instance) {
      touch(instance)
      return instance.validate(cause)
    }
    const errors = () => this.getFieldMeta(field)?.errors ?? []
    const { hasErrored } = this.validateSync(cause)
    return hasErrored && !this.options.asyncAlways ? errors() : this.validateAsync(cause).then(errors)
  }
  #validators(get: Any, cause: Any, opts: Any) {
    return get(cause, { ...this.options, form: this, group: opts?.group, validationLogic: this.options.validationLogic || defaultValidationLogic }).filter((one: Any) => one.validate)
  }
  /** What one validator of the form says about each field. */
  #spread(key: string, errors: Any, opts: Any, found?: Any) {
    for (const field of new Set([...Object.keys(this.state.fieldMeta), ...Object.keys(errors ?? {})])) {
      const mine = errors?.[field]
      if ((opts?.filterFieldNames && !opts.filterFieldNames(field)) || (this.baseStore.state.fieldMetaBase[field] === undefined && !mine)) continue
      const { errorMap, errorSourceMap } = this.getFieldMeta(field) ?? defaultFieldMeta
      const { newErrorValue, newSource } = determineFormLevelErrorSourceAndValue({ newFormValidatorError: mine, isPreviousErrorFromFormValidator: errorSourceMap?.[key] === 'form', previousErrorValue: errorMap?.[key] })
      if (found && newSource === 'form') found[field] = { ...found[field], [key]: mine }
      if (errorMap?.[key] !== newErrorValue) this.setFieldMeta(field, (prev: Any = defaultFieldMeta) => withError(key, newErrorValue, newSource)(prev))
    }
  }
  validateSync = (cause: Any, opts?: Any) => {
    const fieldsErrorMap: Any = {}
    let hasErrored = false
    const validators = this.#validators(getSyncValidatorArray, cause, opts)
    batch(() => {
      for (const one of validators) {
        const { formError, fieldErrors } = split(this.runValidator({ validate: one.validate, value: { value: this.state.values, formApi: this, validationSource: 'form' }, type: 'validate' }))
        const key = keyOf(one.cause)
        this.#spread(key, fieldErrors, opts, fieldsErrorMap)
        if (!opts?.dontUpdateFormErrorMap && this.state.errorMap?.[key] !== formError) this.#setError(key, formError)
        if (formError || fieldErrors) hasErrored = true
      }
      if (opts?.dontUpdateFormErrorMap) return
      // What the last try to send said does not hold for the new values.
      for (const old of ['submit', 'server']) if (this.state.errorMap?.[keyOf(old)] && cause !== old && !hasErrored) this.#setError(keyOf(old), undefined)
    })
    return { hasErrored, fieldsErrorMap }
  }
  validateAsync = async (cause: Any, opts?: Any) => {
    const validators = this.#validators(getAsyncValidatorArray, cause, opts)
    if (!this.state.isFormValidating) this.#patch({ isFormValidating: true })
    let all: Any
    const results = validators.map(async (one: Any) => {
      const key = keyOf(one.cause)
      const controller = newController(this.state.validationMetaMap, key)
      const raw = await runLater(controller, one.debounceMs, () =>
        this.runValidator({ validate: one.validate, value: { value: this.state.values, formApi: this, validationSource: 'form', signal: controller.signal }, type: 'validateAsync' }),
      )
      const { formError, fieldErrors } = split(raw)
      if (fieldErrors) all = { ...all, ...fieldErrors }
      this.#spread(key, all, opts)
      if (!opts?.dontUpdateFormErrorMap) this.#setError(key, formError)
      return { key, errors: all }
    })
    const fieldsErrorMap: Any = {}
    if (results.length) for (const { key, errors } of await Promise.all<Any>(results)) for (const field of Object.keys(errors ?? {})) fieldsErrorMap[field] = { ...fieldsErrorMap[field], [key]: errors[field] }
    this.#patch({ isFormValidating: false })
    return fieldsErrorMap
  }
  validate = (cause: Any, opts?: Any) => {
    const { hasErrored, fieldsErrorMap } = this.validateSync(cause, opts)
    return hasErrored && !this.options.asyncAlways ? fieldsErrorMap : this.validateAsync(cause, opts)
  }

  // Sending

  handleSubmit(submitMeta?: Any) {
    return this._handleSubmit(submitMeta)
  }
  _handleSubmit = async (submitMeta?: Any) => {
    const fields = () => Object.values<Any>(this.fieldInfo).flatMap(({ instance }) => instance ?? [])
    this.baseStore.setState((prev: Any) => ({ ...prev, isSubmitted: false, submissionAttempts: prev.submissionAttempts + 1, isSubmitSuccessful: false }))
    batch(() => fields().forEach(touch))
    const meta = submitMeta ?? this.options.onSubmitMeta
    const given = () => ({ value: this.state.values, formApi: this, meta })
    const tell = (rest: Any) => formEventClient.emit('form-submission', { id: this._formId, submissionAttempt: this.state.submissionAttempts, ...rest })
    if (!this.state.canSubmit && !this._devtoolsSubmissionOverride && this.baseStore.state.submissionAttempts <= 1) {
      this.options.onSubmitInvalid?.(given())
      return
    }
    this.#patch({ isSubmitting: true })
    const done = () => this.#patch({ isSubmitting: false })
    const refuse = (stage: string, errors: Any) => {
      done()
      this.options.onSubmitInvalid?.(given())
      tell({ successful: false, stage, errors })
    }
    await this.validateAllFields('submit')
    if (!this.state.isFieldsValid) {
      const errors = Object.values<Any>(this.state.fieldMeta).flatMap((one) => one.errors)
      return refuse('validateAllFields', errors)
    }
    await this.validate('submit')
    if (!this.state.isValid) return refuse('validate', this.state.errors)
    batch(() => {
      for (const field of fields()) field.triggerOnSubmitListener()
    })
    this.options.listeners?.onSubmit?.({ formApi: this, meta })
    try {
      await this.options.onSubmit?.(given())
      batch(() => {
        this.#patch({ isSubmitted: true, isSubmitSuccessful: true })
        tell({ successful: true })
        done()
      })
    } catch (error) {
      this.#patch({ isSubmitSuccessful: false })
      tell({ successful: false, stage: 'inflight', onError: error })
      done()
      throw error
    }
  }

  // Fields

  getFieldValue = (field: Name): Any => getBy(this.state.values, field)
  getFieldMeta = (field: Name): Any => this.state.fieldMeta[field]
  getFormGroupMeta = (name: Name): Any => this.formGroupMetaDerived.state[name]
  getFieldInfo = (field: Name): Any => {
    this.fieldInfo[field] ||= { instance: null, validationMetaMap: noControllers() }
    return this.fieldInfo[field]
  }
  setFieldMeta = (field: Name, updater: Any) => {
    this.baseStore.setState((prev: Any) => ({ ...prev, fieldMetaBase: { ...prev.fieldMetaBase, [field]: functionalUpdate(updater, prev.fieldMetaBase[field]) } }))
  }
  resetFieldMeta = (fieldMeta: Any) => Object.fromEntries(Object.keys(fieldMeta).map((name) => [name, defaultFieldMeta]))
  setFieldValue = (field: Name, updater: Any, opts?: Any) => {
    batch(() => {
      if (!opts?.dontUpdateMeta) this.setFieldMeta(field, (prev: Any) => ({ ...prev, isTouched: true, isDirty: true, errorMap: { ...prev?.errorMap, onMount: undefined } }))
      this.baseStore.setState((prev: Any) => ({ ...prev, values: setBy(prev.values, field, updater) }))
    })
    if (!opts?.dontRunListeners) this.getFieldInfo(field).instance?.triggerOnChangeListener()
    if (!opts?.dontValidate) this.validateField(field, 'change')
  }
  deleteField = (field: Name) => {
    const fields = [...Object.keys(this.fieldInfo).filter((name) => name !== field && isFieldInGroup(field, name)), field]
    this.baseStore.setState((prev: Any) => {
      const next = { ...prev }
      for (const name of fields) {
        next.values = deleteBy(next.values, name)
        delete this.fieldInfo[name]
        delete next.fieldMetaBase[name]
      }
      return next
    })
  }
  resetField = (field: Name) => {
    this.baseStore.setState((prev: Any) => {
      const value = this.getFieldInfo(field).instance?.options.defaultValue ?? getBy(this.options.defaultValues, field)
      return { ...prev, fieldMetaBase: { ...prev.fieldMetaBase, [field]: defaultFieldMeta }, values: value !== undefined ? setBy(prev.values, field, value) : prev.values }
    })
  }

  // Fields that are arrays: the state of each item goes along with its value

  #change(field: Name, updater: Any, options: Any) {
    this.setFieldValue(field, updater, mergeOpts(options, { dontValidate: true }))
  }
  async #checkFrom(field: Name, index: number) {
    await this.validateField(field, 'change')
    await this.validateArrayFieldsStartingFrom(field, index, 'change')
  }
  #checkItems(field: Name, items: number[], options: Any) {
    if (options?.dontValidate) return
    this.validateField(field, 'change')
    for (const index of items) this.validateField(`${field}[${index}]`, 'change')
  }
  pushFieldValue = (field: Name, value: Any, options?: Any) => {
    this.setFieldValue(field, (prev: Any) => [...(Array.isArray(prev) ? prev : []), value], options)
    bumpArrayVersion(this, field)
  }
  insertFieldValue = async (field: Name, index: number, value: Any, options?: Any) => {
    this.#change(field, (prev: Any) => [...prev.slice(0, index), value, ...prev.slice(index)], options)
    if (!options?.dontValidate) await this.validateField(field, 'change')
    metaInsert(this, field, index)
    if (!options?.dontValidate) await this.validateArrayFieldsStartingFrom(field, index, 'change')
  }
  replaceFieldValue = async (field: Name, index: number, value: Any, options?: Any) => {
    this.#change(field, (prev: Any) => prev.map((item: Any, i: number) => (i === index ? value : item)), options)
    bumpArrayVersion(this, field)
    if (!options?.dontValidate) await this.#checkFrom(field, index)
  }
  removeFieldValue = async (field: Name, index: number, options?: Any) => {
    const value = this.getFieldValue(field)
    this.#change(field, (prev: Any) => prev.filter((_: Any, i: number) => i !== index), options)
    metaRemove(this, field, index)
    if (Array.isArray(value)) this.deleteField(`${field}[${Math.max(value.length - 1, 0)}]`)
    if (!options?.dontValidate) await this.#checkFrom(field, index)
  }
  swapFieldValues = (field: Name, first: number, second: number, options?: Any) => {
    this.#change(field, (prev: Any) => {
      const moved = prev[first]
      return setBy(setBy(prev, `${first}`, prev[second]), `${second}`, moved)
    }, options)
    metaSwap(this, field, first, second)
    this.#checkItems(field, [first, second], options)
  }
  moveFieldValues = (field: Name, from: number, to: number, options?: Any) => {
    this.#change(
      field,
      (prev: Any) => {
        const next = [...prev]
        next.splice(to, 0, next.splice(from, 1)[0])
        return next
      },
      options,
    )
    metaMove(this, field, from, to)
    this.#checkItems(field, [from, to], options)
  }
  clearFieldValues = (field: Name, options?: Any) => {
    const value = this.getFieldValue(field)
    this.#change(field, [], options)
    bumpArrayVersion(this, field)
    if (Array.isArray(value)) for (let i = 0; i < Math.max(value.length, 1); i++) this.deleteField(`${field}[${i}]`)
    this.#checkItems(field, [], options)
  }

  // Errors

  setErrorMap = (errorMap: Any) => {
    batch(() => {
      for (const [key, value] of Object.entries(errorMap)) {
        if (!isGlobalFormValidationError(value)) {
          this.#setError(key, value)
          continue
        }
        const { formError, fieldErrors } = split(value)
        for (const name of Object.keys(this.fieldInfo)) if (this.getFieldMeta(name)) this.setFieldMeta(name, withError(key, fieldErrors?.[name], 'form'))
        this.#setError(key, formError)
      }
    })
  }
  getAllErrors = () => ({
    form: { errors: this.state.errors, errorMap: this.state.errorMap },
    fields: Object.fromEntries(Object.entries<Any>(this.state.fieldMeta).flatMap(([name, { errors, errorMap }]) => (errors.length ? [[name, { errors, errorMap }]] : []))),
  })
  parseValuesWithSchema = (schema: Any) => standardSchemaValidators.validate({ value: this.state.values, validationSource: 'form' }, schema)
  parseValuesWithSchemaAsync = (schema: Any) => standardSchemaValidators.validateAsync({ value: this.state.values, validationSource: 'form' }, schema)
}

/** Only the fields: the form and the groups check on their own. */
export async function checkFields(fields: Any[], cause: Any) {
  const checks: Promise<Any>[] = []
  batch(() => {
    for (const field of fields) {
      checks.push(Promise.resolve().then(() => field.validate(cause, { skipFormValidation: true, skipGroupValidation: true })))
      touch(field)
    }
  })
  return (await Promise.all(checks)).flat()
}
