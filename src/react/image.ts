import { createElement, type ImgHTMLAttributes } from 'react'
import { type ImageOptimization, imageParts, withBase } from '../runtime.js'

export interface ImageProps
  extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt' | 'width' | 'height' | 'placeholder' | 'sizes'>,
    ImageOptimization {}
/** The attributes that Image would write, for <picture>, a background or another element. */
export function getImageProps({ src, alt, width, height, quality, loader, priority, preload, unoptimized, overrideSrc, sizes, fill, fit, placeholder, blurDataURL, style, ...props }: ImageProps) {
  const parts = imageParts({ src, alt, width, height, quality, loader, priority, preload, unoptimized, overrideSrc, sizes, fill, fit, placeholder, blurDataURL })
  const look = parts.style.map(([name, value]) => [name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase()), value])
  return {
    props: {
      loading: parts.loading,
      fetchPriority: parts.priority,
      decoding: 'async',
      ...props,
      ...(look.length || style ? { style: { ...Object.fromEntries(look), ...style } } : {}),
      ...(parts.blur ? { 'data-blur': '', suppressHydrationWarning: true } : {}),
      alt,
      width,
      height,
      sizes: parts.sizes,
      srcSet: parts.set.split(', ').map(withBase).join(', ') || undefined,
      src: withBase(parts.src),
    } satisfies ImgHTMLAttributes<HTMLImageElement> & Record<`data-${string}`, unknown>,
  }
}
/** Image inside a component of React, with the same sizes as the Image of Tessurix. */
export const Image = (props: ImageProps) => createElement('img', getImageProps(props).props)
export default Image
