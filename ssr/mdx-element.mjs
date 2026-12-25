// JSX of the .mdx files, which may use the names of React in the elements.
import { h, Fragment } from './renderer.mjs'
const names = { className: 'class', htmlFor: 'for' }
const plain = /^(opacity|z-index|font-weight|line-height|flex|flex-grow|flex-shrink|order|zoom|aspect-ratio|column-count|scale|grid-row|grid-column|--.*)$/
const style = (value) =>
  Object.entries(value)
    .map(([key, item]) => {
      const name = key.startsWith('--') ? key : key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())
      return name + ':' + (typeof item === 'number' && item && !plain.test(name) ? item + 'px' : item)
    })
    .join(';')
export function mdxElement(type, props, ...children) {
  if (typeof type !== 'string' || !props) return h(type, props, ...children)
  const out = {}
  for (const [key, value] of Object.entries(props))
    out[names[key] ?? key] = key === 'style' && value && typeof value === 'object' ? style(value) : value
  return h(type, out, ...children)
}
mdxElement.Fragment = Fragment
