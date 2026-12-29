// The hook of Embla: a ref for the view of the carousel, and its API.
import { useEffect, useRef, useState } from 'react'
import { areOptionsEqual, arePluginsEqual, EmblaCarousel, type EmblaCarouselType, type EmblaOptionsType, type EmblaPluginType } from '../carousel.js'

export type EmblaViewportRefType = <ViewportElement extends HTMLElement>(instance: ViewportElement | null) => void
export type UseEmblaCarouselType = [EmblaViewportRefType, EmblaCarouselType | undefined]

function useEmblaCarousel(options: EmblaOptionsType = {}, plugins: EmblaPluginType[] = []): UseEmblaCarouselType {
  const given = useRef({ options, plugins })
  const [api, setApi] = useState<EmblaCarouselType>()
  const [view, setView] = useState<HTMLElement | null>()

  // The options are usually written in the component, so they are new at each render with the same content.
  useEffect(() => {
    const now = given.current
    const same = areOptionsEqual(now.options, options) && arePluginsEqual(now.plugins, plugins)
    if (same) return
    given.current = { options, plugins }
    api?.reInit(options, plugins)
  }, [api, options, plugins])

  useEffect(() => {
    if (!view) return setApi(undefined)
    EmblaCarousel.globalOptions = useEmblaCarousel.globalOptions
    const made = EmblaCarousel(view, given.current.options, given.current.plugins)
    setApi(made)
    return () => made.destroy()
  }, [view])

  return [setView, api]
}
useEmblaCarousel.globalOptions = undefined as EmblaOptionsType | undefined
export { useEmblaCarousel }
