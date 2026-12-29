// Copies a text to the clipboard. The names of the copy-to-clipboard package, version 4.
export interface Options {
  debug?: boolean
  message?: string
  /** Another kind of text, such as text/html. */
  format?: string
  onCopy?: (clipboardData: ClipboardItem | DataTransfer) => ClipboardItem | void
  fallbackToPrompt?: boolean
}
type OnCopy = ((data: DataTransfer) => unknown) | undefined

/** What the person had selected comes back at the end. */
function saveSelection(selection: Selection): () => void {
  if (!selection.rangeCount) return () => {}
  const ranges = Array.from({ length: selection.rangeCount }, (_, at) => selection.getRangeAt(at))
  const field = document.activeElement?.matches('input, textarea') ? (document.activeElement as HTMLElement) : undefined
  field?.blur()
  selection.removeAllRanges()
  return () => {
    if (selection.type === 'Caret') selection.removeAllRanges()
    if (!selection.rangeCount) for (const range of ranges) selection.addRange(range)
    field?.focus()
  }
}
/** The old way, that also works without https. */
export function copyWithCommand(text: string, format: string | undefined, onCopy: OnCopy): boolean {
  const selection = document.getSelection() as Selection
  const restore = saveSelection(selection)
  const mark = document.createElement('span')
  mark.textContent = text
  mark.ariaHidden = 'true'
  mark.style.cssText = 'all:unset;position:fixed;top:0;clip:rect(0,0,0,0);white-space:pre;-webkit-user-select:text;user-select:text'
  mark.addEventListener('copy', (event) => {
    event.stopPropagation()
    if (format) {
      event.preventDefault()
      event.clipboardData?.setData(format, text)
    }
    if (event.clipboardData) onCopy?.(event.clipboardData)
  })
  // What is outside of an open dialog cannot be selected.
  const root = document.activeElement?.closest('dialog[open]') ?? document.fullscreenElement ?? document.body
  root.append(mark)
  const range = document.createRange()
  range.selectNodeContents(mark)
  selection.removeAllRanges()
  selection.addRange(range)
  try {
    if (!document.execCommand('copy')) throw Error('copy command was unsuccessful')
    return true
  } finally {
    selection.removeRange(range)
    mark.remove()
    restore()
  }
}
export function askToCopy(text: string, message = 'Copy to clipboard: #{key}, Enter'): void {
  const key = (/mac/i.test((navigator as { userAgentData?: { platform: string } }).userAgentData?.platform ?? navigator.userAgent.match(/mac os x/i)?.[0] ?? '') ? '\u2318' : 'Ctrl') + '+C'
  window.prompt(message.replace(/#{\s*key\s*}/g, key), text)
}
export default async function copy(text: string, options: Options = {}): Promise<boolean> {
  const { debug, format, onCopy } = options
  if (window.isSecureContext && navigator.clipboard) {
    try {
      if (format || onCopy) {
        const kinds = ['text/plain', ...(format && format !== 'text/plain' ? [format] : [])]
        const item = new ClipboardItem(Object.fromEntries(kinds.map((type) => [type, new Blob([text], { type })])))
        await navigator.clipboard.write([onCopy?.(item) || item])
      } else await navigator.clipboard.writeText(text)
      return true
    } catch (error) {
      if (debug) console.error('unable to copy using navigator.clipboard: ', error)
    }
  } else if (debug && !window.isSecureContext) console.warn('copy-to-clipboard: navigator.clipboard requires a secure context (HTTPS/localhost). Falling back to execCommand.')
  try {
    return copyWithCommand(text, format, onCopy)
  } catch (error) {
    if (debug) console.error('unable to copy using execCommand: ', error)
    if (options.fallbackToPrompt) askToCopy(text, options.message)
  }
  return false
}
