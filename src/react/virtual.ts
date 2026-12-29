// A long list that draws only what is in view, with the names of @tanstack/react-virtual.
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { elementScroll, type Key, observeElementOffset, observeElementRect, observeWindowOffset, observeWindowRect, type PartialKeys, type VirtualItem, Virtualizer, type VirtualizerOptions, windowScroll } from '../virtual.js'

export * from '../virtual.js'

export type ReactVirtualizer<TScrollElement extends Element | Window, TItemElement extends Element, TKey extends Key = Key> = Virtualizer<TScrollElement, TItemElement, TKey> & {
  /** The ref of the element that has the items, with directDomUpdates. */
  containerRef: (node: HTMLElement | null) => void
}
export type ReactVirtualizerOptions<TScrollElement extends Element | Window, TItemElement extends Element, TKey extends Key = Key> = VirtualizerOptions<TScrollElement, TItemElement, TKey> & {
  useFlushSync?: boolean | undefined
  /**
   * Writes the places of the items and the size of the container to the page without React, which draws only when other items come into view.
   * The items are position: absolute, at top 0 and left 0, without their place in the style, and the container has containerRef and no size.
   */
  directDomUpdates?: boolean | undefined
  directDomUpdatesMode?: 'position' | 'transform' | undefined
}

const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect

function useBase<S extends Element | Window, I extends Element, K extends Key>({ useFlushSync = true, directDomUpdates = false, directDomUpdatesMode = 'transform', ...options }: ReactVirtualizerOptions<S, I, K>): ReactVirtualizer<S, I, K> {
  const drawAgain = useRef(useReducer((count: number) => count + 1, 0)[1]).current
  const direct = useRef({ isOn: false, mode: directDomUpdatesMode, box: null as HTMLElement | null, size: null as number | null, places: new WeakMap<Element, number>(), drawn: '', isInRef: false }).current
  direct.isOn = directDomUpdates
  direct.mode = directDomUpdatesMode

  const stateOf = ({ isScrolling, range }: Virtualizer<S, I, K>) => [isScrolling, range?.startIndex, range?.endIndex].join()
  const putSize = (instance: Virtualizer<S, I, K>) => {
    if (!direct.isOn || !direct.box) return
    const size = instance.getTotalSize()
    if (size === direct.size) return
    direct.size = size
    direct.box.style[instance.options.horizontal ? 'width' : 'height'] = size + 'px'
  }
  const putItem = ({ options: { horizontal, scrollMargin } }: Virtualizer<S, I, K>, item: VirtualItem<K>, node: Element) => {
    const at = item.start - scrollMargin
    if (direct.places.get(node) === at) return
    direct.places.set(node, at)
    const { style } = node as HTMLElement
    if (direct.mode === 'transform') style.transform = horizontal ? `translate3d(${at}px, 0, 0)` : `translate3d(0, ${at}px, 0)`
    else style[horizontal ? 'left' : 'top'] = at + 'px'
  }
  const putAll = (instance: Virtualizer<S, I, K>) => {
    if (!direct.isOn || !direct.box) return
    putSize(instance)
    for (const item of instance.getVirtualItems()) {
      const node = instance.elementsCache.get(item.key)
      if (node) putItem(instance, item, node)
    }
  }

  const all: VirtualizerOptions<S, I, K> = {
    ...options,
    onChange: (instance, sync) => {
      putAll(instance)
      if (!direct.isOn || direct.drawn !== stateOf(instance)) {
        // React is putting the page together when it calls a ref, and draws again right after.
        if (useFlushSync && sync && !direct.isInRef) flushSync(drawAgain)
        else drawAgain()
      }
      options.onChange?.(instance, sync)
    },
  }
  const [instance] = useState(() => {
    const virtualizer = new Virtualizer<S, I, K>(all)
    const { measureElement } = virtualizer
    virtualizer.measureElement = (node) => {
      direct.isInRef = true
      try {
        measureElement(node)
      } finally {
        direct.isInRef = false
      }
      if (!node || !direct.isOn || !direct.box) return
      const index = virtualizer.indexFromElement(node)
      const item = virtualizer.getVirtualItems().find((item) => item.index === index) ?? virtualizer.measurementsCache[index]
      if (item) putItem(virtualizer, item, node)
    }
    return Object.assign(virtualizer, {
      containerRef: (node: HTMLElement | null) => {
        direct.box = node
        direct.size = null
        putAll(virtualizer)
      },
    })
  })
  instance.setOptions(all)
  if (directDomUpdates) {
    instance.calculateRange()
    direct.drawn = stateOf(instance)
  }
  useBeforePaint(() => instance._didMount(), [])
  useBeforePaint(() => {
    // The size first: the browser does not scroll after the end.
    putSize(instance)
    instance._willUpdate()
    putAll(instance)
  })
  return instance
}

export function useVirtualizer<TScrollElement extends Element, TItemElement extends Element, TKey extends Key = Key>(options: PartialKeys<ReactVirtualizerOptions<TScrollElement, TItemElement, TKey>, 'observeElementRect' | 'observeElementOffset' | 'scrollToFn'>): ReactVirtualizer<TScrollElement, TItemElement, TKey> {
  return useBase<TScrollElement, TItemElement, TKey>({ observeElementRect, observeElementOffset, scrollToFn: elementScroll, ...options })
}
export function useWindowVirtualizer<TItemElement extends Element, TKey extends Key = Key>(options: PartialKeys<ReactVirtualizerOptions<Window, TItemElement, TKey>, 'getScrollElement' | 'observeElementRect' | 'observeElementOffset' | 'scrollToFn'>): ReactVirtualizer<Window, TItemElement, TKey> {
  const isPage = typeof document !== 'undefined'
  return useBase<Window, TItemElement, TKey>({
    getScrollElement: () => (isPage ? window : null),
    observeElementRect: observeWindowRect,
    observeElementOffset: observeWindowOffset,
    scrollToFn: windowScroll,
    initialOffset: () => (isPage ? (options.horizontal ? window.scrollX * (options.isRtl ? -1 : 1) : window.scrollY) : 0),
    ...options,
  })
}
