import { useEffect } from 'react'
import { type Progress, progress, type ProgressOptions, showProgress } from '../progress.js'

export { type Progress, type ProgressOptions, progress } from '../progress.js'
export interface ProgressBarProps extends ProgressOptions {
  /** Options of nextjs-toploader that change nothing here. */
  showSpinner?: boolean | undefined
  showForHashAnchor?: boolean | undefined
  nonce?: string | undefined
}
/** Once, in the first layout. */
export function ProgressBar({ showSpinner: _spinner, showForHashAnchor: _hash, nonce: _nonce, ...options }: ProgressBarProps): null {
  const key = JSON.stringify(options)
  useEffect(() => showProgress(JSON.parse(key) as ProgressOptions), [key])
  return null
}
export const useProgress = (): Progress => progress
