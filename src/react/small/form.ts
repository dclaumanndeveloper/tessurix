/**
 * `@tanstack/react-form` 1: `const form = useForm({ defaultValues: { name: '' }, onSubmit })`, and each field draws alone:
 * `<form.Field name="name">{(field) => <input value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} />}</form.Field>`.
 */
import { createContext, createElement as h, type ReactNode, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FieldApi, FieldGroupApi, FormApi, FormGroupApi, functionalUpdate, mergeAndUpdate } from '../../small/form.js'
import type * as T from './form-types.js'
import { useSelector } from './tanstack-store.js'

export * from '../../small/form.js'
export type * from './form-types.js'
export { useSelector, useStore } from './tanstack-store.js'

// biome-ignore lint/suspicious/noExplicitAny: the types are the ones of form-types.ts
type Any = any

export const useIsomorphicLayoutEffect: typeof T.useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const parts = ['isTouched', 'isBlurred', 'isDirty', 'errorMap', 'errorSourceMap', 'isValidating']
const partsOfGroup = [...parts, 'isSubmitting', 'isSubmitted', 'submissionAttempts', 'isSubmitSuccessful', 'canSubmit', 'isValid', 'isFieldsValid', 'isFieldsValidating', 'isGroupValid']
const sameList = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((value, i) => value === b[i])

/** A field or a group for as long as its form and its name are the same. The component draws again when the value or one of the parts changes. */
function useOwner(Api: Any, opts: Any, names: string[], more?: (api: Any) => object) {
  const [held, hold] = useState(() => ({ api: new Api({ ...opts }), form: opts.form, name: opts.name }))
  let { api } = held
  if (held.form !== opts.form || held.name !== opts.name) {
    api = new Api({ ...opts })
    hold({ api, form: opts.form, name: opts.name })
  }
  // An array draws again when it has another list of items, and not when something in an item changes.
  const isList = opts.mode === 'array'
  const select = useCallback(({ value, meta }: Any): unknown[] => [isList ? meta._arrayVersion || 0 : value, ...names.map((name) => meta[name])], [isList, names])
  const now = useSelector(api.store, select, { compare: sameList })
  const shown = useMemo(
    () => ({
      ...api,
      ...more?.(api),
      get state() {
        return {
          value: isList ? api.state.value : now[0],
          get meta() {
            return { ...api.state.meta, ...Object.fromEntries(names.map((name, i) => [name, now[i + 1]])) }
          },
        }
      },
    }),
    [api, isList, now, names, more],
  )
  useIsomorphicLayoutEffect(api.mount, [api])
  useIsomorphicLayoutEffect(() => {
    api.update(opts)
  })
  return shown
}
const send = (api: Any) => ({ handleSubmit: (meta: Any) => api._handleSubmit(meta) })

export const useField = ((opts: Any) => useOwner(FieldApi, opts, parts)) as unknown as typeof T.useField
export const useFormGroup = ((opts: Any) => useOwner(FormGroupApi, opts, partsOfGroup, send)) as unknown as typeof T.useFormGroup
function useChildren(children: Any, api: Any): ReactNode {
  return useMemo(() => functionalUpdate(children, api), [children, api])
}
export const Field = (({ children, ...opts }: Any) => useChildren(children, useField(opts))) as unknown as typeof T.Field
export const FormGroup = (({ children, ...opts }: Any) => useChildren(children, useFormGroup(opts))) as unknown as typeof T.FormGroup
/** Draws again only when what the selector gives changes. */
const subscribeTo = (api: Any) =>
  function Subscribe({ selector, children }: Any): ReactNode {
    return functionalUpdate(children, useSelector(api.store, selector)) as ReactNode
  }

export const useForm = ((opts?: Any) => {
  const id = useId()
  const make = () => ({ api: new FormApi({ ...opts, formId: opts?.formId ?? id }) as Any, formId: opts?.formId })
  const [held, hold] = useState(make)
  let { api } = held
  if (held.formId !== opts?.formId) {
    const next = make()
    api = next.api
    hold(next)
  }
  const form = useMemo(
    () => ({
      ...api,
      ...send(api),
      get formId() {
        return api._formId
      },
      get state() {
        return api.store.state
      },
      Field: (props: Any) => h(Field as Any, { ...props, form: api }),
      FormGroup: (props: Any) => h(FormGroup as Any, { ...props, form: api }),
      Subscribe: subscribeTo(api),
    }),
    [api],
  )
  const ran = useRef(false)
  const transform = opts?.transform
  // Only the first form, like in the package: another formId makes one that is not told that it is on the screen.
  useIsomorphicLayoutEffect(api.mount, [])
  useIsomorphicLayoutEffect(() => {
    api.update(opts)
  })
  // The first state already went through it.
  useIsomorphicLayoutEffect(() => {
    if (ran.current && transform) mergeAndUpdate(api, transform)
  }, [api, transform])
  useIsomorphicLayoutEffect(() => {
    ran.current = true
  })
  return form
}) as unknown as typeof T.useForm

export const useFieldGroup = ((opts: Any) => {
  const [group] = useState(() => {
    const api = new FieldGroupApi(opts) as Any
    const form = opts.form instanceof FieldGroupApi ? (opts.form.form as Any) : opts.form
    return Object.assign(api, {
      AppForm: (props: Any) => h(form.AppForm, props),
      AppField: (props: Any) => h(form.AppField, api.getFormFieldOptions(props)),
      Field: (props: Any) => h(form.Field, api.getFormFieldOptions(props)),
      Subscribe: subscribeTo(api),
      ...opts.formComponents,
    })
  })
  useIsomorphicLayoutEffect(group.mount, [group])
  return group
}) as unknown as typeof T.useFieldGroup

// The components of a project, that know the field and the form that they are in

const fieldContext = /* @__PURE__ */ createContext<Any>(null)
const formContext = /* @__PURE__ */ createContext<Any>(null)
function useWithin(context: Any, name: string): Any {
  const value = useContext(context)
  if (!value) throw new Error(`\`${name}Context\` only works when within a \`${name}Component\` passed to \`createFormHook\``)
  return value
}
const useFormContext = () => useWithin(formContext, 'form')
export const createFormHookContexts: typeof T.createFormHookContexts = () => ({ fieldContext, useFieldContext: () => useWithin(fieldContext, 'field'), useFormContext, formContext })

export const createFormHook = (({ fieldComponents, fieldContext, formContext, formComponents }: Any) => ({
  useAppForm(props: Any) {
    const form = useForm(props) as Any
    return useMemo(
      () =>
        Object.assign(form, {
          AppField: ({ children, ...rest }: Any) =>
            h(form.Field, { ...rest, children: (field: Any) => h(fieldContext.Provider, { value: field }, children(Object.assign(field, fieldComponents))) }),
          AppForm: ({ children }: Any) => h(formContext.Provider, { value: form }, children),
          ...formComponents,
        }),
      [form],
    )
  },
  withForm:
    ({ render, props }: Any) =>
    (given: Any) =>
      render({ ...props, ...given }),
  withFieldGroup:
    ({ render, props, defaultValues }: Any) =>
    (given: Any) => {
      const { form, fields } = given
      const group = useFieldGroup({ form, fields, defaultValues, formComponents } as Any)
      return render({ ...props, ...given, group })
    },
  useTypedAppFormContext: () => useFormContext(),
  extendForm: (more: Any) => createFormHook({ fieldContext, formContext, fieldComponents: { ...fieldComponents, ...more.fieldComponents }, formComponents: { ...formComponents, ...more.formComponents } } as Any),
})) as unknown as typeof T.createFormHook
