// A complete server document with only the framework script.
export const plainDocument = (html) =>
  html.includes(' data-tx-page=""') && html.endsWith('</html>') &&
  !/data-tx-(?:island|region|defer|late)| data-regions=|<template\b/i.test(html) &&
  html.match(/<script\b/gi)?.length === 1

// Index the sheet once. Only a whole rule with plain class selectors can be
// omitted. Keep the original bytes of everything else, including layer order.
export function routeCss(css) {
  const rules = []
  const names = new Set()
  const stack = []
  let start = 0
  let brackets = 0
  for (let i = 0; i < css.length; i++) {
    const char = css[i]
    if (char === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2)
      if (end < 0) return
      i = end + 1
    } else if (char === '"' || char === "'") {
      while (++i < css.length && css[i] !== char) if (css[i] === '\\') i++
      if (i >= css.length) return
    } else if (char === '\\') i++
    else if (char === '(' || char === '[') brackets++
    else if (char === ')' || char === ']') brackets--
    else if (!brackets && char === ';') start = i + 1
    else if (!brackets && char === '{') {
      const parent = stack.at(-1)
      if (parent) parent.nested = true
      const selector = css.slice(start, i).trim()
      const group = !parent || parent.group
      stack.push({
        start,
        group: group && /^@(media|supports|layer|container)\b/.test(selector),
        classes: group && /^\.[\w-]+(?:\s*,\s*\.[\w-]+)*$/.test(selector) ? selector.match(/[\w-]+/g) : null,
      })
      start = i + 1
    } else if (!brackets && char === '}') {
      const rule = stack.pop()
      if (!rule) return
      if (rule.classes && !rule.nested) {
        for (const name of rule.classes) names.add(name)
        rules.push({ start: rule.start, end: i + 1, classes: rule.classes })
      }
      start = i + 1
    }
    if (brackets < 0) return
  }
  if (stack.length || brackets || !rules.length) return

  // Cache by class set, never by URL or visitor data. A word outside a class
  // can keep an extra rule, but cannot remove one used by the page.
  const saved = new Map()
  return (html, prepare) => {
    if (!plainDocument(html) || /\sclass\s*=\s*["'][^"']*&/i.test(html)) return
    const found = new Set()
    for (const [name] of html.matchAll(/[\w-]+/g)) if (names.has(name)) found.add(name)
    const key = [...found].sort().join(' ')
    if (saved.has(key)) {
      const sheet = saved.get(key)
      saved.delete(key)
      saved.set(key, sheet)
      return sheet
    }
    let text = ''
    let at = 0
    for (const rule of rules) {
      if (rule.classes.some((name) => found.has(name))) continue
      text += css.slice(at, rule.start)
      at = rule.end
    }
    const sheet = prepare(text + css.slice(at))
    if (saved.size >= 128) saved.delete(saved.keys().next().value)
    saved.set(key, sheet)
    return sheet
  }
}
