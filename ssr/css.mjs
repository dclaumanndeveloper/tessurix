// The part of CSS that generated images use: values, short forms and the styles that elements start with.
export const split = (text, separator = ',') => {
  const parts = ['']
  let depth = 0
  for (const letter of text) {
    if (letter === '(') depth++
    if (letter === ')') depth--
    if (!depth && (separator === ' ' ? /\s/.test(letter) : letter === separator)) parts.push('')
    else parts[parts.length - 1] += letter
  }
  return parts.map((part) => part.trim()).filter(Boolean)
}
const units = { px: 1, pt: 4 / 3, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 }
/** Pixels of a length, or undefined for auto and for a percentage of an unknown size. */
export function length(value, { em = 16, base, vw = 0, vh = 0 } = {}) {
  if (value === undefined || /^(auto|none|normal|content|fit-content|max-content|min-content)$/.test(value)) return
  const [, amount, unit = ''] = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([a-z%]*)$/i.exec(value) ?? []
  const number = Number(amount)
  if (amount !== undefined) {
    if (unit === '' || Object.hasOwn(units, unit)) return number * (units[unit] ?? 1)
    if (unit === '%') return base === undefined ? undefined : (number * base) / 100
    if (unit === 'em') return number * em
    if (unit === 'rem') return number * 16
    if (unit === 'vw') return (number * vw) / 100
    if (unit === 'vh') return (number * vh) / 100
  }
  throw Error('Unsupported length in an image: ' + value)
}
const sides = ['top', 'right', 'bottom', 'left']
const corners = ['top-left', 'top-right', 'bottom-right', 'bottom-left']
const four = ([a, b = a, c = a, d = b]) => [a, b, c, d]
const lines = /^(solid|dashed|dotted|double|none|hidden)$/
const measure = /^[+-]?(\d|\.\d)|^(thin|medium|thick)$/
const thickness = { thin: '1px', medium: '3px', thick: '5px' }
const known = new Set(
  (
    'display position top right bottom left z-index order width height min-width min-height max-width max-height aspect-ratio box-sizing ' +
    'flex-direction flex-wrap flex-grow flex-shrink flex-basis align-items align-self align-content justify-content row-gap column-gap ' +
    'color opacity font-family font-size font-weight font-style line-height letter-spacing text-align text-transform text-decoration text-overflow text-shadow text-wrap ' +
    'white-space word-break overflow-wrap line-clamp overflow background-color background-image background-size background-position background-repeat background-clip ' +
    'transform transform-origin object-fit box-shadow filter'
  ).split(' '),
)
for (const side of sides) for (const name of ['margin-' + side, 'padding-' + side, ...['width', 'style', 'color'].map((part) => 'border-' + side + '-' + part)]) known.add(name)
for (const corner of corners) known.add('border-' + corner + '-radius')
/** Longhand declarations of a style attribute, and the names it does not know. */
export function declarations(text) {
  const out = {}
  const unknown = []
  const set = (names, values) => {
    for (const [i, name] of names.entries()) out[name] = values[i]
  }
  for (const item of split(text, ';')) {
    const at = item.indexOf(':')
    if (at < 1) continue
    let name = item.slice(0, at).trim().toLowerCase()
    const value = item.slice(at + 1).trim().replace(/\s*!important$/, '')
    name = name.replace(/^-(webkit|moz)-/, '')
    const parts = split(value, ' ')
    const border = /^border(?:-(top|right|bottom|left))?$/.exec(name)
    const edges = /^border-(width|style|color)$/.exec(name)
    if (value === 'inherit' || value === 'initial' || value === 'unset') continue
    if (name === 'margin' || name === 'padding') set(sides.map((side) => name + '-' + side), four(parts))
    else if (name === 'inset') set(sides, four(parts))
    else if (border)
      for (const side of border[1] ? [border[1]] : sides) {
        const width = parts.find((part) => measure.test(part))
        const style = parts.find((part) => lines.test(part)) ?? 'none'
        const color = parts.find((part) => !measure.test(part) && !lines.test(part))
        set(['width', 'style', 'color'].map((part) => 'border-' + side + '-' + part), [thickness[width] ?? width ?? (style === 'none' ? '0' : '3px'), style, color])
      }
    else if (edges) set(sides.map((side) => 'border-' + side + '-' + edges[1]), four(parts))
    else if (name === 'border-radius') set(corners.map((corner) => 'border-' + corner + '-radius'), four(split(value.split('/')[0], ' ')))
    else if (name === 'flex') {
      const [grow, second, third] = value === 'none' ? ['0', '0', 'auto'] : value === 'auto' ? ['1', '1', 'auto'] : parts
      const bare = second !== undefined && !/^[\d.]+$/.test(second)
      set(['flex-grow', 'flex-shrink', 'flex-basis'], [grow, bare ? '1' : (second ?? '1'), bare ? second : (third ?? '0%')])
    } else if (name === 'flex-flow') for (const part of parts) out[/wrap/.test(part) ? 'flex-wrap' : 'flex-direction'] = part
    else if (name === 'gap') set(['row-gap', 'column-gap'], [parts[0], parts[1] ?? parts[0]])
    else if (name === 'background') Object.assign(out, background(value))
    else if (name === 'word-wrap') out['overflow-wrap'] = value
    else if (name === 'text-decoration-line') out['text-decoration'] = value
    else if (known.has(name)) out[name] = value
    else unknown.push(name)
  }
  return { style: out, unknown }
}
const picture = /^(url|(repeating-)?(linear|radial|conic)-gradient)\(/
function background(value) {
  const layers = split(value)
  const lists = { image: [], position: [], size: [], repeat: [] }
  let color
  for (const layer of layers) {
    const parts = split(layer.replaceAll(/\s*\/\s*(?![^(]*\))/g, ' / '), ' ')
    const slash = parts.indexOf('/')
    const size = slash < 0 ? [] : parts.splice(slash).slice(1)
    const image = parts.find((part) => picture.test(part))
    const repeat = [...parts, ...size].find((part) => /repeat/.test(part))
    const place = parts.filter((part) => /^(top|right|bottom|left|center)$|^[+-]?[\d.]/.test(part))
    const rest = [...parts, ...size].find((part) => part !== image && part !== repeat && !place.includes(part) && !/^(cover|contain|auto|none)$|^[\d.]/.test(part))
    if (rest) color = rest
    if (!image) continue
    lists.image.push(image)
    lists.position.push(place.join(' ') || '0% 0%')
    lists.size.push(size.filter((part) => part !== repeat && part !== rest).join(' ') || 'auto')
    lists.repeat.push(repeat ?? 'repeat')
  }
  return {
    'background-color': color ?? 'transparent',
    'background-image': lists.image.join(',') || 'none',
    'background-position': lists.position.join(','),
    'background-size': lists.size.join(','),
    'background-repeat': lists.repeat.join(','),
  }
}
export const inherited = 'color font-family font-size font-weight font-style line-height letter-spacing text-align text-transform text-shadow text-wrap white-space word-break overflow-wrap'.split(' ')
const heading = (size, margin) => 'font-size:' + size + 'em;margin:' + margin + 'em 0;font-weight:bold'
const code = 'font-family:monospace'
/** What browsers give to each element. */
export const presets = {
  h1: heading(2, 0.67),
  h2: heading(1.5, 0.83),
  h3: heading(1.17, 1),
  h4: heading(1, 1.33),
  h5: heading(0.83, 1.67),
  h6: heading(0.67, 2.33),
  p: 'margin:1em 0',
  ul: 'margin:1em 0;padding-left:40px',
  ol: 'margin:1em 0;padding-left:40px',
  dl: 'margin:1em 0',
  dd: 'margin-left:40px',
  figure: 'margin:1em 40px',
  blockquote: 'margin:1em 40px',
  pre: 'margin:1em 0;white-space:pre;' + code,
  hr: 'margin:0.5em 0;border-top:1px solid gray',
  code,
  kbd: code,
  samp: code,
  b: 'font-weight:bold',
  strong: 'font-weight:bold',
  em: 'font-style:italic',
  i: 'font-style:italic',
  cite: 'font-style:italic',
  dfn: 'font-style:italic',
  var: 'font-style:italic',
  address: 'font-style:italic',
  small: 'font-size:0.8333em',
  u: 'text-decoration:underline',
  ins: 'text-decoration:underline',
  s: 'text-decoration:line-through',
  del: 'text-decoration:line-through',
  mark: 'background-color:yellow;color:black',
}
export const inlines = new Set('a abbr b bdi bdo br cite code data del dfn em i ins kbd label mark q s samp small span strong sub sup time u var wbr'.split(' '))
