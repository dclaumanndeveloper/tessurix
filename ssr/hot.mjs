// Only the development navigation bundle references these helpers.
const simple = (value) => ['string', 'number', 'boolean'].includes(typeof value)

export function snapshot(container) {
  const saved = new Map()
  for (const el of container.querySelectorAll('[data-tx-page], [data-tx-island]')) {
    const entry = el.__txSignals
    if (!entry) continue
    const { key, signals } = entry
    // Two indistinguishable instances must never inherit each other's state.
    if (saved.has(key)) {
      saved.set(key, null)
      continue
    }
    saved.set(key, signals.map(({ initial, state }) => {
      const value = state.get()
      return simple(initial) && typeof value === typeof initial ? { initial, value } : null
    }))
  }
  return saved
}

export function mountDev(mod, root, url, saved) {
  const key = JSON.stringify([
    mod.source,
    root.closest('[data-parallel]')?.dataset.parallel,
    root.dataset.props,
    root.dataset.params,
    root.dataset.identity,
  ])
  const signals = []
  const dispose = mod.capture(signals, () => mod.start(root, url))
  root.__txSignals = { key, signals }
  const previous = saved?.get(key)
  saved?.delete(key)
  // Hydrate the fresh SSR tree first. Restore through the new subscriptions only.
  if (previous && previous.length === signals.length &&
      previous.every((item, i) => item && Object.is(item.initial, signals[i].initial))) {
    try {
      previous.forEach(({ value }, i) => signals[i].state.set(value))
    } catch (error) {
      dispose()
      throw error
    }
  }
  return dispose
}
