// redirect(), notFound() and the others stop the page with an error. Packages written for Next.js throw and look for the ones of Next.js, known by digest.
const key = Symbol.for('tessurix.control')

/** The same error, with the marks of Tessurix when a package threw it in the form of Next.js. */
export function control(error) {
  if (typeof error?.digest !== 'string' || !error.digest.startsWith('NEXT_') || error.txRedirect || error.txNotFound || error.txDenied) return error
  const [name, type, ...rest] = error.digest.split(';')
  if (name === 'NEXT_REDIRECT' && rest.length > 2) Object.assign(error, { txRedirect: rest.slice(0, -2).join(';'), txReplace: type === 'replace', ...(rest.at(-2) === '308' && { txPermanent: true }) })
  else if (name === 'NEXT_NOT_FOUND' || (name === 'NEXT_HTTP_ERROR_FALLBACK' && type === '404')) error.txNotFound = true
  else if (name === 'NEXT_HTTP_ERROR_FALLBACK' && (type === '401' || type === '403')) error.txDenied = Number(type)
  return error
}
// The code of src/react/actions-server.ts is in another bundle.
globalThis[key] ??= control
export const denial = (status) => 'NEXT_HTTP_ERROR_FALLBACK;' + status
export const departure = (path, type, status) => `NEXT_REDIRECT;${type === 'replace' ? 'replace' : 'push'};${path};${status};`
