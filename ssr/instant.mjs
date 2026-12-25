// instant() of @tessurix/runtime/playwright: the answers of one test wait until it asks for the rest.
export function pauses() {
  const waiting = new Map()
  const idOf = (text) => /^[\w-]{8,64}$/.exec(text ?? '')?.[0]
  return {
    /** POST /_tessurix/instant?hold=id, and then ?release=id. */
    answer(req, res, query) {
      req.resume()
      const search = new URLSearchParams(query)
      const [hold, release] = [idOf(search.get('hold')), idOf(search.get('release'))]
      if (req.method !== 'POST' || !(hold || release)) return res.writeHead(400).end()
      if (hold && !waiting.has(hold)) {
        // A test that stopped in the middle holds nothing forever.
        if (waiting.size >= 100) this.release(waiting.keys().next().value)
        let free
        const promise = new Promise((resolve) => (free = resolve))
        waiting.set(hold, { promise, free })
      }
      if (release) this.release(release)
      res.writeHead(204, { 'Cache-Control': 'no-store' }).end()
    },
    release(id) {
      waiting.get(id)?.free()
      waiting.delete(id)
    },
    /** Ends at once for a request that does not belong to a test. */
    wait: (req) => waiting.get(/(?:^|;\s*)tessurix-instant=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1])?.promise,
  }
}
