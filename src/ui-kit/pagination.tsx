import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'
function renderPagination({
  page,
  total,
  href,
  siblings = 1,
}: {
  page: number
  total: number
  href: (n: number) => string
  siblings?: number
}) {
  const numbers = new Set([1, total])
  for (let i = Math.max(1, page - siblings); i <= Math.min(total, page + siblings); i++) numbers.add(i)
  const pages = Array.from(numbers).sort((a, b) => a - b)
  return (
    <nav aria-label="Paginação" class="tx-row">
      {page > 1 && <a href={href(page - 1)}>Anterior</a>}
      {pages.map((n, i) => [
        i > 0 && n - pages[i - 1]! > 1 && <span aria-hidden="true">…</span>,
        <a
          class="tx-page"
          href={href(n)}
          aria-current={n === page ? 'page' : undefined}
          aria-label={'Página ' + n}
        >
          {n}
        </a>,
      ])}
      {page < total && <a href={href(page + 1)}>Próxima</a>}
    </nav>
  )
}

export const Pagination = uiComponent('pagination', renderPagination)
