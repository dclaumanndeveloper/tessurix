import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { el, type Of, part, type Part, parts, useLast } from './base.js'

type Status = 'idle' | 'loading' | 'loaded' | 'error'
const [provide, useAvatar] = /* @__PURE__ */ parts<{ status: Status; setStatus: (status: Status) => void }>('Avatar')

export type AvatarProps = Of<'span'>
export const Avatar: Part<AvatarProps> = /* @__PURE__ */ part('Avatar', (props) => {
  const [status, setStatus] = useState<Status>('idle')
  return provide({ status, setStatus }, el('span', props))
})
export interface AvatarImageProps extends Of<'img'> {
  onLoadingStatusChange?: ((status: Status) => void) | undefined
}
const statusOf = (image: HTMLImageElement): Status => (!image.complete ? 'loading' : image.naturalWidth ? 'loaded' : 'error')
/** Appears after the picture arrives. Until then, and when it fails, the fallback stays. */
export const AvatarImage: Part<AvatarImageProps> = /* @__PURE__ */ part('AvatarImage', ({ src, onLoadingStatusChange, ...props }) => {
  const { status, setStatus } = useAvatar('AvatarImage')
  const { crossOrigin, referrerPolicy } = props
  const tell = useLast(onLoadingStatusChange)
  const before = useRef(status)
  useLayoutEffect(() => {
    if (!src) return setStatus('error')
    const image = new Image()
    const read = () => setStatus(statusOf(image))
    const fail = () => setStatus('error')
    image.addEventListener('load', read)
    image.addEventListener('error', fail)
    if (referrerPolicy) image.referrerPolicy = referrerPolicy
    image.crossOrigin = crossOrigin ?? null
    image.src = src as string
    read()
    return () => {
      image.removeEventListener('load', read)
      image.removeEventListener('error', fail)
      setStatus('idle')
    }
  }, [src, crossOrigin, referrerPolicy, setStatus])
  useLayoutEffect(() => {
    if (before.current === status) return
    before.current = status
    tell(status)
  }, [status, tell])
  return status === 'loaded' ? el('img', { ...props, src }) : null
})
export interface AvatarFallbackProps extends Of<'span'> {
  /** Waits before it appears, so a fast picture shows no change. */
  delayMs?: number | undefined
}
export const AvatarFallback: Part<AvatarFallbackProps> = /* @__PURE__ */ part('AvatarFallback', ({ delayMs, ...props }) => {
  const { status } = useAvatar('AvatarFallback')
  const [ready, setReady] = useState(delayMs === undefined)
  useEffect(() => {
    if (delayMs === undefined) return
    const timer = setTimeout(() => setReady(true), delayMs)
    return () => clearTimeout(timer)
  }, [delayMs])
  return ready && status !== 'loaded' ? el('span', props) : null
})
export { Avatar as Root, AvatarFallback as Fallback, AvatarImage as Image }
