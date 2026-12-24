import {
  createTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  type Table,
} from '@tanstack/table-core'
import { uiComponent } from '../runtime.js'
import { h,mount, type Child } from '../runtime.js'

export type RemoteQuery = {
  page: number
  pageSize: number
  query: string
  sort: number
  descending: boolean
  signal: AbortSignal
}

export type RemoteResult = {
  total: number
  rows: (string | number)[][]
}

type Props = {
  onModelChange?: (model: Table<(string | number)[]>) => void
  caption: string
  columns: string[]
  rows: (string | number)[][]
  pageSize?: number
  selectable?: boolean
  onSelectionChange?: (indices: number[]) => void
  renderCell?: (value: string | number, column: number, row: number) => Child
  groupBy?: number
  editable?: number[]
  onEdit?: (row: number, col: number, value: string) => void
  remote?: (params: RemoteQuery) => Promise<RemoteResult>
}

function renderDataTable({
  caption,
  onModelChange,
  columns,
  rows,
  pageSize = 10,
  selectable = true,
  onSelectionChange,
  renderCell,
  groupBy,
  editable = [],
  onEdit,
  remote,
}: Props) {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) throw Error('Invalid page size')
  if (
    groupBy !== undefined &&
    (!Number.isSafeInteger(groupBy) || groupBy < 0 || groupBy >= columns.length)
  )
    throw Error('Invalid groupBy column')
  if (editable.some((c) => !Number.isSafeInteger(c) || c < 0 || c >= columns.length))
    throw Error('Invalid editable column')
  const editableSet = new Set(editable)
  const cellLabel = (row: (string | number)[], col: number, rowIndex: number) =>
    `${columns[col] ?? ''} · ${row[0] ?? ''} (${rowIndex + 1})`

  function setup(root: HTMLElement) {
    const table = root.querySelector('table')!
    const body = table.tBodies[0]!
    const all = Array.from(body.querySelectorAll<HTMLTableRowElement>('tr[data-row]'))
    const search = root.querySelector<HTMLInputElement>('input[type=search]')!
    const header = root.querySelector<HTMLInputElement>('[data-all]')
    const status = root.querySelector('output')!
    const prev = root.querySelector<HTMLButtonElement>('[data-prev]')!
    const next = root.querySelector<HTMLButtonElement>('[data-next]')!
    const visibility = Array.from(root.querySelectorAll<HTMLInputElement>('[data-col]'))
    const selected = new Set<number>()
    const collapsed = new Set<string>()
    const data: (string | number)[][] = rows.map((r) => [...r])
    let dataDirty = false
    let page = 0,
      sort = -1,
      asc = true
    let visible: HTMLTableRowElement[] = [...all]
    let remoteRows: (string | number)[][] = rows.map((r) => [...r])
    const cells:(()=>void)[]=[]
    let displayedPage=0
    function disposeCells(){for(const release of cells.splice(0))release()}
    let remoteTotal = rows.length
    let controller: AbortController | undefined
    let requestId = 0
    let disposed = false

    const index = (tr: HTMLTableRowElement) => Number(tr.dataset.row)
    const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
    const model = createTable<(string | number)[]>({
      data,
      columns: columns.map((headerText, i) => ({
        header: headerText,
        id: String(i),
        accessorFn: (row) => row[i],
        sortingFn: (a, b) => collator.compare(String(a.original[i]), String(b.original[i])),
      })),
      state: {},
      renderFallbackValue: null,
      onStateChange: () => {},
      autoResetAll: false,
      getCoreRowModel: getCoreRowModel(),
      getFilteredRowModel: getFilteredRowModel(),
      getSortedRowModel: getSortedRowModel(),
      getPaginationRowModel: getPaginationRowModel(),
      globalFilterFn: 'includesString',
      getColumnCanGlobalFilter: () => true,
    })

    function applyVisibility() {
      const checkedCount = visibility.filter((v) => v.checked).length
      visibility.forEach((input, i) => {
        const col = i + Number(selectable)
        input.disabled = input.checked && checkedCount === 1
        for (const row of Array.from(table.rows)) {
          if (row.hasAttribute('data-group')) continue
          const cell = row.cells[col]
          if (cell) cell.hidden = !input.checked
        }
      })
      const visibleCols = Math.max(1, Number(selectable) + checkedCount)
      for (const groupRow of Array.from(body.querySelectorAll<HTMLTableRowElement>('tr[data-group]'))) {
        const td = groupRow.cells[0]
        if (td) td.colSpan = visibleCols
      }
    }

    function createGroupHeader(key: string, count: number, isCollapsed: boolean): HTMLTableRowElement {
      const tr = document.createElement('tr')
      tr.dataset.group = key
      tr.className = 'tx-group-row'
      const td = document.createElement('td')
      td.colSpan = Math.max(1, Number(selectable) + visibility.filter((v) => v.checked).length)
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'tx-btn ghost'
      btn.dataset.groupToggle = key
      btn.setAttribute('aria-expanded', String(!isCollapsed))
      btn.textContent = `${key} (${count})`
      td.append(btn)
      tr.append(td)
      return tr
    }

    function arrangeBody(rowsToShow: HTMLTableRowElement[], getRowValues: (tr: HTMLTableRowElement) => (string | number)[] | undefined, trailingHidden: HTMLTableRowElement[]) {
      for (const groupRow of Array.from(body.querySelectorAll('tr[data-group]'))) groupRow.remove()
      if (groupBy === undefined) {
        for (const tr of rowsToShow) tr.hidden = false
        for (const tr of trailingHidden) tr.hidden = true
        body.replaceChildren(...rowsToShow, ...trailingHidden)
        return
      }
      const groups = new Map<string, HTMLTableRowElement[]>()
      for (const tr of rowsToShow) {
        const values = getRowValues(tr)
        const key = String(values?.[groupBy] ?? '')
        const bucket = groups.get(key)
        if (bucket) bucket.push(tr)
        else groups.set(key, [tr])
      }
      const nodes: HTMLTableRowElement[] = []
      for (const [key, groupRows] of groups) {
        const isCollapsed = collapsed.has(key)
        nodes.push(createGroupHeader(key, groupRows.length, isCollapsed))
        for (const tr of groupRows) {
          tr.hidden = isCollapsed
          nodes.push(tr)
        }
      }
      for (const tr of trailingHidden) tr.hidden = true
      body.replaceChildren(...nodes, ...trailingHidden)
    }

    function announce() {
      if (header) {
        const n = visible.filter((tr) => selected.has(index(tr))).length
        header.disabled = !visible.length
        header.checked = !!visible.length && n === visible.length
        header.indeterminate = n > 0 && n < visible.length
      }
      const count = remote ? remoteTotal : model.getFilteredRowModel().rows.length
      const pages = Math.max(1, Math.ceil(count / pageSize))
      status.textContent =
        (count
          ? count + ' registros · Página ' + (page + 1) + ' de ' + pages
          : 'Nenhum resultado') + (selectable ? ' · ' + selected.size + ' selecionados' : '')
      prev.disabled = page === 0
      next.disabled = page >= pages - 1
    }

    function buildRemoteRow(row: (string | number)[], rowIndex: number): HTMLTableRowElement {
      const tr = document.createElement('tr')
      tr.dataset.row = String(rowIndex)
      if (selectable) {
        const th = document.createElement('th')
        th.scope = 'row'
        const cb = document.createElement('input')
        cb.type = 'checkbox'
        cb.checked = selected.has(rowIndex)
        cb.setAttribute('aria-label', 'Selecionar ' + String(row[0] ?? ''))
        th.append(cb)
        tr.append(th)
      }
      row.forEach((v, j) => {
        const td = document.createElement('td')
        if (editableSet.has(j)) {
          const input = document.createElement('input')
          input.className = 'tx-input'
          input.value = String(v)
          input.dataset.editRow = String(rowIndex)
          input.dataset.editCol = String(j)
          input.setAttribute('aria-label', cellLabel(row, j, rowIndex))
          td.append(input)
        } else if (renderCell) {
          cells.push(mount(td,()=> <span class="contents">{renderCell(v,j,rowIndex)}</span>))
        } else {
          td.textContent = String(v)
        }
        tr.append(td)
      })
      return tr
    }

    function renderRemoteRows(focusGroupKey?: string) {
      disposeCells()
      const built = remoteRows.map((row, idx) => buildRemoteRow(row, page * pageSize + idx))
      visible = built
      const byRow = new Map(built.map((tr, idx) => [tr, remoteRows[idx]]))
      arrangeBody(built, (tr) => byRow.get(tr), [])
      applyVisibility()
      announce()
      if (focusGroupKey !== undefined) restoreGroupFocus(focusGroupKey)
    }

    function restoreGroupFocus(key: string) {
      const match = Array.from(body.querySelectorAll<HTMLButtonElement>('[data-group-toggle]')).find(
        (btn) => btn.dataset.groupToggle === key,
      )
      match?.focus({ preventScroll: true })
    }

    function updateLocal(focusGroupKey?: string) {
      const state = {
        ...model.initialState,
        globalFilter: search.value.trim(),
        sorting: sort < 0 ? [] : [{ id: String(sort), desc: !asc }],
        columnVisibility: Object.fromEntries(visibility.map((el, i) => [String(i), el.checked])),
        rowSelection: Object.fromEntries(Array.from(selected, (i) => [String(i), true])),
        pagination: { pageIndex: page, pageSize },
      }
      const nextData = dataDirty ? data.map((r) => [...r]) : undefined
      dataDirty = false
      model.setOptions((prevOptions) => ({
        ...prevOptions,
        ...(nextData ? { data: nextData } : {}),
        state,
      }))
      const pages = Math.max(1, model.getPageCount())
      page = Math.max(0, Math.min(page, pages - 1))
      if (page !== state.pagination.pageIndex)
        model.setOptions((prevOptions) => ({
          ...prevOptions,
          state: { ...state, pagination: { pageIndex: page, pageSize } },
        }))
      visible = model.getRowModel().rows.map((r) => all[r.index]!)
      const visibleSet = new Set(visible)
      const trailingHidden = all.filter((tr) => !visibleSet.has(tr))
      onModelChange?.(model)
      arrangeBody(visible, (tr) => data[index(tr)], trailingHidden)
      applyVisibility()
      announce()
      if (focusGroupKey !== undefined) restoreGroupFocus(focusGroupKey)
    }

    async function loadRemote(clamped = false): Promise<void> {
      if (!remote || disposed) return
      controller?.abort()
      const currentController = new AbortController()
      controller = currentController
      const id = ++requestId
      root.setAttribute('aria-busy','true')
      body.inert=true
      if(header) header.disabled=true
      prev.disabled=next.disabled=true
      try {
        const result = await remote({
          page,
          pageSize,
          query: search.value.trim(),
          sort,
          descending: sort >= 0 && !asc,
          signal: currentController.signal,
        })
        if (disposed || id !== requestId || currentController.signal.aborted) return
        remoteTotal = Math.max(0, Math.floor(result.total))
        const pages = Math.max(1, Math.ceil(remoteTotal / pageSize))
        if (!clamped && page >= pages && page > 0) {
          page = pages - 1
          await loadRemote(true)
          return
        }
        displayedPage=page
        body.inert=false
        remoteRows = result.rows.map((r) => [...r])
        root.removeAttribute('aria-busy')
        renderRemoteRows()
      } catch {
        if (
          disposed ||
          id !== requestId ||
          currentController.signal.aborted
        )
          return
        root.removeAttribute('aria-busy')
        page=displayedPage
        body.inert=false
        announce()
        status.textContent = 'Erro ao carregar dados'
      }
    }

    function onInput(e: Event) {
      const input = e.target as HTMLInputElement
      if(body.inert&&(body.contains(input)||input===header))return
      if (input.hasAttribute('data-edit-row')) {
        const rowIdx = Number(input.dataset.editRow)
        const colIdx = Number(input.dataset.editCol)
        if (!Number.isSafeInteger(rowIdx) || !Number.isSafeInteger(colIdx)) return
        if (remote) {
          const offset = rowIdx - page * pageSize
          if (remoteRows[offset]) remoteRows[offset]![colIdx] = input.value
        } else if (data[rowIdx]) {
          data[rowIdx]![colIdx] = input.value
          dataDirty = true
        }
        onEdit?.(rowIdx, colIdx, input.value)
        return
      }
      if (input === search) {
        page = 0
        if (remote) {
          if (selected.size) {
            selected.clear()
            onSelectionChange?.([])
          }
          void loadRemote()
        } else {
          updateLocal()
        }
        return
      }
      if (input.hasAttribute('data-col')) {
        if (remote) {
          applyVisibility()
        } else {
          updateLocal()
        }
        return
      }
      if (input.type !== 'checkbox') return
      for (const tr of input === header ? visible : [input.closest('tr')!]) {
        const cb = tr.querySelector('input[type="checkbox"]') as HTMLInputElement | null
        if (!cb) continue
        cb.checked = input.checked
        if (input.checked) selected.add(index(tr))
        else selected.delete(index(tr))
      }
      if (remote) announce()
      else updateLocal()
      onSelectionChange?.([...selected])
    }

    function onChange(e: Event) {
      const input = e.target as HTMLInputElement
      if (!input.hasAttribute('data-edit-row') || remote || !dataDirty) return
      const nextData = data.map((r) => [...r])
      dataDirty = false
      model.setOptions((prevOptions) => ({ ...prevOptions, data: nextData }))
      onModelChange?.(model)
    }

    function onClick(e: Event) {
      const btn = (e.target as HTMLElement).closest('button')
      if (!btn) return
      if (btn.dataset.groupToggle !== undefined) {
        const key = btn.dataset.groupToggle
        if (collapsed.has(key)) collapsed.delete(key)
        else collapsed.add(key)
        if (remote) renderRemoteRows(key)
        else updateLocal(key)
        return
      }
      if (btn === prev) page = Math.max(0, page - 1)
      else if (btn === next) page++
      else if (btn.dataset.sort !== undefined) {
        const i = Number(btn.dataset.sort)
        asc = sort !== i || !asc
        sort = i
        page = 0
        table.querySelectorAll('th').forEach((th) => th.removeAttribute('aria-sort'))
        btn.closest('th')!.setAttribute('aria-sort', asc ? 'ascending' : 'descending')
        if (remote && selected.size) {
          selected.clear()
          onSelectionChange?.([])
        }
      } else return
      if (remote) void loadRemote()
      else updateLocal()
    }

    root.addEventListener('input', onInput)
    root.addEventListener('change', onChange)
    root.addEventListener('click', onClick)
    if (remote) {
      renderRemoteRows()
      void loadRemote()
    } else {
      updateLocal()
    }
    return () => {
      disposeCells()
      disposed = true
      controller?.abort()
      root.removeEventListener('input', onInput)
      root.removeEventListener('change', onChange)
      root.removeEventListener('click', onClick)
    }
  }

  return (
    <div class="tx-stack" ref={setup}>
      <label class="tx-field">
        Filtrar {caption}
        <input class="tx-input" type="search" />
      </label>
      <details class="tx-disclosure">
        <summary>Colunas</summary>
        {columns.map((name, i) => (
          <label class="tx-row">
            <input type="checkbox" data-col={i} checked />
            {name}
          </label>
        ))}
      </details>
      <div class="tx-scroll" tabindex={0} role="region" aria-label={caption}>
        <table class="tx-table">
          <caption>{caption}</caption>
          <thead>
            <tr>
              {selectable && (
                <th scope="col">
                  <input type="checkbox" data-all="true" aria-label="Selecionar página" />
                </th>
              )}
              {columns.map((c, i) => (
                <th scope="col">
                  <button type="button" data-sort={i} class="tx-btn ghost">
                    {c} <span aria-hidden="true">↕</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr data-row={i} hidden={i >= pageSize}>
                {selectable && (
                  <th scope="row">
                    <input type="checkbox" aria-label={'Selecionar ' + row[0]} />
                  </th>
                )}
                {row.map((v, j) => (
                  <td>
                    {editableSet.has(j) ? (
                      <input
                        class="tx-input"
                        value={String(v)}
                        data-edit-row={i}
                        data-edit-col={j}
                        aria-label={cellLabel(row, j, i)}
                      />
                    ) : renderCell ? (
                      renderCell(v, j, i)
                    ) : (
                      v
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <output aria-live="polite" />
      <div class="tx-row">
        <button type="button" data-prev="true" class="tx-btn outline">
          Anterior
        </button>
        <button type="button" data-next="true" class="tx-btn outline">
          Próxima
        </button>
      </div>
    </div>
  )
}

export const DataTable = uiComponent('data-table', renderDataTable)
