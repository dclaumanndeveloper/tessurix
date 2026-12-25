// For end-to-end tests with Playwright: what a page shows before the server sends the rest.
/** The part of the page of Playwright that instant() uses, so this file needs no package. */
interface TestPage {
  url(): string
  context(): {
    addCookies(cookies: { name: string; value: string; url: string }[]): Promise<void>
    clearCookies(options: { name: string }): Promise<void>
    request: { post(url: string): Promise<{ ok(): boolean; status(): number }> }
  }
}
const name = 'tessurix-instant'
/**
 * Runs the checks while the data of each request waits. In a visit, the page shows its static part.
 * In a click, what the link prepared. Then the data arrives, and the promise ends.
 * Works in tessurix dev, or with exposeTestingApi = true in _routes.server.ts.
 */
export async function instant<T>(page: TestPage, run: () => Promise<T>, options: { baseURL?: string | undefined } = {}): Promise<T> {
  const at = options.baseURL ?? page.url()
  if (!/^https?:/.test(at)) throw Error('instant() needs { baseURL } before the first page')
  const { origin } = new URL(at)
  const id = crypto.randomUUID()
  const context = page.context()
  const tell = (action: string) => context.request.post(origin + '/_tessurix/instant?' + action + '=' + id)
  if (!(await tell('hold')).ok()) throw Error('instant() needs tessurix dev, or exposeTestingApi = true in _routes.server.ts')
  await context.addCookies([{ name, value: id, url: origin }])
  try {
    return await run()
  } finally {
    await context.clearCookies({ name })
    await tell('release')
  }
}
