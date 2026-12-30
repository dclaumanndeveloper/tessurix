/** A field of TanStack Form, a group of fields that is sent on its own (a step of a form), and a part of a form that a component uses by itself. */
import { checkFields, groupState, keyOf, newController, noControllers, noTimeouts, runLater, runValidator, touch, withError } from './form-core.js'
import {
  concatenatePaths, defaultFieldMeta, defaultValidationLogic, determineFieldLevelErrorSourceAndValue, determineFormLevelErrorSourceAndValue, evaluate, getAsyncValidatorArray, getBy, getSyncValidatorArray,
  isFieldInGroup, isGlobalFormValidationError, isObject, makePathArray, mergeOpts, standardSchemaValidators,
} from './form-parts.js'
import { batch, createStore } from './tanstack-store.js'

// biome-ignore lint/suspicious/noExplicitAny: the types are the ones of form-types.ts
type Any = any
type Name = string
/** What a schema, or a validator with `fields`, says of a group: its own error, and the ones of its fields. */
const splitGroup = (raw: Any) => (isGlobalFormValidationError(raw) ? { own: (raw as Any).group || undefined, fields: (raw as Any).fields } : { own: raw || undefined, fields: undefined })
const ofGroup = (result: Any) => {
  if (!isObject(result) || !('form' in result || 'fields' in result)) return result
  const { form, fields, ...rest } = result
  return { ...rest, group: form, fields }
}
/** Now, or when nothing happens for some time. */
function debounced(ids: Any, name: string, ms: number | undefined, run: () => void) {
  if (!ms || ms <= 0) return run()
  clearTimeout(ids[name])
  ids[name] = setTimeout(run, ms)
}

/** What a field and a group have in common. */
abstract class Owner {
  form: Any
  name: Name
  options: Any
  store: Any
  timeoutIds = noTimeouts()
  abstract get isGroup(): boolean
  /** The fields that are checked along with this one. */
  abstract mates(cause: Any, opts: Any): Any[]
  abstract getInfo: () => Any
  abstract triggerOnChangeListener: () => void
  abstract validate: (cause: Any, opts?: Any) => Any
  get state() {
    return this.store.state
  }
  constructor(opts: Any, metaOf: () => Any) {
    this.form = opts.form
    this.name = opts.name
    this.options = opts
    this.store = createStore((prev: Any) => {
      const meta = metaOf()
      let value = this.form.getFieldValue(this.name)
      if (!meta.isTouched && value === undefined && this.options.defaultValue !== undefined) value = this.options.defaultValue
      return prev && prev.value === value && prev.meta === meta ? prev : { value, meta }
    })
  }
  runValidator(props: Any) {
    return runValidator(props)
  }
  update = (opts: Any) => {
    this.options = opts
    this.name = opts.name
    if (!this.state.meta.isTouched && opts.defaultValue !== undefined && !evaluate(this.form.getFieldValue(this.name), opts.defaultValue))
      this.form.setFieldValue(this.name, opts.defaultValue, { dontUpdateMeta: true, dontValidate: true, dontRunListeners: true })
    if (!this.form.getFieldMeta(this.name)) this.form.setFieldMeta(this.name, this.isGroup ? { ...defaultFieldMeta, ...opts.defaultMeta } : this.state.meta)
  }
  setValue = (updater: Any, options?: Any) => {
    this.form.setFieldValue(this.name, updater, mergeOpts(options, { dontRunListeners: true, dontValidate: true }))
    if (!options?.dontRunListeners) this.triggerOnChangeListener()
    if (!options?.dontValidate) this.validate('change')
  }
  getMeta = () => this.store.state.meta
  setMeta = (updater: Any) => this.form.setFieldMeta(this.name, updater)
  /** What a listener and a validator receive. */
  given(rest?: Any) {
    return { value: this.state.value, [this.isGroup ? 'groupApi' : 'fieldApi']: this, ...rest }
  }
  source() {
    return { validationSource: this.isGroup ? 'form' : 'field' }
  }
  /** Nothing that was waiting runs. true: this is still the one that is on the screen. */
  leave(info: Any) {
    for (const ids of Object.values<Any>(this.timeoutIds))
      for (const key of Object.keys(ids)) {
        if (ids[key]) clearTimeout(ids[key])
        ids[key] = null
      }
    if (info?.instance !== this) return false
    for (const [key, one] of Object.entries<Any>(info.validationMetaMap)) {
      one?.lastAbortController.abort?.()
      info.validationMetaMap[key] = undefined
    }
    return true
  }
  stop(cause: Any) {
    this.getInfo().validationMetaMap[keyOf(cause)]?.lastAbortController.abort?.()
  }
  logic() {
    return this.form.options.validationLogic || defaultValidationLogic
  }
  /** The validators of an event, with the ones of the fields that go along. Each one knows its field. */
  #validators(get: Any, cause: Any, fields: Any[]) {
    const named = !this.isGroup
    const of = (one: Any) =>
      get(cause, { ...one.options, form: one.form, ...(one.isGroup ? { group: one } : named && { fieldName: one.name }), validationLogic: one.logic() }).map((validator: Any) => ({ ...validator, field: one }))
    return [of(this), fields.flatMap(of).filter((one: Any) => one.validate)]
  }
  validateSync = (cause: Any, errorFromForm: Any, opts: Any = {}) => {
    const [mine, others] = this.#validators(getSyncValidatorArray, cause, this.mates(cause, opts))
    let hasErrored = false
    batch(() => {
      for (const { field, validate, cause: of } of [...mine, ...others]) {
        const key = keyOf(of)
        const raw = validate ? field.runValidator({ validate, value: field.given(field.source()), type: 'validate' }) : undefined
        const { own, fields } = field.isGroup ? splitGroup(raw) : { own: raw || undefined, fields: undefined }
        const { newErrorValue, newSource } = determineFieldLevelErrorSourceAndValue({ formLevelError: errorFromForm[key], fieldLevelError: own })
        if (field.state.meta.errorMap?.[key] !== newErrorValue) field.setMeta(withError(key, newErrorValue, newSource))
        if (newErrorValue) hasErrored = true
        if (field.isGroup && field.distributeFieldErrors(key, fields)) hasErrored = true
      }
    })
    // What the last try to send said does not hold for the new value.
    if (this.state.meta.errorMap?.onSubmit && cause !== 'submit' && !hasErrored) this.setMeta(withError('onSubmit', undefined, undefined))
    return { hasErrored }
  }
  abstract startAsync(fields: Any[], withValidators: Any[], any: boolean): void
  abstract endAsync(fields: Any[], withValidators: Any[], any: boolean): void
  validateAsync = async (cause: Any, formResults: Any, opts: Any = {}) => {
    const ownFirst = this.#validators(getAsyncValidatorArray, cause, [])[0]
    const fromForm = await formResults
    const fields = this.mates(cause, opts)
    const others = this.#validators(getAsyncValidatorArray, cause, fields)[1]
    const mine = ownFirst.filter((one: Any) => one.validate)
    const waiting = [...new Set(others.map((one: Any) => one.field))]
    this.startAsync(fields, waiting, mine.length > 0)
    const run = async ({ field, validate, cause: of, debounceMs }: Any) => {
      const key = keyOf(of)
      const controller = newController(field.getInfo().validationMetaMap, key)
      const ids = field.timeoutIds.validations
      if (ids[of]) {
        clearTimeout(ids[of])
        // The one that was waiting never ends, so its count ends here.
        if (!this.isGroup) field.endValidation()
      }
      const raw = await runLater(
        controller,
        debounceMs,
        () => this.runValidator({ validate, value: field.given({ signal: controller.signal, ...field.source() }), type: 'validateAsync' }),
        (id) => {
          ids[of] = id
        },
      )
      if (controller.signal.aborted) return
      const { own, fields: errors } = field.isGroup ? splitGroup(raw) : { own: raw || undefined, fields: undefined }
      const { newErrorValue, newSource } = determineFieldLevelErrorSourceAndValue({ formLevelError: fromForm[field.name]?.[key], fieldLevelError: own })
      if (field.getInfo().instance !== field) return
      field.setMeta(withError(key, newErrorValue, newSource))
      if (field.isGroup) field.distributeFieldErrors(key, errors)
      return newErrorValue
    }
    const running = mine.map(run)
    const along = others.map(run)
    let results: Any[] = []
    if (running.length || along.length) {
      results = await Promise.all(running)
      await Promise.all(along)
    }
    this.endAsync(fields, waiting, mine.length > 0)
    return results.filter(Boolean)
  }
  triggerOnSubmitListener = () => {
    this.options.listeners?.onSubmit?.(this.given())
  }
}

const counted = (by: 1 | -1) => (prev: Any) => {
  const count = Math.max(0, prev._pendingValidationsCount + by)
  return { ...prev, _pendingValidationsCount: count, isValidating: by > 0 ? count > 0 || prev.isValidating : count > 0 && prev.isValidating }
}
/** The methods for arrays: the name here, the one of the form, and how many values come before the options. */
const lists = [
  ['pushValue', 'pushFieldValue', 1],
  ['insertValue', 'insertFieldValue', 2],
  ['replaceValue', 'replaceFieldValue', 2],
  ['removeValue', 'removeFieldValue', 1],
  ['swapValues', 'swapFieldValues', 2],
  ['moveValue', 'moveFieldValues', 2],
  ['clearValues', 'clearFieldValues', 0],
] as const

export class Field extends Owner {
  get isGroup() {
    return false
  }
  constructor(opts: Any) {
    super(opts, () => {
      this.form.store.get()
      return this.form.getFieldMeta(this.name) ?? { ...defaultFieldMeta, ...opts.defaultMeta }
    })
    for (const [name, method, count] of lists)
      (this as Any)[name] = (...args: Any[]) => {
        const options = args[count]
        this.form[method](this.name, ...args.slice(0, count), mergeOpts(options, { dontRunListeners: true }))
        if (!options?.dontRunListeners) this.triggerOnChangeListener()
      }
  }
  mount = () => {
    const { form } = this
    if (this.options.defaultValue !== undefined && !this.getMeta().isTouched) form.setFieldValue(this.name, this.options.defaultValue, { dontUpdateMeta: true })
    this.getInfo().instance = this
    this.update(this.options)
    const onMount = this.options.validators?.onMount
    if (onMount) {
      const error = this.runValidator({ validate: onMount, value: this.given(this.source()), type: 'validate' })
      if (error) this.setMeta(withError('onMount', error, 'field'))
    }
    this.options.listeners?.onMount?.(this.given())
    return () => {
      const info = form.fieldInfo[this.name]
      if (!this.leave(info)) return
      form.setFieldMeta(this.name, (prev: Any) => ({ ...defaultFieldMeta, isTouched: prev?.isTouched ?? false, isBlurred: prev?.isBlurred ?? false, isDirty: prev?.isDirty ?? false }))
      info.instance = null
      this.options.listeners?.onUnmount?.(this.given())
      form.options.listeners?.onFieldUnmount?.({ formApi: form, fieldApi: this })
    }
  }
  getValue = () => this.form.getFieldValue(this.name)
  getInfo = () => this.form.getFieldInfo(this.name)
  getLinkedFields = (cause: Any) =>
    Object.values<Any>(this.form.fieldInfo).flatMap(({ instance }) => {
      const names = cause === 'change' ? instance?.options.validators?.onChangeListenTo : cause === 'blur' ? instance?.options.validators?.onBlurListenTo : undefined
      return names?.includes(this.name) ? [instance] : []
    })
  mates(cause: Any) {
    return this.getLinkedFields(cause)
  }
  startValidation() {
    this.setMeta(counted(1))
  }
  endValidation() {
    this.setMeta(counted(-1))
  }
  startAsync(_: Any[], waiting: Any[], any: boolean) {
    batch(() => {
      if (any) this.startValidation()
      for (const field of waiting) field.startValidation()
    })
  }
  endAsync(_: Any[], waiting: Any[], any: boolean) {
    batch(() => {
      if (any) this.endValidation()
      for (const field of waiting) field.endValidation()
    })
  }
  validate = (cause: Any, opts?: Any): Any => {
    if (!this.state.meta.isTouched) return []
    const { form, name } = this
    const alone = opts?.skipFormValidation
    const groups: Any[] = opts?.skipGroupValidation ? [] : [...form.formGroupApis].filter((group) => name.startsWith(group.name))
    let errors = alone ? {} : (form.validateSync(cause).fieldsErrorMap[name] ?? {})
    if (!alone)
      for (const group of groups) {
        if (group.state.meta.submissionAttempts === 0) continue
        const { fieldsErrorMap } = form.validateSync(cause, { group, ...inGroup(group) })
        errors = { ...errors, ...fieldsErrorMap[name] }
      }
    const { hasErrored } = this.validateSync(cause, errors)
    const failed = new Set(groups.filter((group) => group.validateSync(cause, {}, { skipRelatedFieldValidation: true }).hasErrored))
    if (hasErrored && !this.options.asyncAlways) {
      this.stop(cause)
      for (const group of groups) group.stop(cause)
      return [...this.state.meta.errors, ...groups.flatMap((group) => group.state.meta.errors)]
    }
    const fromForm = alone ? Promise.resolve({}) : form.validateAsync(cause)
    const mine = this.validateAsync(cause, fromForm)
    const others = groups.filter((group) => !failed.has(group) || group.options.asyncAlways).map((group) => group.validateAsync(cause, fromForm, { skipRelatedFieldValidation: true }))
    return others.length ? Promise.all([mine, ...others]).then((results) => results.flat()) : mine
  }
  handleChange = (updater: Any) => {
    this.setValue(updater)
  }
  handleBlur = () => {
    touch(this)
    if (!this.state.meta.isBlurred) this.setMeta((prev: Any) => ({ ...prev, isBlurred: true }))
    this.validate('blur')
    this.triggerOnBlurListener()
  }
  setErrorMap = (errorMap: Any) => {
    this.setMeta((prev: Any) => ({ ...prev, errorMap: { ...prev.errorMap, ...errorMap } }))
  }
  parseValueWithSchema = (schema: Any) => standardSchemaValidators.validate({ value: this.state.value, validationSource: 'field' }, schema)
  parseValueWithSchemaAsync = (schema: Any) => standardSchemaValidators.validateAsync({ value: this.state.value, validationSource: 'field' }, schema)
  #listeners(kind: 'blur' | 'change') {
    const { form, timeoutIds } = this
    const key = keyOf(kind)
    debounced(timeoutIds.formListeners, kind, form.options.listeners?.[`${key}DebounceMs`], () => form.options.listeners?.[key]?.({ formApi: form, fieldApi: this }))
    debounced(timeoutIds.listeners, kind, this.options.listeners?.[`${key}DebounceMs`], () => this.options.listeners?.[key]?.(this.given()))
  }
  triggerOnBlurListener = () => this.#listeners('blur')
  triggerOnChangeListener = () => {
    this.#listeners('change')
    for (const group of this.form.formGroupApis) if (isFieldInGroup(group.name, this.name)) group.triggerOnChangeListener()
  }
}

/** The validators of the form run for a group: only its fields receive the errors. */
const inGroup = (group: Any) => ({ dontUpdateFormErrorMap: true, filterFieldNames: (field: Name) => isFieldInGroup(group.name, field) })

export const getDefaultFormGroupMeta = (defaultMeta?: Any): Any => ({
  ...defaultFieldMeta,
  ...defaultMeta,
  errors: [],
  isPristine: true,
  isValid: true,
  isDefaultValue: true,
  isFieldsValidating: false,
  isFieldsValid: true,
  isGroupValid: true,
  canSubmit: true,
  ...groupState(),
})

/** The methods of the form that a group and a part of the form also have. */
const passed = [
  'validateArrayFieldsStartingFrom', 'validateField', 'getFieldValue', 'getFieldMeta', 'setFieldMeta', 'setFieldValue', 'deleteField', 'pushFieldValue', 'insertFieldValue', 'replaceFieldValue', 'removeFieldValue',
  'swapFieldValues', 'moveFieldValues', 'clearFieldValues', 'resetField',
]
const passOn = (to: Any, nameOf: (field: Name) => Name) => {
  for (const method of passed) to[method] = (field: Name, ...args: Any[]) => to.form[method](nameOf(field), ...args)
}

export class FormGroup extends Owner {
  get isGroup() {
    return true
  }
  _lastDistributedFieldNames: Any = {}
  fieldInfo: Any = { instance: null, validationMetaMap: noControllers() }
  constructor(opts: Any) {
    super(opts, () => {
      this.form.formGroupMetaDerived.get()
      this.form.baseStore.get()
      return this.form.getFormGroupMeta(this.name) ?? getDefaultFormGroupMeta(opts.defaultMeta)
    })
    this.handleSubmit = this.handleSubmit.bind(this)
    passOn(this, (field) => field)
  }
  setFormGroupState = (updater: Any) => {
    this.form.baseStore.setState((prev: Any) => ({ ...prev, formGroupStateBase: { ...prev.formGroupStateBase, [this.name]: updater(prev.formGroupStateBase[this.name] ?? groupState()) } }))
  }
  #patch(part: Any) {
    this.setFormGroupState((prev: Any) => ({ ...prev, ...part }))
  }
  override runValidator(props: Any) {
    const result = runValidator(props)
    if (!isObject(props.validate) && !(typeof props.validate === 'function' && '~standard' in props.validate)) return result
    return props.type === 'validate' ? ofGroup(result) : (result as Any).then(ofGroup)
  }
  override logic() {
    return this.options.validationLogic || super.logic()
  }
  mount = () => {
    const { form } = this
    this.update(this.options)
    form.formGroupApis.add(this)
    this.fieldInfo.instance = this
    form.baseStore.setState((prev: Any) => ({ ...prev, formGroupStateBase: { ...prev.formGroupStateBase, [this.name]: prev.formGroupStateBase[this.name] ?? groupState(this.options.defaultState) } }))
    const onMount = this.options.validators?.onMount
    if (onMount) {
      const { own, fields } = splitGroup(this.runValidator({ validate: onMount, value: this.given(this.source()), type: 'validate' }))
      if (own) this.setMeta(withError('onMount', own, 'field'))
      this.distributeFieldErrors('onMount', fields)
    }
    this.options.listeners?.onMount?.(this.given())
    return () => {
      if (!this.leave(this.fieldInfo)) return
      form.formGroupApis.delete(this)
      this.setFormGroupState(() => groupState())
      this.fieldInfo.instance = null
      this.options.listeners?.onUnmount?.(this.given())
    }
  }
  getInfo = () => this.fieldInfo
  getRelatedFields = () => Object.values<Any>(this.form.fieldInfo).flatMap(({ instance }) => (instance?.name.startsWith(this.name) ? [instance] : []))
  getRelatedFieldMetasDerived = () =>
    Object.entries<Any>(this.form.fieldMetaDerived.state).flatMap(([name, meta]) => (name !== this.name && isFieldInGroup(this.name, name) ? [{ ...meta, name }] : []))
  mates(_: Any, opts: Any) {
    return opts.skipRelatedFieldValidation ? [] : this.getRelatedFields()
  }
  startAsync(fields: Any[], waiting: Any[], any: boolean) {
    if (!any && !waiting.length) return
    for (const one of this.state.meta.isValidating ? fields : [this, ...fields]) one.setMeta((prev: Any) => ({ ...prev, isValidating: true }))
  }
  endAsync(fields: Any[], waiting: Any[], any: boolean) {
    if (any || waiting.length) for (const one of [this, ...fields]) one.setMeta((prev: Any) => ({ ...prev, isValidating: false }))
  }
  buildChildFieldName = (name: Name) => (name === '' ? this.name : name.startsWith('[') ? this.name + name : `${this.name}.${name}`)
  /** The errors that a validator of the group gave to its fields. The ones of the time before go away. */
  distributeFieldErrors = (key: string, errors: Any) => {
    const { form, name } = this
    const current = new Set(Object.keys(errors ?? {}).flatMap((field) => (errors[field] === undefined || errors[field] === null || errors[field] === false ? [] : [this.buildChildFieldName(field)])))
    let hasErrored = false
    for (const full of new Set<Name>([...(this._lastDistributedFieldNames[key] ?? []), ...current])) {
      const mine = errors?.[full.slice(name.length + (full.startsWith(`${name}[`) ? 0 : 1))]
      const meta = form.getFieldMeta(full)
      if (!meta && !mine) continue
      const before = meta?.errorMap[key]
      const source = meta?.errorSourceMap[key]
      const { newErrorValue, newSource } = determineFormLevelErrorSourceAndValue({ newFormValidatorError: mine, isPreviousErrorFromFormValidator: source === 'form', previousErrorValue: before })
      if (newErrorValue) hasErrored = true
      if (before !== newErrorValue || source !== newSource) form.setFieldMeta(full, (prev: Any = defaultFieldMeta) => withError(key, newErrorValue, newSource)(prev))
    }
    this._lastDistributedFieldNames[key] = current
    return hasErrored
  }
  validateAllFields = async (cause: Any) => checkFields(this.getRelatedFields(), cause)
  areRelatedFieldsValid = () => this.getRelatedFields().every((field) => field.state.meta.isValid)
  validate = (cause: Any, opts?: Any): Any => {
    const alone = opts?.skipFormValidation
    const { fieldsErrorMap } = alone ? { fieldsErrorMap: {} as Any } : this.form.validateSync(cause, inGroup(this))
    const mates = { skipRelatedFieldValidation: opts?.skipRelatedFieldValidation }
    if (this.validateSync(cause, fieldsErrorMap[this.name] ?? {}, mates).hasErrored && !this.options.asyncAlways) {
      this.stop(cause)
      return this.state.meta.errors
    }
    return this.validateAsync(cause, alone ? Promise.resolve({}) : this.form.validateAsync(cause, inGroup(this)), mates)
  }
  triggerOnChangeListener = () => {
    const { form, timeoutIds } = this
    debounced(timeoutIds.formListeners, 'change', form.options.listeners?.onChangeGroupDebounceMs, () => form.options.listeners?.onChangeGroup?.({ formApi: form, groupApi: this }))
    debounced(timeoutIds.listeners, 'change', this.options.listeners?.onChangeDebounceMs, () => this.options.listeners?.onChange?.(this.given()))
  }
  handleSubmit(submitMeta?: Any) {
    return this._handleSubmit(submitMeta)
  }
  _handleSubmit = async (submitMeta?: Any) => {
    this.setFormGroupState((prev: Any) => ({ ...prev, isSubmitted: false, submissionAttempts: prev.submissionAttempts + 1, isSubmitSuccessful: false }))
    batch(() => this.getRelatedFields().forEach(touch))
    const meta = submitMeta ?? this.options.onSubmitMeta
    this.#patch({ isSubmitting: true })
    const done = () => this.#patch({ isSubmitting: false })
    const refuse = () => {
      done()
      this.options.onGroupSubmitInvalid?.(this.given({ meta }))
    }
    await this.validateAllFields('submit')
    if (!this.areRelatedFieldsValid()) return refuse()
    await this.validate('submit', { skipRelatedFieldValidation: true })
    if (!this.areRelatedFieldsValid() || !this.state.meta.isValid) return refuse()
    batch(() => {
      for (const field of this.getRelatedFields()) field.options.listeners?.onGroupSubmit?.(field.given())
    })
    this.triggerOnSubmitListener()
    try {
      await this.options.onGroupSubmit?.(this.given({ meta }))
      batch(() => {
        this.#patch({ isSubmitted: true, isSubmitSuccessful: true })
        done()
      })
    } catch (error) {
      this.#patch({ isSubmitSuccessful: false })
      done()
      throw error
    }
  }
}

export class FieldGroup {
  form: Any
  fieldsMap: Any
  store: Any
  get state() {
    return this.store.state
  }
  constructor(opts: Any) {
    const { form, fields } = opts
    if (form instanceof FieldGroup) {
      this.form = form.form
      this.fieldsMap = typeof fields === 'string' ? form.getFormFieldName(fields) : Object.fromEntries(Object.entries<Name>(fields).map(([key, name]) => [key, form.getFormFieldName(name)]))
    } else {
      this.form = form
      this.fieldsMap = fields
    }
    this.store = createStore(() => {
      const { values } = this.form.store.get()
      const map = this.fieldsMap
      return { values: typeof map === 'string' ? getBy(values, map) : Object.fromEntries(Object.keys(map).map((key) => [key, getBy(values, map[key])])) }
    })
    passOn(this, (field) => this.getFormFieldName(field))
  }
  /** The name of the field in the whole form. */
  getFormFieldName = (field: Name): Name => {
    if (typeof this.fieldsMap === 'string') return concatenatePaths(this.fieldsMap, field)
    const first = makePathArray(field)[0]
    return typeof first === 'string' ? concatenatePaths(this.fieldsMap[first], field.slice(first.length)) : ''
  }
  getFormFieldOptions = (props: Any) => {
    const { validators } = props
    const next = { ...props, name: this.getFormFieldName(props.name) }
    if (validators?.onChangeListenTo || validators?.onBlurListenTo) {
      const names = (list?: Name[]) => list?.map((name) => this.getFormFieldName(name))
      next.validators = { ...validators, onChangeListenTo: names(validators.onChangeListenTo), onBlurListenTo: names(validators.onBlurListenTo) }
    }
    return next
  }
  mount = () => () => {}
  async handleSubmit(submitMeta?: Any) {
    return this.form.handleSubmit(submitMeta)
  }
  validateAllFields = (cause: Any) => this.form.validateAllFields(cause)
}
