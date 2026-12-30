/**
 * `@tanstack/react-form-nextjs`: the form that is checked on the server, in an action.
 * `const values = await createServerValidate({ ...options, onServerValidate })(formData)` throws a ServerValidateError with the state for useActionState.
 */
import { useCallback } from 'react'
import { decode, type FormDataInfo } from '../../small/form-data.js'
import { type FormAsyncValidateOrFn, isGlobalFormValidationError, isStandardSchemaValidator, standardSchemaValidators } from '../../small/form.js'
import type * as T from './form-types.js'

export * from './form.js'

// biome-ignore lint/suspicious/noExplicitAny: the types are the ones of form-types.ts
type Any = any

class ServerError extends Error {
  formState: unknown
  constructor(options: { formState: unknown }) {
    super('Your form has errors. Please check the fields and try again.')
    this.name = 'ServerValidateError'
    this.formState = options.formState
  }
}
export const ServerValidateError = ServerError as unknown as typeof T.ServerValidateError
export type ServerValidateError<TFormData, TOnServer extends undefined | FormAsyncValidateOrFn<TFormData>> = T.ServerValidateError<TFormData, TOnServer>

export const createServerValidate = (({ onServerValidate }: Any) =>
  async (formData: FormData, info?: FormDataInfo) => {
    const values = info ? decode(formData, info) : decode(formData)
    const error: Any = await (isStandardSchemaValidator(onServerValidate)
      ? standardSchemaValidators.validateAsync({ value: values, validationSource: 'form' }, onServerValidate)
      : onServerValidate({ value: values, signal: undefined, formApi: undefined }))
    if (!error) return values
    const own = isGlobalFormValidationError(error) ? (error as Any).form : error
    throw new ServerError({ formState: { errorMap: { onServer: error }, values, errors: own ? [own] : [] } })
  }) as unknown as typeof T.createServerValidate
/** For useActionState, before the first answer. */
export const initialFormState: typeof T.initialFormState = { errorMap: { onServer: undefined }, values: undefined, errors: [] } as Any
export const useTransform = useCallback as unknown as typeof T.useTransform
