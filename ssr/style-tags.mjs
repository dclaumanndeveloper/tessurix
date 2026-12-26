// Packages such as toasts and dialogs write their CSS in a <style> that their code creates, and the policy of the page refuses its text.
// The text stays out of the page, and each rule goes to the sheet of the element, which the policy allows to code.
// CSS in HTML that a visitor wrote does not come from here, so it stays blocked.
const items = new WeakMap()
const placed = new Set()
/** ssr/build-code.mjs writes this value in the <style> of the code of React. A visitor can only write text. */
const own = (globalThis.__txCode ??= { toString: () => '' })
/** React also creates the elements of HTML that became data, where only the code of the project can use CSS. */
function trusted(el) {
  const key = Object.keys(el).find((name) => name.startsWith('__reactProps$'))
  return !key || el[key]?.['data-tx-code'] === own
}
/** Strings, comments, escapes and addresses hide the characters that end a rule. */
const parts = /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"?|'(?:\\[\s\S]|[^'\\])*'?|url\(\s*[^"'\s)][^)]*\)|\\[\s\S]|[{};]/gi
function rulesOf(css) {
  const rules = []
  let depth = 0
  let start = 0
  for (const { 0: part, index } of css.matchAll(parts)) {
    if (part === '{') depth++
    else if (part === '}' && depth) depth--
    if (depth || (part !== '}' && part !== ';')) continue
    rules.push(css.slice(start, (start = index + 1)))
  }
  return [...rules, css.slice(start)]
}
function write(el, item) {
  const { sheet } = el
  const text = item.inside.textContent
  if (!sheet || (sheet === item.sheet && text === item.text)) return
  // Without text, the rules are the ones that code adds by itself.
  if (sheet === item.sheet) while (sheet.cssRules.length) sheet.deleteRule(0)
  item.sheet = sheet
  item.text = text
  if (text.trim())
    for (const rule of rulesOf(text))
      try {
        sheet.insertRule(rule, sheet.cssRules.length)
      } catch {
        // The browser skips a rule that it does not know, as in any sheet.
      }
}
const settle = new MutationObserver(() => {
  for (const el of placed) {
    const item = items.get(el)
    if (el.isConnected) write(el, item)
    else if (item.sheet) placed.delete(el)
  }
  if (!placed.size) settle.disconnect()
})
function update(el) {
  const item = items.get(el)
  if (!item.inside.firstChild && !item.text) return
  write(el, item)
  if (!placed.size) settle.observe(document, { childList: true, subtree: true })
  placed.add(el)
}
const create = Document.prototype.createElement
const texts = ['textContent', 'innerHTML', 'innerText']
const nodes = ['firstChild', 'lastChild', 'childNodes']
const methods = ['appendChild', 'append', 'prepend', 'insertBefore', 'removeChild', 'replaceChild', 'replaceChildren']
/** What code does with the text of the element goes to another one, which is never in the page. known: the server wrote it. */
function watch(el, known) {
  const inside = create.call(document, 'style')
  items.set(el, { inside })
  if (known) inside.append(...el.childNodes)
  const free = () => {
    if (known || (known = trusted(el))) return
    for (const name of [...texts, ...nodes, ...methods]) delete el[name]
    items.delete(el)
    return true
  }
  for (const name of [...texts, ...nodes])
    Object.defineProperty(el, name, {
      configurable: true,
      get: () => inside[name],
      set(value) {
        if (free()) return void (el[name] = value)
        inside[name] = value
        update(el)
      },
    })
  for (const name of methods)
    Object.defineProperty(el, name, {
      configurable: true,
      value(...args) {
        if (free()) return el[name](...args)
        const result = inside[name](...args)
        update(el)
        return result
      },
    })
  new MutationObserver(() => items.has(el) && update(el)).observe(inside, { childList: true, characterData: true, subtree: true })
}
/** A <style> that the server wrote. The policy of the page may not know its text, or the next one that an island writes. */
export function follow(el) {
  if (items.has(el) || (el.sheet?.cssRules.length && !el.closest('[data-tx-island]'))) return
  watch(el, true)
  update(el)
}
document.createElement = function (name, options) {
  const el = create.call(this, name, options)
  if (el.localName === 'style') watch(el)
  return el
}
// Most packages put it here, and may measure the page right after.
const { head } = document
for (const name of ['appendChild', 'append', 'prepend', 'insertBefore']) {
  const run = head[name]
  head[name] = (...args) => {
    const result = run.apply(head, args)
    for (const el of args) if (placed.has(el)) write(el, items.get(el))
    return result
  }
}
