// NextAuth (Auth.js 4 and 5) → @tessurix/runtime/auth and @tessurix/react/session.
import { ts, walk } from './next-source.mjs'

const quote = (text) => "'" + text.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "'"
const isFunction = (node) => !!node && (ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isMethodDeclaration(node))
const unwrap = (node) => (node && (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) ? unwrap(node.expression) : node)
const configTypes = /^(NextAuthConfig|NextAuthOptions|AuthOptions)$/
const known = { google: 'google', github: 'github', gitlab: 'gitlab', discord: 'discord', 'microsoft-entra-id': 'microsoft', 'azure-ad': 'microsoft', credentials: 'credentials' }
for (const id of 'apple asgardeo atlassian auth0 authentik battlenet beyondidentity bitbucket box cognito coinbase concept2 descope dribbble dropbox eventbrite eveonline facebook faceit figma foursquare freshbooks frontegg fusionauth hubspot huggingface kakao keycloak kinde line linkedin logto mailchimp mailru mastodon mattermost medium naver netlify nextcloud notion okta onelogin osu passkey patreon pinterest pipedrive reddit roblox salesforce simplelogin slack spotify strava threads tiktok todoist trakt twitch twitter vipps vk webex wechat wikimedia wordpress workos yandex zitadel zoho zoom'.split(' '))
  known[id] = id
Object.assign(known, {
  '42-school': 'fortyTwo', 'azure-ad-b2c': 'azureAdB2C', 'bankid-no': 'bankidNo', 'boxyhq-saml': 'boxyhqSaml', 'click-up': 'clickup',
  'duende-identity-server6': 'duendeIdentityServer', 'identity-server4': 'identityServer4', 'ory-hydra': 'oryHydra', 'ping-id': 'pingId', 'united-effects': 'unitedEffects', webauthn: 'passkey',
})
/** Services that deliver the link. The last two use the package nodemailer. */
const mails = { resend: 'Resend', sendgrid: 'SendGrid', postmark: 'Postmark', mailgun: 'Mailgun', forwardemail: 'Forward Email', loops: 'Loops', nodemailer: 'E-mail', email: 'E-mail' }
/** What signIn() of next-auth/webauthn does in each call. undefined: only the running page knows. */
const deviceCall = (node) => {
  if (!ts.isStringLiteralLike(node.arguments[0] ?? node) || !/^(passkey|webauthn)$/.test(node.arguments[0].text)) return 'signIn'
  const object = unwrap(node.arguments[1])
  if (!object) return 'signInWithPasskey'
  const action = ts.isObjectLiteralExpression(object) ? object.properties.find((prop) => prop.name?.getText() === 'action') : object
  if (!action) return 'signInWithPasskey'
  const value = ts.isPropertyAssignment(action) ? unwrap(action.initializer) : undefined
  return value && ts.isStringLiteralLike(value) ? (value.text === 'register' ? 'createPasskey' : 'signInWithPasskey') : undefined
}
const types = { NextAuthConfig: 'AuthConfig', NextAuthOptions: 'AuthConfig', AuthOptions: 'AuthConfig', Session: 'Session', User: 'AuthUser', Account: 'Account', Profile: 'Profile', JWT: 'AuthToken' }
const isAuth = (spec) => /^next-auth(\/|$)/.test(spec) || spec === '@auth/core/types' || spec === '@auth/core/jwt'

/** Local names of what a file takes from next-auth: name in the file -> [address, name there]. */
function namesOf(file) {
  const names = new Map()
  for (const { node, spec } of file.imports) {
    const clause = isAuth(spec) && ts.isImportDeclaration(node) && node.importClause
    if (!clause) continue
    if (clause.name) names.set(clause.name.text, [spec, 'default'])
    if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) for (const el of clause.namedBindings.elements) names.set(el.name.text, [spec, (el.propertyName ?? el.name).text])
  }
  return names
}
const isNextAuth = (node, names) => ts.isCallExpression(node) && ts.isIdentifier(node.expression) && names.get(node.expression.text)?.join() === 'next-auth,default'
const each = (file, run) => {
  for (const node of file.source.statements) if (ts.isVariableStatement(node)) for (const item of node.declarationList.declarations) run(item, node)
}

/**
 * Where the project keeps NextAuth. results: names that each file takes from NextAuth(), by file.
 * options: the file and the name of authOptions, of version 4. guard: the middleware asks for `auth`.
 */
export function readAuth(project) {
  const results = new Map()
  let options
  for (const file of project.files.values()) {
    const names = namesOf(file)
    each(file, (item) => {
      const value = unwrap(item.initializer)
      if (value && isNextAuth(value, names) && ts.isObjectBindingPattern(item.name)) {
        const own = results.get(file) ?? new Map()
        for (const el of item.name.elements) if (ts.isIdentifier(el.name)) own.set(el.name.text, (el.propertyName ?? el.name).getText())
        results.set(file, own)
      }
      const type = item.type?.getText() ?? (item.initializer && ts.isSatisfiesExpression(item.initializer) ? item.initializer.type.getText() : '')
      if (/^(NextAuthOptions|AuthOptions)$/.test(type) && ts.isIdentifier(item.name) && file.exports.has(item.name.text)) options = { file, name: item.name.text }
    })
  }
  if (options) options.route = project.routes.some((route) => route.file === options.file)
  const auth = { results, options, guard: false }
  const first = project.middleware
  if (first) {
    const own = authNames(auth, first)
    for (const node of first.source.statements) if (guards(node, own, auth, first)) auth.guard = true
  }
  return auth
}
/** Names of a file that are the `auth` of NextAuth(), or another of its results. */
function authNames(auth, file) {
  const names = new Map(auth.results.get(file))
  for (const { node, file: other } of file.imports) {
    const from = other && auth.results.get(other)
    const list = from && ts.isImportDeclaration(node) && node.importClause?.namedBindings
    if (list && ts.isNamedImports(list)) for (const el of list.elements) if (from.has((el.propertyName ?? el.name).text)) names.set(el.name.text, from.get((el.propertyName ?? el.name).text))
  }
  return names
}
/** A statement of the middleware that only passes `auth` on. */
function guards(node, names, auth, file) {
  const isMiddleware = (name) => /^(middleware|proxy|default)$/.test(name)
  if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
    const from = node.moduleSpecifier ? auth.results.get(file.imports.find((item) => item.node === node)?.file) : names
    return node.exportClause.elements.some((el) => isMiddleware(el.name.text) && from?.get((el.propertyName ?? el.name).text) === 'auth')
  }
  if (ts.isExportAssignment(node)) return ts.isIdentifier(node.expression) && names.get(node.expression.text) === 'auth'
  if (!ts.isVariableStatement(node)) return false
  const [item] = node.declarationList.declarations
  return ts.isIdentifier(item.name) && isMiddleware(item.name.text) && !!item.initializer && ts.isIdentifier(item.initializer) && names.get(item.initializer.text) === 'auth'
}

/** Lines of an import of next-auth or of an adapter. undefined: it is not one of them. */
export function authImports({ item: { node, spec }, server, report }) {
  if (/^@auth\/.+-adapter$/.test(spec)) {
    report(node, 'conferir', 'O adaptador ' + spec + ' segue o mesmo contrato, mas não foi testado com o Tessurix.')
    return [node.getText()]
  }
  if (!isAuth(spec)) return
  const list = node.importClause.namedBindings
  const named = list && ts.isNamedImports(list) ? [...list.elements] : []
  const as = (el, name) => (name === el.name.text ? name : name + ' as ' + el.name.text)
  if (spec === 'next-auth/react') {
    const kept = []
    for (const el of named) {
      const name = (el.propertyName ?? el.name).text
      if (/^(SessionProvider|signIn|signOut|useSession)$/.test(name)) kept.push(as(el, name))
      else if (name === 'getSession') kept.push(as(el, 'refreshSession'))
      else report(node, 'autenticação', name + ' de next-auth/react sem equivalente direto.')
    }
    if (named.some((el) => (el.propertyName ?? el.name).text === 'getSession')) report(node, 'autenticação', 'refreshSession() lê a sessão de novo, mas não a devolve. Use useSession().')
    // authRules() takes the provider from the pages of the server.
    const lines = server ? kept.filter((name) => !name.startsWith('SessionProvider')) : kept
    return lines.length ? [`import { ${lines.join(', ')} } from '@tessurix/react/session'`] : []
  }
  if (spec === 'next-auth/webauthn') {
    const used = new Set()
    for (const el of named) {
      if ((el.propertyName ?? el.name).text !== 'signIn') continue
      walk(node.getSourceFile(), (call) => {
        if (ts.isCallExpression(call) && ts.isIdentifier(call.expression) && call.expression.text === el.name.text) used.add(deviceCall(call) ?? as(el, 'signIn'))
      })
    }
    return used.size ? [`import { ${[...used].sort().join(', ')} } from '@tessurix/react/session'`] : []
  }
  if (spec.startsWith('next-auth/providers/')) return []
  if (spec === 'next-auth/middleware') {
    report(node, 'autenticação', 'withAuth não existe. Escreva a regra em callbacks.authorized e exporte middleware de createAuth() em _middleware.server.ts.')
    return []
  }
  const used = []
  for (const el of named) {
    const name = (el.propertyName ?? el.name).text
    // authRules() writes the new name where the type is used.
    if (types[name]) used.push('type ' + (el.propertyName ? as(el, types[name]) : types[name]))
    else if (name === 'AuthError') used.push((node.importClause.isTypeOnly || el.isTypeOnly ? 'type ' : '') + as(el, name))
    else if (!/^(getServerSession|DefaultSession|DefaultUser|CredentialsSignin)$/.test(name)) report(node, 'autenticação', name + ' de ' + spec + ' sem equivalente direto.')
  }
  return used.length ? [`import { ${used.join(', ')} } from '@tessurix/runtime/auth'`] : []
}

/** Takes an item out of a list or object, with its comma. */
function dropItem(file, edit, item) {
  let end = item.end
  while (/\s/.test(file.text[end] ?? '')) end++
  edit.add(item.getFullStart(), file.text[end] === ',' ? end + 1 : item.end, '')
}
const label = (name) => (/pass|senha|pwd|secret/i.test(name) ? `{ type: 'password' }` : /mail/i.test(name) ? `{ type: 'email' }` : '{}')
/** Names that authorize() reads, when the project did not declare them. */
function fieldsOf(fn) {
  const found = new Set()
  const [param] = fn?.parameters ?? []
  if (param && ts.isObjectBindingPattern(param.name)) for (const el of param.name.elements) found.add((el.propertyName ?? el.name).getText())
  const given = param && ts.isIdentifier(param.name) ? param.name.text : undefined
  walk(fn, (node) => {
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === given) found.add(node.name.text)
    if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && unwrap(node.initializer)?.getText() === given) for (const el of node.name.elements) found.add((el.propertyName ?? el.name).getText())
    // z.object({ email: …, password: … })
    if (ts.isCallExpression(node) && /\.object$/.test(node.expression.getText()) && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) for (const prop of node.arguments[0].properties) if (prop.name) found.add(prop.name.getText())
  })
  return [...found]
}

/** Where a server file uses NextAuth. Returns the statements that are ready and what they need of @tessurix/runtime/server. */
export function authRules({ file, edit, heads, runtime, report, kind, auth, link }) {
  const done = new Set()
  const needs = new Set()
  const names = namesOf(file)
  const results = authNames(auth, file)
  const wanted = new Set() // names of @tessurix/runtime/auth
  const text = (node) => edit.result(node.getStart(), node.end)
  const top = new Set() // names of the file itself, which a provider may not take
  for (const node of file.source.statements) {
    if (ts.isVariableStatement(node)) for (const { name } of node.declarationList.declarations) walk(name, (item) => ts.isIdentifier(item) && top.add(item.text))
    else if (node.name && ts.isIdentifier(node.name)) top.add(node.name.text)
    else if (ts.isImportDeclaration(node) && !isAuth(node.moduleSpecifier.text) && node.importClause) walk(node.importClause, (item) => ts.isIdentifier(item) && top.add(item.text))
  }
  const all = new Set()
  walk(file.source, (node) => ts.isIdentifier(node) && all.add(node.text))
  const fresh = (name) => {
    let free = name
    for (let i = 2; all.has(free); i++) free = name + i
    all.add(free)
    return free
  }
  const drop = (prop, why, type = 'autenticação') => {
    dropItem(file, edit, prop)
    if (why) report(prop, type, why)
  }
  const rename = (prop, name) => (ts.isShorthandPropertyAssignment(prop) ? edit.replace(prop, name + ': ' + prop.name.text) : edit.replace(prop.name, name))

  // ---- providers
  const providerNames = new Map()
  for (const [name, [spec, item]] of names) if (spec.startsWith('next-auth/providers/') && item === 'default') providerNames.set(name, spec.slice('next-auth/providers/'.length))
  /** Returns what goes after the provider: another id or name. */
  function options(id, object) {
    const after = []
    for (const prop of object.properties) {
      const name = prop.name?.getText()
      const value = ts.isPropertyAssignment(prop) ? unwrap(prop.initializer) : undefined
      if (id === 'credentials') {
        if (name === 'credentials') rename(prop, 'fields')
        else if (!/^(id|name|authorize)$/.test(name)) drop(prop, name + ' não existe em credentials().')
      } else if (known[id] === 'passkey') {
        if (name !== 'name') drop(prop, name + ' não existe em passkey(). Ela sempre pede o dedo, o rosto ou o PIN.')
      } else if (name === 'id' || name === 'name') {
        after.push(ts.isShorthandPropertyAssignment(prop) ? name : name + ': ' + text(prop.initializer))
        drop(prop)
      } else if (id === 'twitter' && name === 'version') {
        if (value?.text === '2.0') drop(prop)
        else drop(prop, 'O login do X usa OAuth 2.')
      } else if (id === 'wechat' && name === 'platformType') edit.replace(prop, "platform: '" + (value?.text === 'WebsiteApp' ? 'website' : 'official-account') + "'")
      else if (name === 'allowDangerousEmailAccountLinking') {
        rename(prop, 'linkByVerifiedEmail')
        report(prop, 'conferir', 'linkByVerifiedEmail só liga contas com o e-mail confirmado dos dois lados.')
      } else if (name === 'authorization') {
        const params = value && ts.isObjectLiteralExpression(value) && value.properties.length === 1 && value.properties[0].name.getText() === 'params' && unwrap(value.properties[0].initializer)
        if (params && ts.isObjectLiteralExpression(params)) {
          const scope = params.properties.find((item) => item.name?.getText() === 'scope')
          const rest = params.properties.filter((item) => item !== scope).map((item) => item.getText())
          edit.replace(prop, [scope?.getText(), rest.length && `params: { ${rest.join(', ')} }`].filter(Boolean).join(', '))
        } else drop(prop, 'authorization: use scope e params.')
      } else if (name === 'issuer' && known[id] === 'microsoft') {
        const tenant = value && ts.isStringLiteralLike(value) ? /microsoftonline\.com\/([^/]+)/.exec(value.text)?.[1] : undefined
        if (tenant) edit.replace(prop, 'tenant: ' + quote(tenant))
        else drop(prop, 'issuer: informe o id do diretório em tenant.')
      } else if (name === 'tenantId') rename(prop, 'tenant')
      else if (prop.name && !/^(clientId|clientSecret|profile|issuer)$/.test(name) && !(id === 'workos' && name === 'connection')) drop(prop, name + ' não existe nas opções do provedor.')
    }
    return after
  }
  /** A link by e-mail. */
  function mail(node, id, whole, object) {
    const own = object && ts.isObjectLiteralExpression(object) ? object : undefined
    const find = (name) => own?.properties.find((prop) => prop.name?.getText() === name)
    const valueOf = (name) => {
      const prop = find(name)
      return prop && (ts.isShorthandPropertyAssignment(prop) ? name : ts.isPropertyAssignment(prop) ? text(prop.initializer) : undefined)
    }
    const sender = find('sendVerificationRequest')
    const packaged = /^(nodemailer|email)$/.test(id)
    const kept = packaged ? /^(server|from|maxAge|sendVerificationRequest)$/ : /^(apiKey|from|maxAge|sendVerificationRequest)$/
    for (const prop of own?.properties ?? []) {
      const name = prop.name?.getText()
      if (name && !kept.test(name) && !(id === 'loops' && name === 'transactionalId') && !(id === 'mailgun' && name === 'region')) drop(prop, name + ' não existe no link por e-mail.')
    }
    if (!packaged && !sender) {
      const name = top.has(id) ? fresh(id + 'Login') : id
      wanted.add(name === id ? id : id + ' as ' + name)
      edit.replace(node, name)
      if (id === 'loops' ? !valueOf('transactionalId') : !valueOf('from')) report(node, 'autenticação', id + '() precisa de ' + (id === 'loops' ? 'transactionalId.' : 'from, com o remetente.'))
      if (!own && whole === node) edit.add(node.end, node.end, '({ from: undefined })')
      return
    }
    const name = top.has('emailLink') ? fresh('emailLinkLogin') : 'emailLink'
    wanted.add(name === 'emailLink' ? name : 'emailLink as ' + name)
    const start = [`id: '${id}'`, `name: '${mails[id]}'`, valueOf('maxAge') && 'maxAge: ' + valueOf('maxAge')].filter(Boolean)
    const about = '{ ' + (packaged ? ['server', 'from'] : ['apiKey', 'from']).map((key) => key + ': ' + (valueOf(key) ?? (key === 'apiKey' ? 'process.env.AUTH_' + id.toUpperCase() + '_KEY' : 'undefined'))).join(', ') + ' }'
    const value = sender && (ts.isPropertyAssignment(sender) ? unwrap(sender.initializer) : sender)
    if (!sender) {
      const transport = top.has('createTransport') ? fresh('mailTransport') : 'createTransport'
      if (!heads.some((line) => line.endsWith("from 'nodemailer'"))) heads.push(`import { ${transport === 'createTransport' ? '' : 'createTransport as '}${transport} } from 'nodemailer'`)
      if (!valueOf('from')) report(node, 'autenticação', 'O link por e-mail precisa de from, com o remetente.')
      start.push(`send: async ({ to, url }) => {
        const { host } = new URL(url)
        await ${transport}(${valueOf('server') ?? 'process.env.EMAIL_SERVER'}).sendMail({ to, from: ${valueOf('from') ?? 'process.env.EMAIL_FROM'}, subject: 'Entrar em ' + host, text: 'Abra este endereço para entrar em ' + host + ':\\n' + url })
      }`)
    } else if (isFunction(value) && value.body && value.parameters.length === 1) {
      const [param] = value.parameters
      const lines = []
      let given
      if (ts.isObjectBindingPattern(param.name)) {
        const parts = []
        for (const el of param.name.elements) {
          const key = (el.propertyName ?? el.name).getText()
          if (key === 'identifier') parts.push('to: ' + el.name.getText())
          else if (key === 'provider') lines.push(`const ${el.name.getText()} = ${about}`)
          else if (/^(url|expires)$/.test(key)) parts.push(el.getText())
          else report(el, 'autenticação', key + ' não chega em send(). Ele recebe to, url e expires.')
        }
        given = '{ ' + parts.join(', ') + ' }'
      } else {
        given = fresh('mail')
        lines.push(`const ${param.name.getText()} = { ...${given}, identifier: ${given}.to, provider: ${about} }`)
      }
      const body = text(value.body)
      const block = !lines.length ? body : ts.isBlock(value.body) ? '{\n' + lines.map((line) => '        ' + line).join('\n') + body.slice(1) : `{\n        ${lines.join('\n        ')}\n        return ${body}\n      }`
      const waits = value.modifiers?.some((item) => item.kind === ts.SyntaxKind.AsyncKeyword)
      start.push(`send: ${waits ? 'async ' : ''}(${given}) => ${block}`)
    } else {
      report(sender, 'conferir', 'Confira os tipos do que sendVerificationRequest recebe.')
      start.push(`send: ({ to, url, expires }) => ${ts.isShorthandPropertyAssignment(sender) ? sender.name.text : '(' + text(value) + ')'}({ identifier: to, url, expires, provider: ${about} })`)
    }
    edit.replace(whole, `${name}({\n      ${start.join(',\n      ')},\n    })`)
  }
  const provider = (node, id) => {
    const call = ts.isCallExpression(node.parent) && node.parent.expression === node ? node.parent : undefined
    const whole = call ?? node
    const object = unwrap(call?.arguments[0])
    if (mails[id]) return mail(node, id, whole, object)
    if (!known[id]) {
      report(node, 'autenticação', 'Provedor ' + id + ': use oidc({ id, name, issuer }) ou oauth(), de @tessurix/runtime/auth.')
      const list = whole.parent
      if (ts.isArrayLiteralExpression(list)) drop(whole)
      return
    }
    const base = known[id]
    const name = top.has(base) ? fresh(base + 'Login') : base
    wanted.add(name === base ? base : base + ' as ' + name)
    if (id === 'azure-ad') report(node, 'conferir', 'O endereço de retorno passa a ser /api/auth/callback/microsoft-entra-id. Registre-o no provedor.')
    const after = object && ts.isObjectLiteralExpression(object) ? options(id, object) : []
    // Two of the same kind, each with its own id.
    edit.replace(node, (after.length ? '{ ...' : '') + name)
    if (after.length) edit.add(whole.end, whole.end, ', ' + after.join(', ') + ' }')
    if (base === 'credentials') {
      const fn = object && ts.isObjectLiteralExpression(object) ? object.properties.find((prop) => prop.name?.getText() === 'authorize') : undefined
      if (!object) report(node, 'autenticação', 'credentials() precisa de fields e authorize.')
      else if (!object.properties.some((prop) => prop.name?.getText() === 'credentials')) {
        const fields = fieldsOf(ts.isPropertyAssignment(fn) ? unwrap(fn.initializer) : fn)
        edit.add(object.getStart() + 1, object.getStart() + 1, ` fields: { ${(fields.length ? fields : ['email', 'password']).map((field) => field + ': ' + label(field)).join(', ')} },`)
        report(node, 'conferir', 'Confira fields em credentials(): authorize só recebe os campos dessa lista.')
      }
    } else if (!call) edit.add(node.end, node.end, '()')
  }

  // ---- the options of NextAuth()
  function config(object) {
    for (const prop of object.properties) {
      const name = prop.name?.getText()
      const value = ts.isPropertyAssignment(prop) ? unwrap(prop.initializer) : undefined
      if (name === 'basePath') rename(prop, 'path')
      else if (/^(trustHost|debug|theme|experimental|useSecureCookies)$/.test(name)) drop(prop)
      else if (/^(cookies|jwt|logger|redirectProxyUrl|raw|skipCSRFCheck)$/.test(name)) drop(prop, name + ' não existe em createAuth().')
      else if (name === 'pages' && value && ts.isObjectLiteralExpression(value)) {
        for (const page of value.properties) if (page.name?.getText() === 'signOut') drop(page, 'pages.signOut não existe. Coloque um formulário com signOut() na sua página.')
      } else if (name === 'events' && value && ts.isObjectLiteralExpression(value)) {
        for (const event of value.properties) {
          if (event.name && !/^(signIn|signOut|createUser|linkAccount)$/.test(event.name.getText())) drop(event, 'O evento ' + event.name.getText() + ' não existe.')
          else if (event.name?.getText() === 'signOut') report(event, 'conferir', 'O evento signOut recebe { userId }.')
        }
      } else if (name === 'callbacks' && value && ts.isObjectLiteralExpression(value)) callbacks(value)
    }
  }
  function callbacks(object) {
    for (const prop of object.properties) {
      const name = prop.name?.getText()
      if (name === 'redirect') drop(prop, 'callbacks.redirect não existe. O endereço final é sempre um caminho da aplicação.')
      const fn = isFunction(prop) ? prop : ts.isPropertyAssignment(prop) ? unwrap(prop.initializer) : undefined
      if (name !== 'session' || !isFunction(fn)) continue
      // Both exist in the types of Next.js. Here the strategy says which one arrives.
      const pattern = fn.parameters[0]?.name
      if (!pattern || !ts.isObjectBindingPattern(pattern)) continue
      const own = new Set(pattern.elements.filter((el) => /^(token|user)$/.test((el.propertyName ?? el.name).getText())).map((el) => el.name.getText()))
      walk(fn.body, (node) => {
        if (ts.isIdentifier(node) && own.has(node.text) && ts.isPropertyAccessExpression(node.parent) && node.parent.expression === node && !node.parent.questionDotToken) edit.add(node.end, node.end, '!')
      })
    }
  }
  const settled = new Set()
  const settle = (object) => {
    if (!object || !ts.isObjectLiteralExpression(object) || settled.has(object)) return
    settled.add(object)
    config(object)
  }
  walk(file.source, (node) => {
    if (ts.isIdentifier(node) && providerNames.has(node.text) && !ts.isImportClause(node.parent)) provider(node, providerNames.get(node.text))
    if (isNextAuth(node, names)) {
      const [argument] = node.arguments
      edit.replace(node.expression, 'createAuth')
      wanted.add('createAuth')
      if (isFunction(unwrap(argument))) report(node, 'autenticação', 'createAuth() recebe um objeto, e não uma função.')
      settle(unwrap(argument))
    }
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const type = node.type?.getText() ?? (ts.isSatisfiesExpression(node.initializer) ? node.initializer.type.getText() : '')
      if (configTypes.test(type)) settle(unwrap(node.initializer))
    }
    // Types and errors
    if (ts.isIdentifier(node) && names.has(node.text) && !ts.isImportSpecifier(node.parent)) {
      const [, name] = names.get(node.text)
      if (types[name] && node.text === name && types[name] !== name) edit.replace(node, types[name])
      if (name === 'CredentialsSignin') {
        if (ts.isNewExpression(node.parent)) {
          edit.replace(node.parent, `new AuthError('CredentialsSignin')`)
          wanted.add('AuthError')
        } else report(node, 'autenticação', "Use new AuthError('CredentialsSignin', 'código') no lugar de CredentialsSignin.")
      }
    }
    if (ts.isPropertyAccessExpression(node) && /^process\.env\.(NEXTAUTH|AUTH)_(SECRET|URL)$/.test(node.getText())) {
      if (node.name.text === 'NEXTAUTH_SECRET') {
        edit.replace(node.name, 'AUTH_SECRET')
        report(node, 'conferir', 'NEXTAUTH_SECRET passa a ser AUTH_SECRET, com 32 caracteres ou mais.')
      } else if (/URL$/.test(node.name.text)) report(node, 'conferir', 'O endereço público vai em TESSURIX_ORIGIN.')
    }
    if (ts.isModuleDeclaration(node) && ts.isStringLiteral(node.name) && isAuth(node.name.text)) edit.remove(node)
  })
  // The line that authImports() already wrote.
  const at = heads.findIndex((line) => line.endsWith("from '@tessurix/runtime/auth'"))

  // ---- what NextAuth() returns
  each(file, (item, statement) => {
    const value = unwrap(item.initializer)
    if (!value || !isNextAuth(value, names) || !ts.isObjectBindingPattern(item.name)) return
    for (const el of item.name.elements) {
      const name = (el.propertyName ?? el.name).getText()
      if (name === 'unstable_update') edit.replace(el, 'updateSession: ' + el.name.getText())
    }
    const isGuard = auth.guard && kind !== 'middleware' && [...item.name.elements].some((el) => (el.propertyName ?? el.name).getText() === 'auth')
    if (isGuard) edit.add(item.name.elements.at(-1).end, item.name.elements.at(-1).end, ', middleware')
    // export const { auth: middleware } = NextAuth(config)
    const direct = kind === 'middleware' && item.name.elements.some((el) => (el.propertyName ?? el.name).getText() === 'auth' && /^(middleware|proxy)$/.test(el.name.getText()))
    if (direct) {
      edit.replace(statement, `export default createAuth(${value.arguments.map(text).join(', ')}).middleware`)
      done.add(statement)
    }
  })

  // ---- the middleware
  if (kind === 'middleware')
    for (const node of file.source.statements) {
      // Without a default function the build stops, so no page is left open.
      if (ts.isExportDeclaration(node) && node.moduleSpecifier?.text === 'next-auth/middleware') {
        done.add(node)
        edit.remove(node)
        report(node, 'autenticação', 'next-auth/middleware não existe. Escreva a regra em callbacks.authorized e exporte middleware de createAuth() neste arquivo.')
      } else if (guards(node, results, auth, file)) {
        done.add(node)
        const from = ts.isExportDeclaration(node) && node.moduleSpecifier ? file.imports.find((item) => item.node === node).file : [...auth.results.keys()].find((one) => one !== file)
        if (from) edit.replace(node, `export { middleware as default } from '${link(from)}'`)
        else {
          const source = [...results].find(([, name]) => name === 'auth')[0]
          each(file, (item) => {
            if (item.name.getText().includes(source) && ts.isObjectBindingPattern(item.name)) edit.replace(item.name, '{ middleware }')
          })
          edit.replace(node, 'export default middleware')
        }
      } else if (ts.isExportAssignment(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'auth' && isNextAuth(node.expression.expression, names)) {
        done.add(node)
        edit.replace(node.expression.name, 'middleware')
      }
    }

  // ---- auth((request) => …), where the request brings the session
  walk(file.source, (node) => {
    if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression) || results.get(node.expression.text) !== 'auth') return
    const fn = unwrap(node.arguments[0])
    if (!fn) return
    if (!isFunction(fn) || (kind !== 'middleware' && kind !== 'route')) return report(node, 'autenticação', 'auth() não recebe argumentos. Leia a sessão com await auth().')
    const wrap = kind === 'middleware' ? 'middleware' : 'handler'
    const [request] = fn.parameters
    if (request && !ts.isIdentifier(request.name)) return report(node, 'autenticação', 'auth() não recebe uma função. Leia a sessão com await auth(), dentro de ' + wrap + '().')
    const uses = []
    if (request) walk(fn.body, (use) => {
      if (ts.isPropertyAccessExpression(use) && use.name.text === 'auth' && ts.isIdentifier(use.expression) && use.expression.text === request.name.text) uses.push(use)
    })
    const session = uses.length && ts.isBlock(fn.body) ? fresh('session') : undefined
    for (const use of uses) edit.replace(use, session ?? `(await ${node.expression.text}())`)
    if (session) {
      // As far in as the first line of the function.
      const [first] = fn.body.statements
      const line = first ? file.text.slice(file.text.lastIndexOf('\n', first.getStart()) + 1, first.getStart()) : ''
      edit.add(fn.body.getStart() + 1, fn.body.getStart() + 1, (/^\s*$/.test(line) && first ? '\n' + line : ' ') + `const ${session} = await ${node.expression.text}()` + (/^\s*$/.test(line) && first ? '' : ';'))
    }
    if (!fn.modifiers?.some((item) => item.kind === ts.SyntaxKind.AsyncKeyword)) edit.add(fn.getStart(), fn.getStart(), 'async ')
    edit.replace(node.expression, wrap)
    needs.add(wrap)
    for (let up = node.parent; up; up = up.parent) if (ts.isSourceFile(up.parent)) {
      if (kind === 'middleware' && !ts.isExportAssignment(up)) edit.add(up.getStart(), node.getStart(), 'export default ')
      done.add(up)
      break
    }
  })

  // ---- version 4
  const sessionName = [...names].find(([, [, name]]) => name === 'getServerSession')?.[0]
  const isOptions = (name) => auth.options && (auth.options.file === file ? auth.options.name === name : importsOptions(file, auth) === name)
  if (sessionName)
    walk(file.source, (node) => {
      if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression) || node.expression.text !== sessionName) return
      // In pages/ the request comes first: getServerSession(req, res, authOptions).
      if ([1, 3].includes(node.arguments.length) && isOptions(node.arguments.at(-1).getText()) && !auth.options.route) edit.replace(node, 'auth()')
      else report(node, 'autenticação', 'Crie src/auth.server.ts com createAuth() e use await auth() no lugar de getServerSession().')
    })
  if (auth.options?.file === file && !auth.options.route) {
    edit.add(file.text.length, file.text.length, `\nexport const { handlers, auth } = createAuth(${auth.options.name})\n`)
    wanted.add('createAuth')
  }
  if (kind === 'route') {
    let made
    each(file, (item, statement) => {
      const value = unwrap(item.initializer)
      if (value && isNextAuth(value, names) && ts.isIdentifier(item.name)) made = { name: item.name.text, statement, options: value.arguments[0], value }
    })
    const exported = made && file.source.statements.find((node) => ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause) && node.exportClause.elements.every((el) => (el.propertyName ?? el.name).text === made.name))
    if (exported) {
      const outside = made.options && ts.isIdentifier(made.options) && importsOptions(file, auth) === made.options.text && !auth.options.route
      if (outside) {
        edit.remove(made.statement)
        wanted.delete('createAuth')
      }
      edit.replace(exported, `export const { ${exported.exportClause.elements.map((el) => el.name.text).join(', ')} } = ${outside ? 'handlers' : made.name + '.handlers'}`)
    }
  }

  if (wanted.size) {
    const line = `import { ${[...wanted].sort().join(', ')} } from '@tessurix/runtime/auth'`
    if (at < 0) heads.push(line)
    else heads[at] = line.replace(' }', heads[at].slice(8, heads[at].indexOf(' }')).split(', ').map((name) => name.trim()).filter((name) => !wanted.has(name)).map((name) => ', ' + name).join('') + ' }')
  }
  const wrapper = [...names].find(([, [spec, name]]) => spec === 'next-auth/react' && name === 'SessionProvider')?.[0]
  if (wrapper)
    walk(file.source, (node) => {
      if (!ts.isJsxElement(node) || node.openingElement.tagName.getText() !== wrapper) return
      edit.replace(node.openingElement, '<>')
      edit.replace(node.closingElement, '</>')
      runtime.add('Fragment')
      report(node, 'conferir', 'SessionProvider saiu: as ilhas já compartilham a sessão. Para o primeiro HTML ter o nome, passe session ao SessionProvider dentro da ilha.')
    })
  let rich = false
  if (names.size) walk(file.source, (node) => { if (ts.isIdentifier(node) && node.text === 'nextUrl') rich = true })
  return { done, needs, rich }
}
/** Name with which a file imports authOptions. */
function importsOptions(file, auth) {
  if (!auth.options) return
  for (const { node, file: other } of file.imports) {
    const list = other === auth.options.file && ts.isImportDeclaration(node) && node.importClause?.namedBindings
    if (list && ts.isNamedImports(list)) for (const el of list.elements) if ((el.propertyName ?? el.name).text === auth.options.name) return el.name.text
  }
}
/** authOptions leaves the imports, and what replaces it comes in. */
export const optionsImport = (file, other, auth, kind) => (auth.options?.file === other && !auth.options.route ? (kind === 'route' && namesOf(file).get('NextAuth') ? 'handlers' : 'auth') : undefined)

/** signIn() and useSession() in the browser. */
export function authClient({ file, edit, report }) {
  const names = namesOf(file)
  const from = (name) => /^next-auth\/(react|webauthn)$/.test(names.get(name)?.[0]) && names.get(name)[1]
  const plain = (object) => object && ts.isObjectLiteralExpression(object) ? object.properties : []
  walk(file.source, (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const name = from(node.expression.text)
      if (name === 'signIn' && names.get(node.expression.text)[0] === 'next-auth/webauthn') {
        const way = deviceCall(node)
        if (!way) report(node, 'autenticação', 'Use createPasskey() para registrar e signInWithPasskey() para entrar.')
        else if (way !== 'signIn') {
          edit.replace(node.expression, way)
          edit.add(node.arguments[0].getStart(), node.arguments[1]?.getStart() ?? node.arguments[0].end, '')
          for (const prop of plain(unwrap(node.arguments[1]))) if (prop.name?.getText() === 'action') dropItem(file, edit, prop)
        }
      }
      if (name === 'signIn' || name === 'signOut')
        for (const prop of plain(unwrap(node.arguments[name === 'signIn' ? 1 : 0]))) if (prop.name?.getText() === 'callbackUrl') ts.isShorthandPropertyAssignment(prop) ? edit.replace(prop, 'redirectTo: callbackUrl') : edit.replace(prop.name, 'redirectTo')
      if (name === 'useSession' && node.arguments.length) {
        report(node, 'autenticação', 'useSession() não recebe opções. Proteja a página no servidor.')
        edit.replace(node, node.expression.text + '()')
      }
    }
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && from(node.tagName.getText()) === 'SessionProvider')
      for (const prop of node.attributes.properties) {
        const name = prop.name?.getText()
        if (name === 'basePath') edit.replace(prop.name, 'path')
        else if (/^refetch/.test(name)) edit.remove(prop)
      }
    if (ts.isIdentifier(node) && !ts.isImportSpecifier(node.parent)) {
      const type = names.get(node.text)?.[1]
      if (types[type] && node.text === type && types[type] !== type) edit.replace(node, types[type])
    }
  })
}

const basic = /^(id|name|email|image)$/
/** The types that the project added to next-auth, in the names of Tessurix. undefined: none. */
export function authTypes(sources, report) {
  const lists = { AuthUser: [], SessionUser: [], Session: [], AuthToken: [], Account: [] }
  for (const { source, name } of sources)
    for (const node of source.statements) {
      if (!ts.isModuleDeclaration(node) || !ts.isStringLiteral(node.name) || !isAuth(node.name.text) || !node.body || !ts.isModuleBlock(node.body)) continue
      const outside = new Set()
      for (const item of source.statements) if (ts.isImportDeclaration(item) && !isAuth(item.moduleSpecifier.text) && item.importClause?.namedBindings && ts.isNamedImports(item.importClause.namedBindings)) for (const el of item.importClause.namedBindings.elements) outside.add(el.name.text)
      const add = (list, member) => {
        let foreign
        walk(member, (item) => { if (ts.isTypeReferenceNode(item) && outside.has(item.typeName.getText(source))) foreign = item.typeName.getText(source) })
        if (foreign) report(name, source, member, 'Importe ' + foreign + ' em src/auth-types.d.ts.')
        const line = member.getText(source).replace(/[;,]$/, '')
        if (!lists[list].includes(line)) lists[list].push(line)
      }
      for (const item of node.body.statements) {
        if (!ts.isInterfaceDeclaration(item)) continue
        const to = { User: 'AuthUser', JWT: 'AuthToken', Account: 'Account' }[item.name.text]
        for (const member of item.members) {
          const own = member.name?.getText(source)
          if (to && !(to === 'AuthUser' && basic.test(own))) add(to, member)
          if (item.name.text !== 'Session') continue
          if (own !== 'user') add('Session', member)
          else walk(member.type, (part) => {
            if (ts.isTypeLiteralNode(part) && (part === member.type || part.parent === member.type)) for (const field of part.members) if (!basic.test(field.name?.getText(source))) add('SessionUser', field)
          })
        }
      }
    }
  const parts = Object.entries(lists).filter(([, members]) => members.length)
  if (!parts.length) return
  return `import type {} from '@tessurix/runtime/auth'\n\ndeclare module '@tessurix/runtime/auth' {\n${parts.map(([name, members]) => `  interface ${name} {\n${members.map((line) => '    ' + line + '\n').join('')}  }\n`).join('')}}\n`
}
