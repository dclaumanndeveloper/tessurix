const base = {
  'default-src': ["'none'"],
  'script-src': ["'self'"],
  // The hash is the one of an empty <style>. Libraries fill it with insertRule(), as any script of the site could.
  'style-src': ["'self'", "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='"],
  // Only style="..." attributes. Inline <style> stays blocked.
  'style-src-attr': ["'unsafe-inline'"],
  'connect-src': ["'self'"],
  'img-src': ["'self'"],
  'media-src': ["'self'"],
  'font-src': ["'self'"],
  'manifest-src': ["'self'"],
  'frame-src': [],
  'base-uri': ["'none'"],
  'frame-ancestors': ["'none'"],
  'form-action': ["'self'"],
}
const extensible = new Set(
  'script-src style-src connect-src img-src media-src font-src frame-src worker-src frame-ancestors form-action'.split(' '),
)
const source = /^(?:https?|wss?):\/\/(?:\*\.)?[a-z0-9.-]+(?::(?:\d+|\*))?$/i
/**
 * Default policy plus the origins listed in `csp` (_routes.server.ts). Returns a function,
 * because "'nonce'" in script-src asks for a different value on each response.
 * styles and scripts: hashes of what Tessurix writes in the document. assets: assetPrefix.
 */
export function contentSecurityPolicy(extra = {}, origins = [], styles = [], assets = '', scripts = []) {
  const policy = structuredClone(base)
  policy['style-src'].push(...styles)
  policy['script-src'].push(...scripts)
  if (assets) for (const name of ['script-src', 'style-src', 'font-src']) policy[name].push(new URL(assets).origin)
  // Browsers also apply form-action to the redirect that follows a form submission.
  policy['form-action'].push(...origins)
  for (const [name, values] of Object.entries(extra)) {
    if (name === 'style-src-attr' && values.length === 1 && values[0] === "'none'") {
      policy[name] = values
      continue
    }
    if (!extensible.has(name) || !Array.isArray(values)) throw Error('Unsupported CSP directive: ' + name)
    for (const value of values) {
      // For the code that the project asks for: libraries that build functions from text, and WebAssembly.
      if (name === 'script-src' && ["'nonce'", "'unsafe-eval'", "'wasm-unsafe-eval'"].includes(value)) continue
      if (
        typeof value !== 'string' ||
        !(source.test(value) || (/^(data|blob):$/.test(value) && /^(img|media|font|worker)-src$/.test(name)))
      )
        throw Error('Invalid CSP source in ' + name + ': ' + value)
    }
    policy[name] = [...(policy[name] ?? ["'self'"]).filter((v) => v !== "'none'"), ...values]
  }
  const nonce = policy['script-src'].includes("'nonce'")
  const text = Object.entries(policy)
    .filter(([, values]) => values.length)
    .map(([name, values]) => name + ' ' + values.join(' '))
    .join('; ')
  const header = (value) => text.replace(" 'nonce'", value ? " 'nonce-" + value + "'" : '')
  return { nonce, header }
}
