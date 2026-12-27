// The search of a documentation, for the server and for the browser.
export interface StructuredData {
  headings: { id: string; content: string }[]
  contents: { heading?: string | undefined; content: string }[]
}
export interface SearchResult {
  id: string
  url: string
  type: 'page' | 'heading' | 'text'
  content: string
  /** The folders of the page. */
  breadcrumbs?: string[] | undefined
}
export interface SearchPage {
  url: string
  title: string
  description?: string | undefined
  structuredData: StructuredData
  breadcrumbs?: string[] | undefined
  /** The part of the documentation, for the tag of the search. */
  tag?: string | string[] | undefined
  locale?: string | undefined
}
/** What the browser needs to search without a server. */
export interface SearchIndex {
  type: 'tessurix'
  pages: SearchPage[]
}
export interface DocsSearch {
  search(query: string, options?: { tag?: string | readonly string[] | undefined; locale?: string | null | undefined; limit?: number | undefined }): SearchResult[]
  export(): SearchIndex
  /** The route: ?query=…&tag=…&locale=… */
  GET(request: Request): Response
  /** The whole index, for a site without a server. */
  staticGET(): Response
}
/** Without accents and in small letters. */
export const folded = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const wordsOf = (text: string) => folded(text).match(/[\p{L}\p{N}_]+/gu) ?? []
/** One letter more, less or different. */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const [x, y] = [a.slice(i), b.slice(i)]
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1)
}
interface Line {
  result: SearchResult
  words: string[]
  weight: number
}
export function searchPages(pages: readonly SearchPage[]): DocsSearch['search'] {
  const index = pages.map((page) => {
    const { url, title, description, structuredData, breadcrumbs } = page
    let count = 0
    const line = (type: SearchResult['type'], content: string, weight: number, hash?: string): Line => ({
      result: { id: type === 'page' ? url : url + '#' + count++, url: hash ? url + '#' + hash : url, type, content, ...(type === 'page' && breadcrumbs && { breadcrumbs }) },
      words: wordsOf(content),
      weight,
    })
    const contents = description && !structuredData.contents.some((item) => item.content === description) ? [{ content: description }, ...structuredData.contents] : structuredData.contents
    return { page, lines: [line('page', title, 10), ...structuredData.headings.map((item) => line('heading', item.content, 4, item.id)), ...contents.map((item: { heading?: string | undefined; content: string }) => line('text', item.content, 1, item.heading))] }
  })
  return (query, { tag, locale, limit = 60 } = {}) => {
    const words = wordsOf(query)
    if (!words.length) return []
    const tags = [tag ?? []].flat().filter(Boolean)
    const chosen = index.filter(({ page }) => (!locale || !page.locale || page.locale === locale) && (!tags.length || [page.tag ?? []].flat().some((item) => tags.includes(item))))
    const run = (match: (word: string, asked: string) => number) => {
      const scores = chosen.map(({ lines }) => {
        const found = lines.map((line) => words.map((asked) => Math.max(0, ...line.words.map((word) => match(word, asked)))))
        return { lines, found, whole: words.map((_, i) => Math.max(...found.map((line) => line[i] as number))) }
      })
      // A word that is in every page says little.
      const rare = words.map((_, i) => Math.log(1 + chosen.length / (1 + scores.filter(({ whole }) => (whole[i] as number) > 0).length)) + 0.2)
      return scores
        .filter(({ whole }) => whole.every((value) => value > 0))
        .map(({ lines, found }) => {
          const each = found.map((line, k) => (lines[k] as Line).weight * line.reduce((sum, value, i) => sum + value * (rare[i] as number), 0) * (line.every((value) => value > 0) ? 2 : 1))
          return { lines, each, score: Math.max(...each) + Math.log(1 + each.reduce((sum, value) => sum + value, 0)) }
        })
        .sort((a, b) => b.score - a.score)
    }
    let found = run((word, asked) => (word === asked ? 1 : word.startsWith(asked) ? 0.7 : asked.length > 2 && word.includes(asked) ? 0.3 : 0))
    if (!found.length) found = run((word, asked) => (asked.length > 3 && (near(word, asked) || near(word.slice(0, asked.length), asked)) ? 0.4 : word.startsWith(asked) ? 0.7 : 0))
    const out: SearchResult[] = []
    for (const { lines, each } of found) {
      const inside = lines.map((line, i) => ({ line, i, value: each[i] as number })).filter(({ i, value }) => i > 0 && value > 0)
      const best = inside.sort((a, b) => b.value - a.value).slice(0, 8).sort((a, b) => a.i - b.i)
      out.push((lines[0] as Line).result, ...best.map(({ line }) => line.result))
      if (out.length >= limit) break
    }
    return out.slice(0, limit)
  }
}
