// Buttons that send the page to another network: what the react-share package gives. The drawings are in `share-icons.ts`.
import { type ButtonHTMLAttributes, Children, createElement, type CSSProperties, isValidElement, type MouseEvent, type ReactElement, type ReactNode, type Ref } from 'react'
import type { Any } from './hook-parts.js'

export * from './share-icons.js'

export type WindowPosition = 'windowCenter' | 'screenCenter'
export interface ShareWindowOptions {
  width?: number | undefined
  height?: number | undefined
  position?: WindowPosition | undefined
  /** A tab, and not a small window. */
  newTab?: boolean | undefined
  onClose?: ((opened: Window | null) => void) | undefined
}
export function openShareWindow(url: string, { height = 400, newTab = false, onClose, position = 'windowCenter', width = 550 }: ShareWindowOptions = {}): Window | null {
  const place = position === 'windowCenter' ? { left: outerWidth / 2 + screenX - width / 2, top: outerHeight / 2 + screenY - height / 2 } : { left: (screen.width - width) / 2, top: (screen.height - height) / 2 }
  const look = { height, width, location: 'no', toolbar: 'no', status: 'no', directories: 'no', menubar: 'no', scrollbars: 'yes', resizable: 'no', centerscreen: 'yes', chrome: 'yes', ...place }
  const opened = newTab
    ? open(url, '_blank')
    : open(
        url,
        '',
        Object.entries(look)
          .map((entry) => entry.join('='))
          .join(', '),
      )
  if (onClose) {
    const timer = setInterval(() => {
      if (opened && !opened.closed) return
      clearInterval(timer)
      onClose(opened)
    }, 1000)
  }
  return opened
}

function need(value: unknown, name: string): void {
  if (!value) throw Object.assign(new Error(name), { name: 'AssertionError' })
}
function query(values: Record<string, unknown>): string {
  const parts = Object.entries(values)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`)
  return parts.length ? `?${parts.join('&')}` : ''
}
const joined = (text: string | undefined, separator: string | undefined, url: string) => (text ? text + (separator || ' ') + url : url)

export interface ShareButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'title' | 'children'> {
  url: string
  children?: ReactNode
  /** Runs before the window opens; the window waits for its promise. */
  beforeOnClick?: (() => Promise<void> | void) | undefined
  onClick?: ((event: MouseEvent<HTMLButtonElement>, link: string) => void) | undefined
  onShareWindowOpen?: ((opened: Window | null) => void) | undefined
  onShareWindowClose?: ((opened: Window | null) => void) | undefined
  openShareDialogOnClick?: boolean | undefined
  openInNewTab?: boolean | undefined
  disabledStyle?: CSSProperties | undefined
  /** The `title` of the HTML button. */
  htmlTitle?: string | undefined
  resetButtonStyle?: boolean | undefined
  windowWidth?: number | undefined
  windowHeight?: number | undefined
  windowPosition?: WindowPosition | undefined
  ref?: Ref<HTMLButtonElement> | undefined
}
type MobileBehavior = 'web' | 'app' | 'auto'

function radiusOf(children: ReactNode): string | number | undefined {
  const all = Children.toArray(children)
  const [child] = all
  if (all.length !== 1 || !isValidElement<{ round?: boolean; borderRadius?: number }>(child)) return undefined
  return child.props.round ? '50%' : (child.props.borderRadius ?? 0)
}
const hasText = (children: ReactNode): boolean => Children.toArray(children).some((child) => (typeof child === 'string' ? child.trim() !== '' : typeof child === 'number' || (isValidElement<{ children?: ReactNode }>(child) && hasText(child.props.children))))
function lookOf(children: ReactNode, reset: boolean, off: boolean, style: CSSProperties | undefined, disabledStyle: CSSProperties): CSSProperties {
  return { ...(reset && { backgroundColor: 'transparent', border: 'none', padding: 0, display: 'inline-flex', borderRadius: radiusOf(children), outlineOffset: 2, font: 'inherit', color: 'inherit', cursor: 'pointer' }), ...style, ...(off && disabledStyle) }
}
const classes = (name: string, off: boolean, className: string | undefined) => [`react-share__${name}`, off && `react-share__${name}--disabled disabled`, className].filter(Boolean).join(' ')

function isPhone(): boolean {
  const { userAgentData, userAgent, maxTouchPoints, platform } = navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  return userAgentData?.mobile ?? (/Android|iPhone|iPad|iPod|IEMobile|Opera Mini/i.test(userAgent) || (maxTouchPoints > 1 && /Mac/i.test(platform)))
}

interface Network<O> {
  /** What the button says when it has no text. */
  label: string
  link: (url: string, options: O) => string
  /** The names of the options that go to `link`. */
  options: readonly string[]
  size?: readonly [width: number, height: number]
  screen?: boolean
  /** The address that opens the app in a phone. */
  app?: (url: string, options: O) => string
  /** Goes to the address, without a window. */
  go?: boolean
}
type Shared<O> = ShareButtonProps & O & { mobileBehavior?: MobileBehavior | undefined }
const button =
  <O extends object>({ label, link, options, size: [width, height] = [550, 400], screen, app, go }: Network<O>) =>
  ({ 'aria-label': ariaLabel, beforeOnClick, children, className, disabled = false, disabledStyle = { opacity: 0.6 }, htmlTitle, mobileBehavior, onClick, onShareWindowClose, onShareWindowOpen, openInNewTab = false, openShareDialogOnClick = !go, resetButtonStyle = true, style, type = 'button', url = '', windowHeight = height, windowPosition = screen ? 'screenCenter' : 'windowCenter', windowWidth = width, ...props }: Shared<O>): ReactElement => {
    const rest: Record<string, Any> = { ...props }
    // `title` was the name of the text before version 6.
    const { title } = rest
    const own: Record<string, Any> = { title }
    for (const name of [...options, 'title']) {
      if (rest[name] !== undefined) own[name] = rest[name]
      delete rest[name]
    }
    const click = async (event: MouseEvent<HTMLButtonElement>) => {
      if (disabled) return
      const inApp = Boolean(app) && (mobileBehavior === 'app' || (mobileBehavior === 'auto' && isPhone()))
      const address = (inApp && app ? app : link)(url, own as O)
      event.preventDefault()
      const wait = beforeOnClick?.()
      const popup = openShareDialogOnClick && !inApp
      const look: ShareWindowOptions = { width: windowWidth, height: windowHeight, position: windowPosition, newTab: openInNewTab, onClose: onShareWindowClose }
      if (wait) {
        const opened = popup ? openShareWindow('about:blank', look) : null
        try {
          await wait
        } catch {
          opened?.close()
          return
        }
        if (opened && !opened.closed) opened.location.replace(address)
        if (popup) onShareWindowOpen?.(opened)
      } else if (popup) {
        const opened = openShareWindow(address, look)
        onShareWindowOpen?.(opened)
      }
      if (openShareDialogOnClick && inApp) location.href = address
      onClick?.(event, address)
      if (go) location.href = address
    }
    const look = {
      ...rest,
      type,
      disabled,
      title: htmlTitle,
      'aria-label': ariaLabel || (!rest['aria-labelledby'] && !hasText(children) ? label : undefined),
      className: classes('ShareButton', disabled, className),
      style: lookOf(children, resetButtonStyle, disabled, style, disabledStyle),
      onClick: (event: MouseEvent<HTMLButtonElement>) => void click(event),
    }
    // biome-ignore lint/a11y/useButtonType: the type is in `look`.
    return createElement('button', look, children)
  }

/** `title` is the name that `text`, `message` and `shareTitle` had before version 6. */
interface Old {
  title?: string | undefined
}
interface Text extends Old {
  text?: string | undefined
}
interface Titled extends Old {
  shareTitle?: string | undefined
}
interface Message extends Old {
  message?: string | undefined
  separator?: string | undefined
}
const named = ({ shareTitle, title }: Titled) => shareTitle ?? title
const wide = [660, 460] as const

export function buildBlueskyShareUrl(url: string, { text, title, separator }: Text & { separator?: string | undefined } = {}): string {
  need(url, 'bluesky.url')
  return `https://bsky.app/intent/compose${query({ text: joined(text ?? title, separator, url) })}`
}
export const BlueskyShareButton = /* @__PURE__ */ button({ label: 'Share on Bluesky', link: buildBlueskyShareUrl, options: ['separator', 'text'], size: wide })

export interface EmailOptions {
  subject?: string | undefined
  body?: string | undefined
  separator?: string | undefined
  to?: string | string[] | undefined
}
export function buildEmailShareUrl(url: string, { subject, body, separator, to }: EmailOptions = {}): string {
  const people = [to ?? []].flat().filter(Boolean)
  return `mailto:${people.map((address) => encodeURIComponent(address).replaceAll('%40', '@')).join(',')}${query({ subject, body: joined(body, separator || '\n', url) })}`
}
export const EmailShareButton = /* @__PURE__ */ button({ label: 'Share by email', link: buildEmailShareUrl, options: ['subject', 'body', 'separator', 'to'], go: true })

export function buildFacebookShareUrl(url: string, { hashtag }: { hashtag?: string | undefined } = {}): string {
  need(url, 'facebook.url')
  return `https://www.facebook.com/sharer/sharer.php${query({ u: url, hashtag })}`
}
export const FacebookShareButton = /* @__PURE__ */ button({ label: 'Share on Facebook', link: buildFacebookShareUrl, options: ['hashtag'] })

export interface MessengerOptions {
  appId: string
  redirectUri?: string | undefined
  to?: string | undefined
}
const messenger = (url: string, { appId, redirectUri, to }: MessengerOptions) => query({ link: url, redirect_uri: redirectUri || url, app_id: appId, to })
export const buildFacebookMessengerShareUrl = (url: string, options: MessengerOptions): string => `https://www.facebook.com/dialog/send${messenger(url, options)}`
export const FacebookMessengerShareButton = /* @__PURE__ */ button({ label: 'Share in Messenger', link: buildFacebookMessengerShareUrl, app: (url, options) => `fb-messenger://share${messenger(url, options)}`, options: ['appId', 'redirectUri', 'to'], size: [1000, 820] })

export function buildFarcasterShareUrl(url: string, { channelKey, parentCastHash, text }: { channelKey?: string | undefined; parentCastHash?: string | undefined; text?: string | undefined } = {}): string {
  need(url, 'farcaster.url')
  return `https://farcaster.xyz/~/compose${query({ text, 'embeds[]': url, channelKey, parentCastHash }).replace('embeds%5B%5D=', 'embeds[]=')}`
}
export const FarcasterShareButton = /* @__PURE__ */ button({ label: 'Share on Farcaster', link: buildFarcasterShareUrl, options: ['channelKey', 'parentCastHash', 'text'], size: wide })

export function buildGabShareUrl(url: string, { text, title }: Text = {}): string {
  need(url, 'gab.url')
  return `https://gab.com/compose${query({ url, text: text ?? title })}`
}
export const GabShareButton = /* @__PURE__ */ button({ label: 'Share on Gab', link: buildGabShareUrl, options: ['text'], size: [660, 640] })

export function buildHatenaShareUrl(url: string, options: Titled = {}): string {
  need(url, 'hatena.url')
  return `http://b.hatena.ne.jp/add?mode=confirm&url=${url}&title=${named(options)}`
}
export const HatenaShareButton = /* @__PURE__ */ button({ label: 'Share on Hatena', link: buildHatenaShareUrl, options: ['shareTitle'], size: wide })

interface Described extends Titled {
  description?: string | undefined
}
export function buildInstapaperShareUrl(url: string, options: Described = {}): string {
  need(url, 'instapaper.url')
  return `http://www.instapaper.com/hello2${query({ url, title: named(options), description: options.description })}`
}
export const InstapaperShareButton = /* @__PURE__ */ button({ label: 'Save to Instapaper', link: buildInstapaperShareUrl, options: ['shareTitle', 'description'], size: [500, 500] })

export function buildLineShareUrl(url: string, { text, title }: Text = {}): string {
  need(url, 'line.url')
  return `https://social-plugins.line.me/lineit/share${query({ url, text: text ?? title })}`
}
export const LineShareButton = /* @__PURE__ */ button({ label: 'Share on Line', link: buildLineShareUrl, options: ['text'], size: [500, 500] })

export function buildLinkedinShareUrl(url: string, { title, summary, source }: Old & { summary?: string | undefined; source?: string | undefined } = {}): string {
  need(url, 'linkedin.url')
  return `https://linkedin.com/shareArticle${query({ url, mini: 'true', title, summary, source })}`
}
export const LinkedinShareButton = /* @__PURE__ */ button({ label: 'Share on LinkedIn', link: buildLinkedinShareUrl, options: ['summary', 'source'], size: [750, 600] })

export function buildLivejournalShareUrl(url: string, options: Described = {}): string {
  need(url, 'livejournal.url')
  return `https://www.livejournal.com/update.bml${query({ subject: named(options), event: options.description })}`
}
export const LivejournalShareButton = /* @__PURE__ */ button({ label: 'Share on LiveJournal', link: buildLivejournalShareUrl, options: ['shareTitle', 'description'], size: wide })

export function buildMailruShareUrl(url: string, options: Described & { imageUrl?: string | undefined } = {}): string {
  need(url, 'mailru.url')
  return `https://connect.mail.ru/share${query({ url, title: named(options), description: options.description, image_url: options.imageUrl })}`
}
export const MailruShareButton = /* @__PURE__ */ button({ label: 'Share on Mail.ru', link: buildMailruShareUrl, options: ['shareTitle', 'description', 'imageUrl'], size: wide })

export function buildOKShareUrl(url: string, options: Described & { image?: string | undefined } = {}): string {
  need(url, 'ok.url')
  return `https://connect.ok.ru/offer${query({ url, title: named(options), description: options.description, imageUrl: options.image })}`
}
export const OKShareButton = /* @__PURE__ */ button({ label: 'Share on OK', link: buildOKShareUrl, options: ['shareTitle', 'description', 'image'], size: [588, 480], screen: true })

export function buildPinterestShareUrl(url: string, { media, description, pinId }: { media?: string | undefined; description?: string | undefined; pinId?: string | undefined } = {}): string {
  if (pinId) return `https://pinterest.com/pin/${pinId}/repin/x/`
  need(url, 'pinterest.url')
  need(media, 'pinterest.media')
  return `https://pinterest.com/pin/create/button/${query({ url, media, description })}`
}
export const PinterestShareButton = /* @__PURE__ */ button({ label: 'Pin on Pinterest', link: buildPinterestShareUrl, options: ['media', 'description', 'pinId'], size: [1000, 730] })

export function buildRedditShareUrl(url: string, options: Titled = {}): string {
  need(url, 'reddit.url')
  return `https://www.reddit.com/submit${query({ url, title: named(options) })}`
}
export const RedditShareButton = /* @__PURE__ */ button({ label: 'Share on Reddit', link: buildRedditShareUrl, options: ['shareTitle'], size: wide })

export function buildTelegramShareUrl(url: string, { text, title }: Text = {}): string {
  need(url, 'telegram.url')
  return `https://t.me/share/url${query({ url, text: text ?? title })}`
}
export const TelegramShareButton = /* @__PURE__ */ button({ label: 'Share on Telegram', link: buildTelegramShareUrl, app: (url, { text, title }: Text) => `tg://msg_url${query({ url, text: text ?? title })}`, options: ['text'] })

export function buildThreadsShareUrl(url: string, { text, title }: Text = {}): string {
  need(url, 'threads.url')
  return `https://www.threads.com/intent/post${query({ url, text: text ?? title })}`
}
export const ThreadsShareButton = /* @__PURE__ */ button({ label: 'Share on Threads', link: buildThreadsShareUrl, options: ['text', 'hashtags', 'related', 'via'], size: [550, 600] })

export interface TumblrOptions extends Old {
  postTitle?: string | undefined
  caption?: string | undefined
  content?: string | undefined
  posttype?: 'link' | 'text' | 'quote' | 'photo' | 'chat' | 'video' | (string & Record<never, never>) | undefined
}
export function buildTumblrShareUrl(url: string, { postTitle, title, caption, tags, posttype, content }: TumblrOptions & { tags?: string | undefined } = {}): string {
  need(url, 'tumblr.url')
  return `https://www.tumblr.com/widgets/share/tool${query({ canonicalUrl: url, title: postTitle ?? title, caption, tags, posttype, content })}`
}
export const TumblrShareButton = /* @__PURE__ */ button({
  label: 'Share on Tumblr',
  link: (url, { tags = [], posttype, ...options }: TumblrOptions & { tags?: string[] | undefined }) => buildTumblrShareUrl(url, { ...options, tags: tags.join(','), posttype: posttype || 'link' }),
  options: ['postTitle', 'caption', 'content', 'posttype', 'tags'],
  size: wide,
})

export interface XOptions extends Text {
  via?: string | undefined
  hashtags?: string[] | undefined
  related?: string[] | undefined
}
export function buildXShareUrl(url: string | undefined, { text, title, via, hashtags = [], related = [] }: XOptions = {}): string {
  const words = text ?? title
  need(url || words, 'x.url or x.text')
  need(Array.isArray(hashtags), 'x.hashtags is not an array')
  need(Array.isArray(related), 'x.related is not an array')
  return `https://x.com/intent/post${query({ url: url || undefined, text: words, via, hashtags: hashtags.join(',') || undefined, related: related.join(',') || undefined })}`
}
export const XShareButton: (props: Omit<Shared<XOptions>, 'url'> & { url?: string | undefined }) => ReactElement = /* @__PURE__ */ button<XOptions>({ label: 'Share on X', link: buildXShareUrl, options: ['text', 'via', 'hashtags', 'related'] }) as never
/** The name before version 6. */
export { XShareButton as TwitterShareButton }

export function buildViberShareUrl(url: string, { message, title, separator }: Message = {}): string {
  need(url, 'viber.url')
  return `viber://forward${query({ text: joined(message ?? title, separator, url) })}`
}
export const ViberShareButton = /* @__PURE__ */ button({ label: 'Share on Viber', link: buildViberShareUrl, app: buildViberShareUrl, options: ['message', 'separator'], size: wide })

export function buildVKShareUrl(url: string, options: Titled & { image?: string | undefined; noParse?: boolean | undefined; noVkLinks?: boolean | undefined } = {}): string {
  need(url, 'vk.url')
  return `https://vk.com/share.php${query({ url, title: named(options), image: options.image, noparse: options.noParse ? 1 : 0, no_vk_links: options.noVkLinks ? 1 : 0 })}`
}
export const VKShareButton = /* @__PURE__ */ button({ label: 'Share on VK', link: buildVKShareUrl, options: ['shareTitle', 'image', 'noParse', 'noVkLinks'], size: wide })

export function buildWeiboShareUrl(url: string, options: Titled & { image?: string | undefined } = {}): string {
  need(url, 'weibo.url')
  return `http://service.weibo.com/share/share.php${query({ url, title: named(options), pic: options.image })}`
}
export const WeiboShareButton = /* @__PURE__ */ button({ label: 'Share on Weibo', link: buildWeiboShareUrl, options: ['shareTitle', 'image'], size: [660, 550], screen: true })

export interface WhatsappOptions extends Message {
  /** With the code of the country. */
  phone?: string | undefined
}
const whatsapp = (url: string, { message, title, phone, separator }: WhatsappOptions) => {
  need(url, 'whatsapp.url')
  return query({ phone: phone?.replace(/\D/g, '') || undefined, text: joined(message ?? title, separator, url) })
}
export const buildWhatsappShareUrl = (url: string, options: WhatsappOptions = {}): string => `https://api.whatsapp.com/send${whatsapp(url, options)}`
export const WhatsappShareButton = /* @__PURE__ */ button({ label: 'Share on WhatsApp', link: buildWhatsappShareUrl, app: (url, options: WhatsappOptions) => `whatsapp://send${whatsapp(url, options)}`, options: ['message', 'phone', 'separator'] })

export interface NativeShareData {
  title?: string | undefined
  text?: string | undefined
  url?: string | undefined
  files?: File[] | undefined
}
function nativeData({ title, text, url, files }: NativeShareData): ShareData {
  return { ...(title && { title }), ...(text && { text }), ...(url && { url }), ...(files?.length && { files }) }
}
/** The browser can open the window of the system to share this. */
export function canNativeShare(data: NativeShareData = {}): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false
  const own = nativeData(data)
  if (!Object.keys(own).length) return false
  if (typeof navigator.canShare !== 'function') return !own.files
  try {
    return navigator.canShare(own)
  } catch {
    return !own.files
  }
}
export async function shareNative(data: NativeShareData): Promise<void> {
  if (!canNativeShare(data)) throw new Error(data.files?.length ? 'native share with files is not supported' : 'native share is not supported')
  await navigator.share(nativeData(data))
}
export interface NativeShareButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'>, NativeShareData, Pick<ShareButtonProps, 'beforeOnClick' | 'disabledStyle' | 'htmlTitle' | 'resetButtonStyle' | 'ref'> {}
export function NativeShareButton({ 'aria-label': ariaLabel, beforeOnClick, children, className, disabled = false, disabledStyle = { opacity: 0.6 }, files, htmlTitle, onClick, resetButtonStyle = true, style, text, title, type = 'button', url, ...rest }: NativeShareButtonProps): ReactElement {
  const data = { files, text, title, url }
  const off = disabled || !canNativeShare(data)
  const click = async (event: MouseEvent<HTMLButtonElement>) => {
    await beforeOnClick?.()
    onClick?.(event)
    if (event.defaultPrevented) return
    try {
      await shareNative(data)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) throw error
    }
  }
  const look = {
    ...rest,
    type,
    disabled: off,
    title: htmlTitle,
    'aria-label': ariaLabel || (!rest['aria-labelledby'] && !hasText(children) ? 'Share' : undefined),
    className: classes('NativeShareButton', off, className),
    style: lookOf(children, resetButtonStyle, off, { ...(resetButtonStyle && off && { cursor: 'not-allowed' }), ...style }, disabledStyle),
    onClick: (event: MouseEvent<HTMLButtonElement>) => void click(event),
  }
  // biome-ignore lint/a11y/useButtonType: the type is in `look`.
  return createElement('button', look, children)
}
