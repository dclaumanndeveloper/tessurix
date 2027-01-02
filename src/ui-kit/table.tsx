import { uiComponent } from '../runtime.js'
import { h, type Child } from '../runtime.js'

const renderTable = ({
  caption,
  columns,
  rows,
}: {
  caption: string
  columns: string[]
  rows: Child[][]
}): HTMLElement => (
  <section class="tx-scroll" tabindex={0} aria-label={caption}>
    <table class="tx-table">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((c) => (
            <th scope="col">{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr>
            {row.map((cell) => (
              <td>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </section>
)

export const Table = uiComponent('table', renderTable)
