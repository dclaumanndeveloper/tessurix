import { uiComponent } from '../runtime.js'
import { h, type Child } from '../runtime.js'
function renderCarousel({
  label,
  slides,
  orientation = 'horizontal',
  loop = true,
  onChange,
  autoplay = 0,
}: {
  label: string
  slides: Child[]
  orientation?: 'horizontal' | 'vertical'
  loop?: boolean
  onChange?: (index: number) => void
  autoplay?: number
}) {
  const vertical = orientation === 'vertical'
  function setup(region: HTMLElement) {
    const items = Array.from(region.querySelectorAll<HTMLElement>(':scope > [aria-live] > [data-slide]'))
    const prev = region.querySelector<HTMLButtonElement>('[data-back]')!
    const next = region.querySelector<HTMLButtonElement>('[data-forward]')!
    const toggle = region.querySelector<HTMLButtonElement>('[data-play]')
    let index = 0,
      timer: ReturnType<typeof setInterval> | undefined
    const dir = getComputedStyle(region).direction === 'rtl' && !vertical ? -1 : 1
    function move(d: number) {
      if (!items.length) return
      const n = index + d
      index = loop ? (n + items.length) % items.length : Math.min(items.length - 1, Math.max(0, n))
      items.forEach((el, i) => (el.hidden = i !== index))
      if (!loop) {
        prev.disabled = index === 0
        next.disabled = index === items.length - 1
      }
      onChange?.(index)
    }
    function stop() {
      clearInterval(timer)
      timer = undefined
      if (toggle) toggle.textContent = 'Reproduzir'
      region.firstElementChild!.setAttribute('aria-live', 'polite')
    }
    function play() {
      if (timer || !toggle) return
      toggle.textContent = 'Pausar'
      region.firstElementChild!.setAttribute('aria-live', 'off')
      timer = setInterval(
        () => {
          if (document.hidden || (!loop && index === items.length - 1)) stop()
          else move(1)
        },
        Math.max(2000, autoplay),
      )
    }
    const controller = new AbortController(),
      opts = { signal: controller.signal }
    next.addEventListener(
      'click',
      () => {
        stop()
        move(1)
      },
      opts,
    )
    prev.addEventListener(
      'click',
      () => {
        stop()
        move(-1)
      },
      opts,
    )
    toggle?.addEventListener('click', () => (timer ? stop() : play()), opts)
    region.addEventListener(
      'focusin',
      (e) => {
        if (e.target !== toggle) stop()
      },
      opts,
    )
    region.addEventListener(
      'keydown',
      (e) => {
        if (e.target !== region && e.target !== prev && e.target !== next) return
        const d = vertical
          ? e.key === 'ArrowUp'
            ? -1
            : e.key === 'ArrowDown'
              ? 1
              : 0
          : e.key === 'ArrowLeft'
            ? -dir
            : e.key === 'ArrowRight'
              ? dir
              : 0
        if (d) {
          e.preventDefault()
          stop()
          move(d)
        }
      },
      opts,
    )
    let start: number | undefined
    region.addEventListener(
      'pointerdown',
      (e) => {
        start = vertical ? e.clientY : e.clientX
      },
      opts,
    )
    region.addEventListener(
      'pointerup',
      (e) => {
        if (start === undefined) return
        const delta = start - (vertical ? e.clientY : e.clientX)
        start = undefined
        if (Math.abs(delta) > 45) {
          stop()
          move(Math.sign(delta) * dir)
        }
      },
      opts,
    )
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play()
    return () => {
      controller.abort()
      stop()
    }
  }
  return (
    <section
      aria-label={label}
      aria-roledescription="carrossel"
      tabindex={0}
      class="tx-stack"
      ref={setup}
      data-axis={orientation}
    >
      <div aria-live="polite">
        {slides.map((s, i) => (
          // biome-ignore lint/a11y/useSemanticElements: WAI-ARIA carousel slide pattern
          <div
            role="group"
            aria-roledescription="slide"
            aria-label={i + 1 + ' de ' + slides.length}
            data-slide={i}
            hidden={i !== 0}
          >
            {s}
          </div>
        ))}
      </div>
      <div class="tx-row">
        <button type="button" data-back="" class="tx-btn outline" disabled={!loop || slides.length < 2}>
          Anterior
        </button>
        <button type="button" data-forward="" class="tx-btn outline" disabled={slides.length < 2}>
          Próximo
        </button>
        {autoplay > 0 && (
          <button type="button" class="tx-btn outline" data-play="">
            Reproduzir
          </button>
        )}
      </div>
    </section>
  )
}

export const Carousel = uiComponent('carousel', renderCarousel)
