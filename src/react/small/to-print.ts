// Prints a part of the page: the hook of the react-to-print package.
import { type IframeHTMLAttributes, type RefObject, useCallback } from 'react'

type Content = Element | Text | null | undefined
export type UseReactToPrintFn = (content?: (() => Content) | object) => void
export interface UseReactToPrintOptions {
  bodyClass?: string | undefined
  contentRef?: RefObject<Content> | undefined
  /** The name of the file, for who saves it as PDF. */
  documentTitle?: string | (() => string) | undefined
  fonts?: { family: string; source: string; weight?: string; style?: string }[] | undefined
  ignoreGlobalStyles?: boolean | undefined
  nonce?: string | undefined
  onAfterPrint?: (() => void) | undefined
  onBeforePrint?: (() => Promise<void>) | undefined
  onPrintError?: ((where: 'onBeforePrint' | 'print', error: Error) => void) | undefined
  pageStyle?: string | undefined
  preserveAfterPrint?: boolean | undefined
  /** Prints in another way. */
  // biome-ignore lint/suspicious/noExplicitAny: what it answers is not used.
  print?: ((target: HTMLIFrameElement) => Promise<any>) | undefined
  printIframeProps?: Pick<IframeHTMLAttributes<HTMLIFrameElement>, 'allow' | 'referrerPolicy' | 'sandbox'> | undefined
  suppressErrors?: boolean | undefined
  copyShadowRoots?: boolean | undefined
}
const ID = 'printWindow'
/** A list of dependencies always has the same length. */
const names = ['bodyClass', 'contentRef', 'copyShadowRoots', 'documentTitle', 'fonts', 'ignoreGlobalStyles', 'nonce', 'onAfterPrint', 'onBeforePrint', 'onPrintError', 'pageStyle', 'preserveAfterPrint', 'print', 'printIframeProps', 'suppressErrors'] as const
/** Without the title and the address of the browser, and with the colors of the backgrounds. */
const pageCss = '@page{margin:0}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}'
const errorOf = (error: unknown) => (error instanceof Error ? error : new Error('Unknown Error'))
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

function shadows(from: Element, to: Element, warn: (...text: unknown[]) => void) {
  const [all, copies] = [from, to].map((node) => [...node.querySelectorAll('*')]) as [Element[], Element[]]
  if (all.length !== copies.length) return warn('When cloning shadow root content, source and target elements have different size. `onBeforePrint` likely resolved too early.', from, to)
  all.forEach((node, index) => {
    if (!node.shadowRoot) return
    const copy = (copies[index] as Element).attachShadow({ mode: node.shadowRoot.mode })
    copy.innerHTML = node.shadowRoot.innerHTML
    shadows(node.shadowRoot as unknown as Element, copy as unknown as Element, warn)
  })
}
async function print(content: Element | Text, options: UseReactToPrintOptions) {
  const { bodyClass, copyShadowRoots, documentTitle, fonts, ignoreGlobalStyles, nonce, onAfterPrint, onPrintError, pageStyle, preserveAfterPrint, print: ownPrint, printIframeProps, suppressErrors } = options
  const warn = (...text: unknown[]) => void (suppressErrors || console.error(...text))
  const root = document.documentElement
  const frame = Object.assign(document.createElement('iframe'), { width: root.clientWidth + 'px', height: root.clientHeight + 'px', id: ID, srcdoc: '<!DOCTYPE html>' })
  Object.assign(frame.style, { position: 'absolute', top: -root.clientHeight - 100 + 'px', left: -root.clientWidth - 100 + 'px' })
  const { allow, referrerPolicy, sandbox } = printIframeProps ?? {}
  if (allow) frame.allow = allow
  if (referrerPolicy !== undefined) frame.referrerPolicy = referrerPolicy
  if (sandbox !== undefined) frame.setAttribute('sandbox', sandbox)
  const copy = content.cloneNode(true) as Element
  const ready = new Promise((done) => {
    frame.onload = done
  })
  document.body.append(frame)
  await ready
  frame.onload = null
  const page = frame.contentDocument
  const view = frame.contentWindow
  if (!page || !view) return warn('Printing failed because the `contentWindow` of the print iframe did not load.')

  /** The page prints also without the ones that fail. */
  const loads: Promise<unknown>[] = []
  const load = (what: unknown, start: (done: () => void, fail: (error: unknown) => void) => void) =>
    loads.push(new Promise<void>(start as never).catch((error) => warn('"react-to-print" was unable to load a resource but will continue attempting to print the page', what, error)))
  const image = (node: Element, src: string | null) =>
    load(node, (done, fail) => {
      if (!src) return fail('Found an <img> tag with an empty "src" attribute. This prevents pre-loading it.')
      Object.assign(new Image(), { onload: done, onerror: fail, src })
    })
  page.body.append(copy)
  const inside = (node: Element | Text, name: string) => (node instanceof Element || 'querySelectorAll' in node ? [...(node as Element).querySelectorAll(name)] : [])
  if (copyShadowRoots) shadows(content as Element, copy, warn)
  for (const { family, source, ...rest } of fonts ?? []) {
    const font = new FontFace(family, source, rest)
    page.fonts.add(font)
    load(font, (done, fail) => void font.load().then(done, fail))
  }
  const style = (css: string, id?: string) => {
    // Of this document, and with the text at the end: ssr/style-tags.mjs writes its rules when the policy of the page refuses the text.
    const node = document.createElement('style')
    if (id) node.id = id
    if (nonce) node.setAttribute('nonce', nonce)
    page.head.append(node)
    node.textContent = css
  }
  style(pageStyle ?? pageCss)
  if (bodyClass) page.body.classList.add(...bodyClass.split(' '))

  // What a copy of the HTML does not have.
  const canvases = page.querySelectorAll('canvas')
  inside(content, 'canvas').forEach((node, index) => {
    canvases[index]?.getContext('2d')?.drawImage(node as HTMLCanvasElement, 0, 0)
  })
  const selects = page.querySelectorAll('select')
  inside(content, 'select').forEach((node, index) => {
    if (selects[index]) selects[index].value = (node as HTMLSelectElement).value
  })
  for (const node of inside(copy, 'img')) image(node, node.getAttribute('src'))
  for (const node of inside(copy, 'video') as HTMLVideoElement[]) {
    node.preload = 'auto'
    const poster = node.getAttribute('poster')
    if (poster) image(node, poster)
    else
      load(node, (done, fail) => {
        if (node.readyState >= 2) done()
        else if (node.src) Object.assign(node, { onloadeddata: done, onerror: fail, onstalled: () => fail('Loading video stalled, skipping') })
        else fail('Error loading video, `src` is empty')
      })
  }
  if (!ignoreGlobalStyles) {
    const text = (sheet: CSSStyleSheet | null) => {
      try {
        return [...(sheet?.cssRules ?? [])].map((rule) => rule.cssText).join('\n')
      } catch {
        console.warn('A stylesheet could not be accessed. This is likely due to the stylesheet having cross-origin imports.')
        return ''
      }
    }
    document.querySelectorAll<HTMLStyleElement | HTMLLinkElement>("style, link[rel~='stylesheet'], link[as='style']").forEach((node, index) => {
      if (node.tagName === 'STYLE') return style(text(node.sheet), 'react-to-print-' + index)
      if (!node.getAttribute('href') || node.hasAttribute('disabled')) return
      const link = page.createElement('link')
      for (const { name, value } of node.attributes) link.setAttribute(name, value)
      if (nonce) link.setAttribute('nonce', nonce)
      load(link, (done, fail) => void Object.assign(link, { onload: done, onerror: fail }))
      page.head.append(link)
    })
    // The ones that a script made, which are not in the HTML.
    for (const sheet of document.adoptedStyleSheets) style(text(sheet))
  }
  await Promise.all(loads)
  await wait(500)

  view.focus()
  try {
    if (ownPrint) await ownPrint(frame)
    else {
      const [before, inner] = [document.title, page.title]
      const title = typeof documentTitle === 'function' ? documentTitle() : documentTitle
      if (title) document.title = page.title = title
      view.print()
      if (title) {
        document.title = before
        page.title = inner
      }
      // A phone does not wait for the person.
      if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|Windows Phone/i.test(navigator.userAgent)) await wait(500)
    }
  } catch (error) {
    if (onPrintError) onPrintError('print', errorOf(error))
    else warn('An error was thrown by the specified `print` function')
    return
  }
  onAfterPrint?.()
  if (!preserveAfterPrint) document.getElementById(ID)?.remove()
}
export function useReactToPrint(options: UseReactToPrintOptions): UseReactToPrintFn {
  const { contentRef, onBeforePrint, onPrintError, suppressErrors } = options
  return useCallback(
    (own) => {
      document.getElementById(ID)?.remove()
      const start = () => {
        const content = typeof own === 'function' ? (own as () => Content)() : contentRef?.current
        if (content) return print(content, options)
        if (!suppressErrors) console.error('There is nothing to print')
      }
      if (onBeforePrint) onBeforePrint().then(start, (error) => onPrintError?.('onBeforePrint', errorOf(error)))
      else void start()
    },
    names.map((name) => options[name]),
  )
}
