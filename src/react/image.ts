import { createElement, type ImgHTMLAttributes } from 'react'
import { checkImage, type ImageLook, imageLook, imageSet, remoteSet, withBase } from '../runtime.js'

export interface ImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt' | 'width' | 'height' | 'placeholder'>, ImageLook {
  src: string
  alt: string
  width?: number | undefined
  height?: number | undefined
  /** For remote images. One of images.qualities. */
  quality?: number | undefined
  /** For the main image of the page. */
  priority?: boolean | undefined
}
/** Image inside a component of React, with the same sizes as the Image of Tessurix. */
export function Image({ src, alt, width, height, priority, sizes = '100vw', quality, fill, fit, placeholder, style, ...props }: ImageProps) {
  checkImage(alt, fill, [width, height])
  const remote = remoteSet(src, width ?? 0, quality)
  const look = imageLook(src, { fill, fit, placeholder }).map(([name, value]) => [
    name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase()),
    value,
  ])
  return createElement('img', {
    loading: priority ? 'eager' : 'lazy',
    fetchPriority: priority ? 'high' : 'auto',
    decoding: 'async',
    ...props,
    ...(look.length || style ? { style: { ...Object.fromEntries(look), ...style } } : {}),
    ...(placeholder && imageSet(src) ? { 'data-blur': '', suppressHydrationWarning: true } : {}),
    alt,
    width,
    height,
    sizes,
    srcSet: (remote?.set ?? imageSet(src)).split(', ').map(withBase).join(', ') || undefined,
    src: withBase(remote?.src ?? src),
  })
}
export default Image
