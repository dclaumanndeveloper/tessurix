// The plugin that moves a carousel by itself, as the one of Embla.
import type { CreateOptionsType, CreatePluginType, EmblaCarouselType } from './carousel.js'

interface AutoplayValues {
  /** Milliseconds, or a function that gives the ones of each stop. */
  delay: number | ((scrollSnaps: number[], api: EmblaCarouselType) => number[])
  jump: boolean
  playOnInit: boolean
  stopOnFocusIn: boolean
  stopOnInteraction: boolean
  stopOnMouseEnter: boolean
  stopOnLastSnap: boolean
  rootNode: null | ((root: HTMLElement) => HTMLElement | null)
}
export type AutoplayType = CreatePluginType<
  {
    play: (jump?: boolean) => void
    stop: () => void
    reset: () => void
    isPlaying: () => boolean
    timeUntilNext: () => number | null
  },
  AutoplayValues
>
export type AutoplayOptionsType = AutoplayType['options']

declare module './carousel.js' {
  interface EmblaPluginsType {
    autoplay: AutoplayType
  }
  interface EmblaEventListType {
    autoplayPlay: 'autoplay:play'
    autoplayStop: 'autoplay:stop'
    autoplaySelect: 'autoplay:select'
    autoplayTimerSet: 'autoplay:timerset'
    autoplayTimerStopped: 'autoplay:timerstopped'
  }
}

const defaults: CreateOptionsType<AutoplayValues> = {
  active: true,
  breakpoints: {},
  delay: 4000,
  jump: false,
  playOnInit: true,
  stopOnFocusIn: true,
  stopOnInteraction: true,
  stopOnMouseEnter: false,
  stopOnLastSnap: false,
  rootNode: null,
}

function Autoplay(userOptions: AutoplayOptionsType = {}): AutoplayType {
  let options = defaults
  let api: EmblaCarouselType
  let delays: number[] = []
  let destroyed = false
  let since: number | null = null
  let timer = 0
  let active = false
  let over = false
  let playWhenShown = false
  let jump = false
  const hidden = () => api.internalEngine().ownerDocument.visibilityState === 'hidden'

  function start() {
    if (destroyed) return
    if (hidden()) {
      playWhenShown = true
      return
    }
    if (!active) api.emit('autoplay:play')
    const { ownerWindow } = api.internalEngine()
    ownerWindow.clearTimeout(timer)
    timer = ownerWindow.setTimeout(next, delays[api.selectedScrollSnap()])
    since = Date.now()
    api.emit('autoplay:timerset')
    active = true
  }
  function stop() {
    if (destroyed) return
    if (active) api.emit('autoplay:stop')
    api.internalEngine().ownerWindow.clearTimeout(timer)
    timer = 0
    since = null
    api.emit('autoplay:timerstopped')
    active = false
  }
  function next() {
    const ends = options.stopOnLastSnap && api.internalEngine().index.add(1).get() === api.scrollSnapList().length - 1
    if (api.canScrollNext()) api.scrollNext(jump)
    else api.scrollTo(0, jump)
    api.emit('autoplay:select')
    if (ends) stop()
    else start()
  }
  const pointerDown = () => {
    if (!over) stop()
  }
  const pointerUp = () => {
    if (!over) start()
  }

  return {
    name: 'autoplay',
    options: userOptions,
    init(given, { mergeOptions, optionsAtMedia }) {
      api = given
      options = optionsAtMedia(mergeOptions(mergeOptions(defaults, Autoplay.globalOptions), userOptions))
      const snaps = api.scrollSnapList()
      if (snaps.length <= 1) return
      const { delay, stopOnInteraction: once } = options
      jump = options.jump
      destroyed = false
      delays = typeof delay === 'number' ? snaps.map(() => delay) : delay(snaps, api)
      const { eventStore, ownerDocument, options: own } = api.internalEngine()
      const root = options.rootNode?.(api.rootNode()) || api.rootNode()
      eventStore.add(ownerDocument, 'visibilitychange', () => {
        if (hidden()) {
          playWhenShown = active
          stop()
        } else if (playWhenShown) start()
      })
      if (own.watchDrag) {
        api.on('pointerDown', pointerDown)
        if (!once) api.on('pointerUp', pointerUp)
      }
      if (options.stopOnMouseEnter) {
        eventStore.add(root, 'mouseenter', () => {
          over = true
          stop()
        })
        if (!once)
          eventStore.add(root, 'mouseleave', () => {
            over = false
            start()
          })
      }
      if (options.stopOnFocusIn) {
        api.on('slideFocusStart', stop)
        if (!once) eventStore.add(api.containerNode(), 'focusout', start)
      }
      if (options.playOnInit) start()
    },
    destroy() {
      api.off('pointerDown', pointerDown).off('pointerUp', pointerUp).off('slideFocusStart', stop)
      stop()
      destroyed = true
      active = false
    },
    play(with_) {
      if (with_ !== undefined) jump = with_
      start()
    },
    stop: () => active && stop(),
    reset: () => active && start(),
    isPlaying: () => active,
    timeUntilNext: () => (since ? (delays[api.selectedScrollSnap()] as number) - (Date.now() - since) : null),
  }
}
Autoplay.globalOptions = undefined as AutoplayOptionsType | undefined
export { Autoplay }
