// Links by e-mail through the services that Auth.js supports. Each one is only a request, so no package is needed.
import { escape } from './pages.js'
import { type EmailOptions, type EmailProvider, emailLink } from './providers.js'

export interface MailOptions extends Omit<EmailOptions, 'send'> {
  /** Sender, such as 'Loja <ola@loja.example>'. Its domain has to be registered in the service. */
  from: string | undefined
  /** Default: the variable AUTH_<ID>_KEY, such as AUTH_RESEND_KEY. */
  apiKey?: string | undefined
  /** Changes the message. */
  message?: (data: { url: string; host: string }) => { subject: string; text: string; html: string }
}
interface Mail {
  from: string
  to: string
  url: string
  subject: string
  text: string
  html: string
}
const standard: NonNullable<MailOptions['message']> = ({ url, host }) => ({
  subject: 'Entrar em ' + host,
  text: `Abra este endereço para entrar em ${host}:\n${url}\n\nSe você não pediu, ignore esta mensagem.\n`,
  html: `<p>Use o botão para entrar em <strong>${escape(host)}</strong>.</p><p><a href="${escape(url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#111;color:#fff;text-decoration:none">Entrar</a></p><p>Se você não pediu, ignore esta mensagem.</p>`,
})
type Request = { url: string; headers?: Record<string, string>; body: object | URLSearchParams }
function service(id: string, name: string, { from, apiKey, message = standard, ...options }: MailOptions, request: (key: string, mail: Mail) => Request): EmailProvider {
  return emailLink({
    id,
    name,
    ...options,
    async send({ to, url }) {
      const variable = 'AUTH_' + id.toUpperCase() + '_KEY'
      const key = apiKey ?? process.env[variable]
      if (!key) throw Error('Missing ' + variable)
      if (from === undefined) throw Error('Missing the sender: from')
      const { url: address, headers, body } = request(key, { from, to, url, ...message({ url, host: new URL(url).host }) })
      const form = body instanceof URLSearchParams
      const response = await fetch(address, {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: { accept: 'application/json', ...(!form && { 'content-type': 'application/json' }), ...headers },
        body: form ? body : JSON.stringify(body),
      })
      // The answer may repeat the message, which has the link.
      if (!response.ok) throw Error(name + ' answered ' + response.status)
    },
  })
}
const bearer = (key: string) => ({ authorization: 'Bearer ' + key })
const basic = (user: string, password: string) => ({ authorization: 'Basic ' + Buffer.from(user + ':' + password).toString('base64') })
const split = (from: string) => {
  const [, name, email] = /^\s*(.*?)\s*<([^<>]+)>\s*$/.exec(from) ?? [undefined, '', from.trim()]
  return { name: name!.replace(/^"|"$/g, ''), email: email! }
}
export const resend = (options: MailOptions): EmailProvider =>
  service('resend', 'Resend', options, (key, { from, to, subject, text, html }) => ({ url: 'https://api.resend.com/emails', headers: bearer(key), body: { from, to, subject, text, html } }))
export const sendgrid = (options: MailOptions): EmailProvider =>
  service('sendgrid', 'SendGrid', options, (key, { from, to, subject, text, html }) => {
    const { name, email } = split(from)
    return {
      url: 'https://api.sendgrid.com/v3/mail/send',
      headers: bearer(key),
      body: {
        personalizations: [{ to: [{ email: to }] }],
        from: { email, ...(name && { name }) },
        subject,
        content: [
          { type: 'text/plain', value: text },
          { type: 'text/html', value: html },
        ],
      },
    }
  })
export const postmark = (options: MailOptions): EmailProvider =>
  service('postmark', 'Postmark', options, (key, { from, to, subject, text, html }) => ({
    url: 'https://api.postmarkapp.com/email',
    headers: { 'x-postmark-server-token': key },
    body: { From: from, To: to, Subject: subject, TextBody: text, HtmlBody: html, MessageStream: 'outbound' },
  }))
/** region: 'EU' when the account was created there. */
export const mailgun = ({ region = 'US', ...options }: MailOptions & { region?: 'US' | 'EU' }): EmailProvider =>
  service('mailgun', 'Mailgun', options, (key, { from, to, subject, text, html }) => ({
    url: `https://${region === 'EU' ? 'api.eu.mailgun.net' : 'api.mailgun.net'}/v3/${encodeURIComponent(split(from).email.split('@')[1] ?? '')}/messages`,
    headers: basic('api', key),
    body: new URLSearchParams({ from, to, subject, text, html }),
  }))
export const forwardemail = (options: MailOptions): EmailProvider =>
  service('forwardemail', 'Forward Email', options, (key, { from, to, subject, text, html }) => ({ url: 'https://api.forwardemail.net/v1/emails', headers: basic(key, ''), body: { from, to, subject, text, html } }))
/** The message is written in Loops, with the variable url. */
export const loops = ({ transactionalId, ...options }: Omit<MailOptions, 'from' | 'message'> & { transactionalId: string }): EmailProvider =>
  service('loops', 'Loops', { ...options, from: '' }, (key, { to, url }) => ({ url: 'https://app.loops.so/api/v1/transactional', headers: bearer(key), body: { transactionalId, email: to, dataVariables: { url } } }))
