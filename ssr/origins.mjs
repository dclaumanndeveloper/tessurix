// Who may send forms and actions to this server.
const loopback = (req) => 'http://127.0.0.1:' + req.socket.localPort
/** Checked `allowedOrigins` of _routes.server.ts: 'https://proxy.example', or 'https://*.example' for its subdomains. */
export function senders(list = []) {
  if (!Array.isArray(list)) throw Error('allowedOrigins must be a list')
  const exact = new Set()
  const suffixes = []
  for (const value of list) {
    const parts = typeof value === 'string' && /^(https?:\/\/)(\*\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*(?::\d+)?)$/.exec(value)
    // *.com would accept almost everyone.
    if (!parts || (parts[2] && !parts[3].includes('.')) || !URL.canParse(parts[1] + parts[3]) || new URL(parts[1] + parts[3]).origin !== parts[1] + parts[3])
      throw Error('allowedOrigins needs origins such as https://proxy.example or https://*.example.com: ' + value)
    if (parts[2]) suffixes.push([parts[1], '.' + parts[3]])
    else exact.add(parts[1] + parts[3])
  }
  return (origin) =>
    exact.has(origin) || suffixes.some(([scheme, end]) => origin.startsWith(scheme) && origin.endsWith(end) && /^[a-z0-9.-]+$/.test(origin.slice(scheme.length, -end.length)))
}
/** The page that sends is of this site, or of a proxy in the list. */
export const fromSite = (req, origin, router) =>
  req.headers.origin !== undefined && (req.headers.origin === (origin ?? loopback(req)) || !!router?.senders?.(req.headers.origin))
/** The address that the request asked for is the one of this site, or of a proxy that keeps its own. */
export function toSite(req, origin, router) {
  const expected = new URL(origin ?? loopback(req))
  return req.headers.host === expected.host || ['https://', 'http://'].some((scheme) => !!router?.senders?.(scheme + req.headers.host))
}
