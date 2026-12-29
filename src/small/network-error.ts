// fetch() says that the network failed with a TypeError, and each browser has its own words for it.
const known = ['network error', 'NetworkError when attempting to fetch resource.', 'The Internet connection appears to be offline.', 'Network request failed', 'fetch failed', 'terminated', ' A network error occurred.', 'Network connection lost']

export function isNetworkError(error: unknown): boolean {
  if (Object.prototype.toString.call(error) !== '[object Error]') return false
  const { name, message, stack } = error as Error
  if (name !== 'TypeError' || typeof message !== 'string') return false
  // Safari has no stack in this one. "Load failed (host)" is also possible.
  if (/^Load failed( \([\s\S]*\))?$/.test(message)) return stack === undefined || '__sentry_captured__' in (error as Error)
  return message.startsWith('error sending request for url') || /^Failed to fetch( \([\s\S]*\))?$/.test(message) || known.includes(message)
}
