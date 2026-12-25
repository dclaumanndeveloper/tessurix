/** The best language for Accept-Language: the same one, then nl for nl-BE, then nl-NL for nl. */
export function matchLocale(header, locales, fallback) {
  const asked = String(header ?? '')
    .split(',')
    .map((item, i) => {
      const [name, ...rest] = item.trim().split(';')
      const q = rest.map((part) => /^\s*q=([\d.]+)\s*$/.exec(part)?.[1]).find(Boolean)
      return { name: name.trim().toLowerCase(), q: q === undefined ? 1 : Number(q), i }
    })
    .filter(({ name, q }) => /^[a-z\d-]+$/.test(name) && q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i)
  const small = locales.map((locale) => locale.toLowerCase())
  for (const { name } of asked) {
    for (let part = name; part; part = part.slice(0, Math.max(0, part.lastIndexOf('-')))) {
      const at = small.indexOf(part)
      if (at >= 0) return locales[at]
    }
    const near = small.findIndex((locale) => locale.split('-')[0] === name.split('-')[0])
    if (near >= 0) return locales[near]
  }
  return fallback
}
