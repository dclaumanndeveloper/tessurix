// The version 3 of copy-to-clipboard: the answer comes at once, and not in a promise.
import { askToCopy, copyWithCommand } from './copy-to-clipboard.js'

export interface Options {
  debug?: boolean
  message?: string
  format?: string
  onCopy?: (clipboardData: object) => void
}

export default function copy(text: string, options: Options = {}): boolean {
  const { debug, format, onCopy, message } = options ?? {}
  try {
    return copyWithCommand(text, format, onCopy)
  } catch (error) {
    if (debug) console.error('unable to copy using execCommand: ', error)
    askToCopy(text, message)
  }
  return false
}
