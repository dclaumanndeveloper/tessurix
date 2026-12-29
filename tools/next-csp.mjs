// What migrate-next allows in the csp. Next.js has no policy, so a converted page would lose the services that the browser calls.
import { ts, walk } from './next-source.mjs'

const every = (names, list) => names.map((name) => [name, list])
const recaptcha = [...every(['script-src', 'connect-src'], ['https://www.google.com', 'https://www.gstatic.com']), ['frame-src', ['https://www.google.com', 'https://recaptcha.google.com']]]
const maps = [
  ['script-src', ['https://maps.googleapis.com']],
  ['connect-src', ['https://*.googleapis.com']],
  ['img-src', ['https://*.googleapis.com', 'https://*.gstatic.com', 'https://*.google.com', 'data:']],
  ['style-src', ['https://fonts.googleapis.com']],
  ['font-src', ['https://fonts.gstatic.com']],
]
const videos = [['frame-src', ['https://www.youtube.com', 'https://www.youtube-nocookie.com']]]
const firebase = [['connect-src', ['https://*.googleapis.com', 'https://*.firebaseio.com', 'wss://*.firebaseio.com']], ['script-src', ['https://apis.google.com']], ['frame-src', ['https://*.firebaseapp.com']]]
const vector = [['worker-src', ['blob:']], ['img-src', ['blob:', 'data:']]]
/** Package -> what its code asks for in the browser. */
const services = [
  [/^@uploadthing\/react$|^uploadthing\/client$/, [['connect-src', ['https://*.ingest.uploadthing.com']], ['img-src', ['https://*.ufs.sh', 'https://utfs.io']]]],
  // https://clerk.com/docs/guides/secure/best-practices/csp-headers. The host of the instance comes from the key.
  [/^@clerk\/(nextjs|clerk-react|react)(\/|$)/, [...every(['script-src', 'frame-src'], ['https://challenges.cloudflare.com', 'https://*.protect.clerk.com']), ['connect-src', ['https://*.protect.clerk.com:*', 'https://clerk-telemetry.com', 'https://*.clerk-telemetry.com']], ['img-src', ['https://img.clerk.com']], ['worker-src', ['blob:']]]],
  // Only next dev and tessurix dev ask for it.
  [/^@vercel\/(analytics|speed-insights)(\/|$)/, [['script-src', ['https://va.vercel-scripts.com']]]],
  [/^@vercel\/blob\/client$/, [['connect-src', ['https://vercel.com', 'https://*.blob.vercel-storage.com', 'https://blob.vercel-storage.com']], ['img-src', ['https://*.public.blob.vercel-storage.com']]]],
  [/^@stripe\/(stripe-js|react-stripe-js)(\/|$)/, [['script-src', ['https://js.stripe.com', 'https://*.js.stripe.com']], ['frame-src', ['https://js.stripe.com', 'https://*.js.stripe.com', 'https://hooks.stripe.com']], ['connect-src', ['https://api.stripe.com']], ['img-src', ['https://*.stripe.com']]]],
  [/^@paypal\/react-paypal-js$/, [...every(['script-src', 'frame-src', 'connect-src'], ['https://www.paypal.com', 'https://*.paypal.com']), ['img-src', ['https://www.paypalobjects.com']]]],
  [/^posthog-js(\/|$)/, every(['script-src', 'connect-src'], ['https://*.i.posthog.com'])],
  [/^mixpanel-browser$/, [['connect-src', ['https://*.mixpanel.com']]]],
  [/^@amplitude\/(analytics-browser|unified)$/, [['connect-src', ['https://*.amplitude.com']]]],
  [/^@segment\/analytics-next$/, [['connect-src', ['https://cdn.segment.com', 'https://api.segment.io']], ['script-src', ['https://cdn.segment.com']]]],
  [/^@hotjar\/browser$/, [['script-src', ['https://*.hotjar.com']], ['connect-src', ['https://*.hotjar.com', 'https://*.hotjar.io', 'wss://*.hotjar.com']]]],
  [/^(launchdarkly-(js-client|react-client)-sdk|@launchdarkly\/js-client-sdk)$/, [['connect-src', ['https://*.launchdarkly.com']]]],
  [/^firebase\//, firebase],
  [/^(mapbox-gl|react-map-gl(\/mapbox)?)$/, [['connect-src', ['https://*.mapbox.com']], ...vector]],
  [/^(maplibre-gl|react-map-gl\/maplibre)$/, vector],
  [/^(@react-google-maps\/api|@vis\.gl\/react-google-maps|@googlemaps\/js-api-loader)$/, maps],
  [/^(react-google-recaptcha(-v3)?|next-recaptcha-v3)$/, recaptcha],
  [/^(@marsidev\/react-turnstile|react-turnstile|next-turnstile)$/, every(['script-src', 'frame-src'], ['https://challenges.cloudflare.com'])],
  [/^@hcaptcha\/react-hcaptcha$/, every(['script-src', 'frame-src', 'style-src', 'connect-src'], ['https://hcaptcha.com', 'https://*.hcaptcha.com'])],
  [/^(algoliasearch|@algolia\/client-search)(\/|$)/, [['connect-src', ['https://*.algolia.net', 'https://*.algolianet.com', 'https://*.algolia.io']]]],
  [/^pusher-js(\/|$)/, [['connect-src', ['https://*.pusher.com', 'wss://*.pusher.com']]]],
  [/^ably(\/|$)/, [['connect-src', ['https://*.ably.io', 'wss://*.ably.io', 'https://*.ably.net', 'wss://*.ably.net']]]],
  [/^@liveblocks\/(client|react)(\/|$)/, [['connect-src', ['https://*.liveblocks.io', 'wss://*.liveblocks.io']]]],
  // It draws in a worker that its own code writes. Without this, it draws in the page.
  [/^canvas-confetti$/, [['worker-src', ['blob:']]]],
  [/^@monaco-editor\/react$/, [...every(['script-src', 'style-src', 'font-src', 'connect-src'], ['https://cdn.jsdelivr.net']), ['worker-src', ['blob:']]]],
  [/^@calcom\/embed-react$/, every(['script-src', 'frame-src', 'connect-src'], ['https://app.cal.com'])],
  [/^(react-youtube|react-lite-youtube-embed)$/, videos],
  [/^react-player(\/|$)/, [...videos, ['script-src', ['https://www.youtube.com']]]],
]
const senders = /^(fetch|WebSocket|EventSource|io|sendBeacon|ky|ofetch|axios|get|post|put|patch|delete|head|request|create|extend|init|createClient|createBrowserClient)$/
const web = /^(https?|wss?):\/\/[a-z0-9.-]+(:\d+)?/i

/**
 * csp: directive -> origins. variables: names of the public ones that hold an address. packages: the ones of the table.
 * dynamic: an <img> whose address only the code knows: { file, node }.
 */
export function servicesOf(files) {
  const csp = {}
  const allow = (name, list) => (csp[name] = [...new Set([...(csp[name] ?? []), ...list])])
  const variables = new Set()
  const packages = new Set()
  let dynamic
  for (const file of files) {
    if (file.react) continue
    // The small copy of a picture, also in the texts of velite.
    if (/\bblurDataURL\b|\bs\.image\(/.test(file.text)) allow('img-src', ['data:'])
    // An address that a call of the browser receives, or that an option such as baseURL has.
    if (file.browser || file.client) {
      const asked = file.imports.filter((item) => !item.node.importClause?.isTypeOnly).map((item) => item.spec)
      walk(file.source, (node) => {
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) asked.push(node.arguments[0].text)
      })
      for (const spec of asked) {
        const [, rules] = services.find(([name]) => name.test(spec)) ?? []
        if (!rules) continue
        packages.add(spec)
        for (const [name, list] of rules) allow(name, list)
      }
      for (const [, name] of file.text.matchAll(/process\.env\.NEXT_(PUBLIC_\w*(?:URL|URI|HOST|DSN|ENDPOINT|ORIGIN|API|SERVER|BASE))\b/g)) variables.add(name)
      if (/\bcreateObjectURL\b/.test(file.text)) for (const name of ['img-src', 'media-src']) allow(name, ['blob:'])
      if (/\b(readAsDataURL|toDataURL)\b/.test(file.text)) allow('img-src', ['data:'])
      if (/\breplayIntegration\(/.test(file.text)) allow('worker-src', ['blob:'])
      walk(file.source, (node) => {
        if (!(ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) || !web.test(node.text)) return
        // After the name of the site comes a value that is only known later.
        if (ts.isTemplateHead(node) && !/^\w+:\/\/[^/]+\//.test(node.text)) return
        const call = calledWith(node)
        if (call === undefined) return
        const { origin } = new URL(node.text)
        // socket.io starts with http and goes on with WebSocket.
        allow('connect-src', call === 'io' ? [origin, origin.replace(/^http/, 'ws')] : [origin])
      })
    }
    if (!file.tsx) continue
    walk(file.source, (node) => {
      if (!ts.isJsxOpeningLikeElement(node)) return
      const name = { img: 'img-src', iframe: 'frame-src', video: 'media-src', audio: 'media-src', source: 'media-src' }[node.tagName.getText()]
      const src = name && node.attributes.properties.find((prop) => prop.name?.getText() === 'src')?.initializer
      if (!src) return
      const value = ts.isJsxExpression(src) ? src.expression : src
      if (!value) return
      if (ts.isStringLiteralLike(value) || ts.isTemplateExpression(value)) {
        const text = ts.isTemplateExpression(value) ? value.head.text : value.text
        if (/^data:/.test(text) && name !== 'frame-src') allow(name, ['data:'])
        else if (web.test(text) && (ts.isStringLiteralLike(value) || /^\w+:\/\/[^/]+\//.test(text))) allow(name, [new URL(text).origin])
      } else if (name === 'img-src') dynamic ??= { file, node }
    })
  }
  return { csp, variables: [...variables].sort(), packages: [...packages].sort(), dynamic }
}
/** The name of the call that receives this text, also inside { baseURL: '…' }. */
function calledWith(node) {
  let at = ts.isTemplateHead(node) ? node.parent : node
  if (ts.isBinaryExpression(at.parent)) at = at.parent
  if (ts.isPropertyAssignment(at.parent)) {
    if (!/^(base_?url|url|dsn|host|api_?host|endpoint|uri|prefix_?url|server_?url)$/i.test(at.parent.name.getText())) return
    at = at.parent.parent
  }
  const call = at.parent
  if (!(ts.isCallExpression(call) || ts.isNewExpression(call))) return
  const name = ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : call.expression.getText()
  return senders.test(name) || ts.isObjectLiteralExpression(at) ? name : undefined
}
/** The lines of _routes.server.ts. */
export function cspText(csp, variables, quote, clerk) {
  const names = new Set(Object.keys(csp))
  if (variables.length) names.add('connect-src').add('img-src')
  if (!names.size) return ''
  const own = (name) => (variables.length && /^(connect|img)-src$/.test(name) ? [`...originsOf(${name === 'connect-src' ? 'true' : 'false'})`] : [])
  const instance = (name) => (clerk && /^(script|connect)-src$/.test(name) ? ['...clerk'] : [])
  const lines = [...names].map((name) => `'${name}': [${[...(csp[name] ?? []).map(quote), ...instance(name), ...own(name)].join(', ')}]`)
  const head = !variables.length
    ? ''
    : `/** The services whose address is in a variable. */
const originsOf = (sockets: boolean) =>
  [${variables.map((name) => 'process.env.' + name).join(', ')}].flatMap((text) => {
    if (!text || !URL.canParse(text)) return []
    const { origin } = new URL(text)
    return /^https?:/.test(origin) ? [origin, ...(sockets ? [origin.replace(/^http/, 'ws')] : [])] : []
  })
`
  const host = clerk ? `/** The key of Clerk has the address of its instance. */
const clerk = (process.env.PUBLIC_CLERK_PUBLISHABLE_KEY ?? '').split('_').slice(2).map((text) => 'https://' + atob(text).replace(/\\$$/, ''))
` : ''
  return head + host + 'export const csp = { ' + lines.join(', ') + ' }\n'
}
