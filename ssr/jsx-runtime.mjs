// @tessurix/runtime/jsx-runtime: for code that a compiler wrote with jsx() and jsxs(), such as the MDX of velite.
import { mdxElement } from './mdx-element.mjs'

const element = (type, { children, ...props }) => (children === undefined ? mdxElement(type, props) : mdxElement(type, props, ...[children].flat()))
export const Fragment = mdxElement.Fragment
export { element as jsx, element as jsxs }
