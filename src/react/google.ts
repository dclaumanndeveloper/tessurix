import { createElement, useState, type CSSProperties } from 'react'
import { type GoogleMapsEmbedProps, type Style, type YouTubeEmbedProps, mapAddress, videoAddress } from '../runtime.js'

export { sendGAEvent, sendGTMEvent } from '../runtime.js'
type Named<T> = Omit<T, 'class'> & { className?: string }
/** React takes the declarations as an object. */
function look(text: Style = ''): CSSProperties {
  if (typeof text !== 'string') return text as CSSProperties
  const pairs = text.split(';').flatMap((line) => {
    const at = line.indexOf(':')
    return at > 0 ? [[line.slice(0, at).trim().replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase()), line.slice(at + 1).trim()]] : []
  })
  return Object.fromEntries(pairs)
}
const length = (value: string | number | undefined) => (typeof value === 'string' && /^\d+$/.test(value) ? value + 'px' : value)
/** Map inside a component of React. Needs https://www.google.com in csp['frame-src']. */
export function GoogleMapsEmbed({ apiKey, mode, q, center, zoom, maptype, language, region, style, title = 'Google Maps', loading = 'lazy', allowfullscreen, ...props }: Named<GoogleMapsEmbedProps>) {
  return createElement('iframe', {
    src: mapAddress({ apiKey, mode, q, center, zoom, maptype, language, region }),
    title,
    loading,
    allowFullScreen: allowfullscreen,
    referrerPolicy: 'strict-origin-when-cross-origin',
    ...props,
    style: { border: 0, ...look(style) },
  })
}
/** Video inside a component of React. The player only loads with the click. */
export function YouTubeEmbed({ videoid, params, width, height, playlabel = 'Play', style, ...props }: Named<YouTubeEmbedProps>) {
  const [playing, play] = useState(false)
  const { page, player, poster } = videoAddress({ videoid, params })
  const box: CSSProperties = {
    display: 'block',
    position: 'relative',
    overflow: 'hidden',
    maxWidth: '100%',
    aspectRatio: '16/9',
    background: '#000',
    width: length(width ?? (height === undefined ? '100%' : undefined)),
    height: length(height),
    ...look(style),
  }
  if (playing)
    return createElement('iframe', {
      ...props,
      src: player,
      title: playlabel,
      allow: 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture',
      allowFullScreen: true,
      referrerPolicy: 'strict-origin-when-cross-origin',
      style: { ...box, border: 0 },
      ref: (frame: HTMLIFrameElement | null) => frame?.focus(),
    })
  return createElement(
    'a',
    {
      ...props,
      href: page,
      'aria-label': playlabel,
      style: box,
      onClick(event) {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        play(true)
      },
    },
    createElement('img', { src: poster, alt: '', loading: 'lazy', decoding: 'async', style: { display: 'block', width: '100%', height: '100%', objectFit: 'cover' } }),
    createElement(
      'span',
      {
        'aria-hidden': true,
        style: { position: 'absolute', inset: 0, margin: 'auto', width: 68, height: 48, borderRadius: 12, background: '#c00', color: '#fff', font: '24px/48px sans-serif', textAlign: 'center' },
      },
      '▶\uFE0E',
    ),
  )
}
