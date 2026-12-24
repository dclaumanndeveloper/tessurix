import { createElement, type ImgHTMLAttributes } from 'react'
import { imageSet, remoteSet } from '../runtime.js'

export interface ImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt' | 'width' | 'height'> {
  src: string
  alt: string
  width: number
  height: number
  /** For the main image of the page. */
  priority?: boolean | undefined
}
/** Image inside a component of React, with the same sizes as the Image of Tessurix. */
export function Image({ src, alt, width, height, priority, sizes = '100vw', ...props }: ImageProps) {
  if (typeof alt !== 'string' || ![width, height].every((n) => Number.isSafeInteger(n) && n > 0))
    throw Error('Image requires alt and dimensions')
  const remote = remoteSet(src, width)
  return createElement('img', {
    loading: priority ? 'eager' : 'lazy',
    fetchPriority: priority ? 'high' : 'auto',
    decoding: 'async',
    ...props,
    alt,
    width,
    height,
    sizes,
    srcSet: remote?.set ?? (imageSet(src) || undefined),
    src: remote?.src ?? src,
  })
}
export default Image
