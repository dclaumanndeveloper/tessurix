import { createElement, type FormHTMLAttributes, type ReactNode, type Ref } from 'react'
import { pageUrl } from '../runtime.js'

export interface FormProps extends Omit<FormHTMLAttributes<HTMLFormElement>, 'action' | 'method' | 'encType' | 'target'> {
  /** A path opens with the fields in the query, and '' is the current page. A function runs as in a form of React. */
  action: string | ((data: FormData) => void | Promise<void>)
  /** Takes the place of the current page in the history. */
  replace?: boolean | undefined
  /** false keeps the scroll and the focus where they are. */
  scroll?: boolean | undefined
  /** false does not prepare the page when the form is on the screen, with cacheComponents. */
  prefetch?: boolean | undefined
  children?: ReactNode
  ref?: Ref<HTMLFormElement>
}
/** Search form inside a component of React. The navigation of Tessurix follows it. */
export function Form({ action, replace, scroll, prefetch, ...props }: FormProps) {
  if (typeof action === 'function') return createElement('form', { ...props, action })
  return createElement('form', {
    ...props,
    action: action ? pageUrl(action) : undefined,
    'data-navigate': '',
    'data-replace': replace ? '' : undefined,
    'data-prefetch': prefetch === false ? 'none' : undefined,
    'data-scroll': scroll === false ? 'false' : undefined,
  })
}
export default Form
