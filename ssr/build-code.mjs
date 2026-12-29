// The policy of a page accepts the inline code of <script> and <style> that the components of React write in their own code.
// The same elements in HTML of a visitor, which some packages turn into elements of React, stay blocked. The code says which is which.
import { writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
const field = '"data-tx-code":globalThis.__txCode,'

/** files: outputs of esbuild. pattern: the functions that create elements. */
function mark(files, tags, namesOf) {
  // createElement('style', { … }), and createElement('style', (props = {}, props[name] = …, props)) of older compilers.
  for (const file of files) {
    if (file.path.endsWith('.map') || !tags.some((tag) => file.text.includes(tag))) continue
    const { text } = file
    const names = ['(?:[.]|\\b)(?:jsxs?|createElement)', ...namesOf(text)].join('|')
    const call = new RegExp('(?:' + names + ')\\)?\\(\\s*(["\'`])(?:' + tags.join('|') + ')\\1\\s*,\\s*(?:(?:\\(\\s*[\\w$]+\\s*=\\s*)?\\{|null(?![\\w$]))', 'g')
    const places = []
    const next = text.replace(call, (whole, _, at) => {
      const empty = whole.endsWith('null')
      places.push([at + whole.length - (empty ? 4 : 0), empty ? field.length - 2 : field.length])
      return empty ? whole.slice(0, -4) + '{' + field + '}' : whole + field
    })
    if (!places.length) continue
    const map = files.find(({ path }) => path === file.path + '.map')
    if (map) set(map, moved(map.text, text, places))
    set(file, next.replace(/(\/\/# sourceMappingURL=data:application\/json;base64,)([\w+/=]+)\s*$/, (_, start, data) => start + Buffer.from(moved(Buffer.from(data, 'base64').toString(), text, places)).toString('base64') + '\n'))
  }
  return files
}
function set(file, text) {
  Object.defineProperties(file, { text: { value: text, configurable: true, enumerable: true }, contents: { value: Buffer.from(text), configurable: true, enumerable: true } })
}
const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function read(text) {
  let value = 0
  let size = 0
  for (let i = 0; ; i++) {
    const digit = digits.indexOf(text[i])
    value += (digit & 31) * 2 ** size
    size += 5
    if (!(digit & 32)) return [value % 2 ? -(value - 1) / 2 : value / 2, i + 1]
  }
}
function write(number) {
  let value = number < 0 ? -number * 2 + 1 : number * 2
  let text = ''
  do {
    const digit = value % 32
    value = Math.floor(value / 32)
    text += digits[digit + (value ? 32 : 0)]
  } while (value)
  return text
}
/** The map of a text that grew in some places. */
function moved(json, text, places) {
  const map = JSON.parse(json)
  const lines = map.mappings.split(';')
  let start = 0
  let line = 0
  const byLine = new Map()
  for (const [at, size] of places) {
    for (let end; (end = text.indexOf('\n', start)) >= 0 && end < at; start = end + 1) line++
    byLine.set(line, [...(byLine.get(line) ?? []), [at - start, size]])
  }
  for (const [line, list] of byLine) {
    let column = 0
    let added = 0
    lines[line] = (lines[line] ?? '')
      .split(',')
      .map((segment) => {
        if (!segment) return segment
        const [step, length] = read(segment)
        column += step
        const before = added
        added = list.reduce((sum, [at, size]) => (at <= column ? sum + size : sum), 0)
        return write(step + added - before) + segment.slice(length)
      })
      .join(',')
  }
  map.mappings = lines.join(';')
  return JSON.stringify(map)
}
/** The browser runs no <script> that a component draws. shims: the names of the shared file of React, which become short ones. */
export const markBrowser = (files, vendor) =>
  mark(files, ['style'], (text) =>
    [...text.matchAll(/import\s*\{([^{}]*)\}\s*from\s*["']\.\/(chunk-[0-9A-F]{24}\.js)["']/g)]
      .filter(([, , name]) => name === vendor)
      .flatMap(([, list]) => list.split(','))
      .map((item) => item.trim().split(/\s+as\s+/))
      .filter(([name]) => /^m\d+_(jsxs?|createElement)$/.test(name))
      .map((names) => '(?<![\\w$.])' + names.at(-1).replaceAll('$', '\\$')),
  )
/**
 * Writes a file of the server. Its map stays beside it: inside the code, it would take most of the memory of the process
 * and of the time to start. In development each file changes all the time, so the map stays inside.
 */
export async function writeServer(path, contents, inside = !!process.env.TESSURIX_DEV_ID) {
  const text = inside ? '' : Buffer.from(contents).toString()
  const [found, data] = /\/\/# sourceMappingURL=data:application\/json;base64,([\w+/=]+)\s*$/.exec(text.slice(Math.max(0, text.lastIndexOf('//# sourceMappingURL=')))) ?? []
  if (!found) return writeFile(path, contents)
  await writeFile(path + '.map', Buffer.from(data, 'base64'))
  await writeFile(path, text.slice(0, text.lastIndexOf('//# sourceMappingURL=')) + '//# sourceMappingURL=' + basename(path) + '.map\n')
}
export const markServer = (files) => mark(files, ['style', 'script'], () => [])
/**
 * Puts the mark of the project in the code that the build found. ssr/inline.mjs reads it.
 * React writes the ones with precedence together in one <style>, so src/react/server.ts marks that one, from what is known here.
 */
export function withCode(react, names) {
  return `const own=globalThis.__txCode??={toString:()=>''};
const sign=(type,{'data-tx-code':_,...props},child)=>{
const code=props.dangerouslySetInnerHTML?.__html??child??props.children;
const plain=!props.src&&!props.nonce&&!/json/.test(props.type)&&typeof code==='string'&&!/<\\/(script|style)|<!--/i.test(code);
if(plain&&props.precedence&&props.href){
const known=globalThis.__txHoisted??=new Map();
if(known.size>=1000&&!known.has(props.href))known.delete(known.keys().next().value);
known.set(String(props.href),code)}
const mark=plain&&!props.precedence&&globalThis[Symbol.for('tessurix.sign')]?.(code);
return mark||type==='style'?{...props,'data-tx-code':mark||''}:props};
for(const name of ${JSON.stringify(names)}){const plain=${react}[name];if(!plain.signed)${react}[name]=Object.assign((type,props,...rest)=>plain(type,props?.['data-tx-code']===own?sign(type,props,rest.length===1&&name==='createElement'?rest[0]:undefined):props,...rest),{signed:true})}`
}
