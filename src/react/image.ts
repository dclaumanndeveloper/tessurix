import { createElement, type ImgHTMLAttributes, type Ref, useEffect, useImperativeHandle, useRef } from 'react'
import { type ImageOptimization, imageParts, lateImage, withBase, withStatic } from '../runtime.js'

export interface ImageProps
  extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt' | 'width' | 'height' | 'placeholder' | 'sizes'>,
    ImageOptimization {
  ref?: Ref<HTMLImageElement>
}
/** The attributes that Image would write, for <picture>, a background or another element. */
export function getImageProps(all: ImageProps) {
  const { src, alt, width, height, quality, loader, priority, preload, unoptimized, overrideSrc, sizes, fill, fit, placeholder, blurDataURL, style, ...props } = withStatic(all)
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
export function Image({ ref, ...props }: ImageProps) {
  const own = useRef<HTMLImageElement>(null)
  useImperativeHandle(ref, () => own.current as HTMLImageElement, [])
  // Only the image of the first HTML can be ready too early.
  useEffect(() => {
    const stops = own.current ? [props.onLoad && 'load', props.onError && 'error'].map((name) => name && lateImage(own.current as HTMLImageElement, name)) : []
    return () => {
      for (const stop of stops) if (stop) stop()
    }
  }, [])
  return createElement('img', { ...getImageProps(props).props, ref: own })
}
export default Image
