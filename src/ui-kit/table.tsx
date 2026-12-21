import { uiComponent } from '../runtime.js'
import { h, type Attrs, type Child } from '../runtime.js'

const renderTable = ({
  caption,
  columns,
  rows,
}: {
  caption: string
  columns: string[]
  rows: Child[][]
}): HTMLElement => (
  <div class="tx-scroll" tabindex={0} role="region" aria-label={caption}>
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
  </div>
)

export const Table = uiComponent('table', renderTable)
