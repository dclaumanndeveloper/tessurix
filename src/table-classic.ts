// A table without a look: the state, the rows and the columns, with the names and the behaviour of @tanstack/table-core 8.
// Each group of functions is a feature, and a project may add its own.
import type { AccessorFn, AggregationFn, BuiltInAggregationFn, BuiltInFilterFn, BuiltInSortingFn, Cell, Column, ColumnDef, ColumnHelper, ColumnPinningPosition, FilterFn, Getter, GroupingColumnMode, HeaderGroup, NoInfer, Row, RowData, RowModel, SortingFn, Table, TableFeature, TableOptionsResolved, TableState, Updater } from './table-classic-types.js'

export type * from './table-classic-types.js'

// biome-ignore lint/suspicious/noExplicitAny: the names of the methods are put together here, and the types above say what comes out
type Any = any

// ---------- Small things ----------
export function functionalUpdate<T>(updater: Updater<T>, input: T): T {
  return typeof updater === 'function' ? (updater as (old: T) => T)(input) : updater
}
export function noop(): void {}
export function makeStateUpdater<K extends keyof TableState>(key: K, instance: unknown): (updater: Updater<TableState[K]>) => void {
  return (updater) => (instance as Table<Any>).setState((old) => ({ ...old, [key]: functionalUpdate(updater, old[key]) }))
}
export function isFunction<T extends (...args: Any) => Any>(value: Any): value is T {
  return value instanceof Function
}
export function isNumberArray(value: Any): value is number[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'number')
}
export function flattenBy<TNode>(nodes: TNode[], getChildren: (item: TNode) => TNode[]): TNode[] {
  const flat: TNode[] = []
  const add = (list: TNode[]) => {
    for (const node of list) {
      flat.push(node)
      const children = getChildren(node)
      if (children?.length) add(children)
    }
  }
  add(nodes)
  return flat
}
type MemoOptions<TResult> = { key: Any; debug?: (() => Any) | undefined; onChange?: ((result: TResult) => void) | undefined }
/** Runs again only when what it depends on changes. With `debugTable` and the others, tells how long it took. */
export function memo<TDeps extends readonly Any[], TDepArgs, TResult>(getDeps: (depArgs?: TDepArgs) => [...TDeps], run: (...args: NoInfer<[...TDeps]>) => TResult, options: MemoOptions<TResult>): (depArgs?: TDepArgs) => TResult {
  const { debug } = options
  const level = {
    get debugAll() {
      return debug?.()
    },
  }
  return remember(getDeps as Any, run as Any, options.key, level, 'debugAll', options.onChange as Any)
}
/** The same without an object of options, because each row has some of these. */
function remember(getDeps: (argument?: Any) => Any[], run: (...args: Any[]) => unknown, key: Any, options: Any, level: Level, onChange?: (result: Any) => void): (argument?: Any) => Any {
  let last: Any[] | undefined
  let result: unknown
  return (argument) => {
    const deps = getDeps(argument)
    if (last && last.length === deps.length) {
      let i = 0
      while (i < deps.length && deps[i] === last[i]) i++
      if (i === deps.length) return result
    }
    last = deps
    const since = key && (options.debugAll ?? options[level]) ? performance.now() : 0
    result = run(...deps)
    onChange?.(result)
    if (since) console.info(`⏱ ${(performance.now() - since).toFixed(2)} ms ${key}`)
    return result
  }
}
export function getMemoOptions(tableOptions: Partial<TableOptionsResolved<Any>>, debugLevel: 'debugAll' | 'debugCells' | 'debugTable' | 'debugColumns' | 'debugRows' | 'debugHeaders', key: string, onChange?: (result: Any) => void): { debug: () => boolean | undefined; key: string | false; onChange: ((result: Any) => void) | undefined } {
  return { debug: () => tableOptions.debugAll ?? tableOptions[debugLevel], key, onChange }
}
type Level = Parameters<typeof getMemoOptions>[1]
/** A method that remembers its answer. A row and a cell put theirs by name, because a name made here turns the object into a slow one. */
function keep(owner: Any, options: Any, level: Level, name: string, getDeps: (argument?: Any) => Any[], run: (...args: Any[]) => unknown): void {
  owner[name] = remember(getDeps, run, name, options, level)
}
const has = (from: object, key: string) => Object.hasOwn(from, key)
const upper = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** The change and the reset of one part of the state. */
function slice(table: Any, key: string, name: string, blank: () => unknown): void {
  table[`set${name}`] ??= (updater: unknown) => table.options[`on${name}Change`]?.(updater)
  table[`reset${name}`] = (toBlank?: boolean) => table[`set${name}`](toBlank ? blank() : (table.initialState?.[key] ?? blank()))
}
/** One step from the data to the rows of the page. Without its function in the options, or when the server does it, it is the step before. */
function stage(table: Any, name: string, before: string, manual: string): void {
  const own = `_get${name}RowModel`
  const option = `get${name}RowModel`
  table[option] = () => {
    if (!table[own] && table.options[option]) table[own] = table.options[option](table)
    return table.options[manual] || !table[own] ? table[before]() : table[own]()
  }
}
/** Goes back to the first page, or closes the rows, after the data changed. Not at the first drawing. */
function autoReset(table: Any, name: string, manual: string): void {
  let isReady = false
  let isQueued = false
  table[`_autoReset${name}`] = () => {
    if (!isReady) {
      table._queue(() => {
        isReady = true
      })
      return
    }
    if (isQueued || !(table.options.autoResetAll ?? table.options[`autoReset${name}`] ?? !table.options[manual])) return
    isQueued = true
    table._queue(() => {
      table[`reset${name}`]()
      isQueued = false
    })
  }
}
const checkedOf = (event: Any) => event.target?.checked
const pick = (list: Any[], ids: string[] | undefined) => (ids ?? []).map((id) => list.find((item) => item.id === id)).filter(Boolean)
/** Takes the ids out of both sides, and puts them at the end of one. */
function pinned(old: Any, ids: string[], to: unknown, sides: [string, string]): Any {
  const next: Record<string, string[]> = {}
  for (const side of sides) {
    next[side] = (old?.[side] ?? []).filter((id: string) => !ids.includes(id))
    if (side === to) next[side]!.push(...ids)
  }
  return next
}

// ---------- The functions that come with it ----------
const isBlank = (value: Any) => value === undefined || value === null || value === ''
const filter = (test: (value: Any, wanted: Any) => unknown, autoRemove: (value: Any) => boolean = isBlank): FilterFn<Any> => Object.assign((row: Row<Any>, id: string, wanted: Any) => test(row.getValue(id), wanted) as boolean, { autoRemove })
const isBlankList = (value: Any) => isBlank(value) || !value.length
const limit = (value: Any, none: number) => {
  const number = typeof value === 'number' ? value : Number.parseFloat(value)
  return value === null || Number.isNaN(number) ? none : number
}
// Without the mark, a page that uses nothing of this file would still take it.
export const filterFns: Record<BuiltInFilterFn, FilterFn<Any>> = /* @__PURE__ */ (() => ({
  includesString: filter((value, wanted) => Boolean(value?.toString()?.toLowerCase()?.includes(wanted?.toString()?.toLowerCase()))),
  includesStringSensitive: filter((value, wanted) => Boolean(value?.toString()?.includes(wanted))),
  equalsString: filter((value, wanted) => value?.toString()?.toLowerCase() === wanted?.toLowerCase()),
  arrIncludes: filter((value, wanted) => value?.includes(wanted)),
  arrIncludesAll: filter((value, wanted) => wanted.every((item: Any) => value?.includes(item)), isBlankList),
  arrIncludesSome: filter((value, wanted) => wanted.some((item: Any) => value?.includes(item)), isBlankList),
  equals: filter((value, wanted) => value === wanted),
  // biome-ignore lint/suspicious/noDoubleEquals: this is what it is for
  weakEquals: filter((value, wanted) => value == wanted),
  inNumberRange: Object.assign(
    filter(
      (value, [min, max]) => value >= min && value <= max,
      (value) => isBlank(value) || (isBlank(value[0]) && isBlank(value[1])),
    ),
    {
      resolveFilterValue: ([from, to]: Any) => {
        const min = limit(from, Number.NEGATIVE_INFINITY)
        const max = limit(to, Number.POSITIVE_INFINITY)
        return min > max ? [max, min] : [min, max]
      },
    },
  ),
}))()

export const reSplitAlphaNumeric: RegExp = /([0-9]+)/gm
const compare = (a: Any, b: Any) => (a === b ? 0 : a > b ? 1 : -1)
const textOf = (value: unknown) => (typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '')
const lowerOf = (value: unknown) => textOf(value).toLowerCase()
// A sort asks for the same text many times.
const parts = new Map<string, string[]>()
function partsOf(text: string): string[] {
  let list = parts.get(text)
  if (!list) {
    if (parts.size > 20000) parts.clear()
    list = text.split(reSplitAlphaNumeric).filter(Boolean)
    parts.set(text, list)
  }
  return list
}
/** The numbers in a text as numbers: item 2 is before item 10. */
function compareParts(textA: string, textB: string): number {
  const a = partsOf(textA)
  const b = partsOf(textB)
  const length = Math.min(a.length, b.length)
  for (let i = 0; i < length; i++) {
    const [textOfA, textOfB] = [a[i]!, b[i]!]
    const [numberA, numberB] = [Number.parseInt(textOfA, 10), Number.parseInt(textOfB, 10)]
    const noA = Number.isNaN(numberA)
    const noB = Number.isNaN(numberB)
    const order = noA && noB ? compare(textOfA, textOfB) : noA ? -1 : noB ? 1 : compare(numberA, numberB)
    if (order) return order
  }
  return a.length - b.length
}
const sorting = (of: (value: unknown) => Any, order: (a: Any, b: Any) => number): SortingFn<Any> => (rowA, rowB, id) => order(of(rowA.getValue(id)), of(rowB.getValue(id)))
const same = (value: unknown) => value
export const sortingFns: Record<BuiltInSortingFn, SortingFn<Any>> = /* @__PURE__ */ (() => ({
  alphanumeric: sorting(lowerOf, compareParts),
  alphanumericCaseSensitive: sorting(textOf, compareParts),
  text: sorting(lowerOf, compare),
  textCaseSensitive: sorting(textOf, compare),
  // Two dates of the same time are not the same object.
  datetime: sorting(same, (a, b) => (a > b ? 1 : a < b ? -1 : 0)),
  basic: sorting(same, compare),
}))()

/** The smallest and the largest, without what has no order. */
function extentOf(id: string, rows: Row<Any>[]): [Any, Any] {
  let min: Any
  let max: Any
  for (const row of rows) {
    const value: Any = row.getValue(id)
    // biome-ignore lint/suspicious/noSelfCompare: false for NaN and for a date that is not one
    if (value === null || value === undefined || !(value >= value)) continue
    if (min === undefined || min > value) min = value
    if (max === undefined || max < value) max = value
  }
  return [min, max]
}
export const aggregationFns: Record<BuiltInAggregationFn, AggregationFn<Any>> = {
  sum: (id, _, rows) => {
    let sum = 0
    for (const row of rows) {
      const value = row.getValue(id)
      if (typeof value === 'number') sum += value
    }
    return sum
  },
  min: (id, _, rows) => extentOf(id, rows)[0],
  max: (id, _, rows) => extentOf(id, rows)[1],
  extent: (id, _, rows) => extentOf(id, rows),
  mean: (id, rows) => {
    let count = 0
    let sum = 0
    for (const row of rows) {
      const value = row.getValue(id)
      const number = value === null || value === undefined ? Number.NaN : +value
      if (Number.isNaN(number)) continue
      count++
      sum += number
    }
    return count ? sum / count : undefined
  },
  median: (id, rows) => {
    const values = rows.map((row) => row.getValue(id))
    if (!values.length || !isNumberArray(values)) return
    values.sort((a, b) => a - b)
    const middle = values.length >> 1
    return values.length % 2 ? values[middle] : (values[middle - 1]! + values[middle]!) / 2
  },
  unique: (id, rows) => [...new Set(rows.map((row) => row.getValue(id)))],
  uniqueCount: (id, rows) => new Set(rows.map((row) => row.getValue(id))).size,
  count: (_, rows) => rows.length,
}
/** What a column asks for: a function, 'auto', the name of one of the project or the name of one from here. */
const choose = (asked: Any, auto: () => Any, own: Any, all: Any) => (isFunction(asked) ? asked : asked === 'auto' ? auto() : (own?.[asked] ?? all[asked]))

export function createColumnHelper<TData extends RowData>(): ColumnHelper<TData> {
  return {
    accessor: (accessor: Any, column: Any) => ({ ...column, [typeof accessor === 'function' ? 'accessorFn' : 'accessorKey']: accessor }) as Any,
    display: (column) => column as Any,
    group: (column) => column as Any,
  }
}

// ---------- Cells, rows and columns ----------
export function createCell<TData extends RowData, TValue>(table: Table<TData>, row: Row<TData>, column: Column<TData, TValue>, columnId: string): Cell<TData, TValue> {
  const cell: Any = {
    id: `${row.id}_${column.id}`,
    row,
    column,
    getValue: () => row.getValue(columnId),
    renderValue: () => cell.getValue() ?? table.options.renderFallbackValue,
  }
  cell.getContext = remember(() => [table, column, row, cell], () => ({ table, column, row, cell, getValue: cell.getValue, renderValue: cell.renderValue }), 'getContext', table.options, 'debugCells')
  for (const feature of table._features) feature.createCell?.(cell, column as Any, row, table)
  return cell
}

export const createRow = <TData extends RowData>(table: Table<TData>, id: string, original: TData, rowIndex: number, depth: number, subRows?: Row<TData>[], parentId?: string): Row<TData> => {
  const cached = (cache: Record<string, unknown>, columnId: string, read: (column: Column<TData, unknown>, get: AccessorFn<TData>) => unknown) => {
    if (has(cache, columnId)) return cache[columnId]
    const column = table.getColumn(columnId)
    if (!column?.accessorFn) return undefined
    cache[columnId] = read(column, column.accessorFn)
    return cache[columnId]
  }
  const row: Any = {
    id,
    index: rowIndex,
    original,
    depth,
    parentId,
    _valuesCache: {},
    _uniqueValuesCache: {},
    getValue: (columnId: string) => cached(row._valuesCache, columnId, (_, get) => get(row.original, rowIndex)),
    getUniqueValues: (columnId: string) => cached(row._uniqueValuesCache, columnId, ({ columnDef }) => (columnDef.getUniqueValues ? columnDef.getUniqueValues(row.original, rowIndex) : [row.getValue(columnId)])),
    renderValue: (columnId: string) => row.getValue(columnId) ?? table.options.renderFallbackValue,
    subRows: subRows ?? [],
    getLeafRows: () => flattenBy(row.subRows, (item: Any) => item.subRows),
    getParentRow: () => (row.parentId ? table.getRow(row.parentId, true) : undefined),
    getParentRows: () => {
      const parents: Row<TData>[] = []
      for (let parent = row.getParentRow(); parent; parent = parent.getParentRow()) parents.unshift(parent)
      return parents
    },
  }
  row.getAllCells = remember(() => [table.getAllLeafColumns()], (columns) => columns.map((column: Any) => createCell(table, row, column, column.id)), 'getAllCells', table.options, 'debugRows')
  row._getAllCellsByColumnId = remember(() => [row.getAllCells()], (cells) => Object.fromEntries(cells.map((cell: Any) => [cell.column.id, cell])), '_getAllCellsByColumnId', table.options, 'debugRows')
  for (const feature of table._features) feature.createRow?.(row, table)
  return row
}

export function createColumn<TData extends RowData, TValue>(table: Table<TData>, columnDef: ColumnDef<TData, TValue>, depth: number, parent?: Column<TData, TValue>): Column<TData, TValue> {
  const def: Any = { ...table._getDefaultColumnDef(), ...columnDef }
  const key = def.accessorKey
  const id = def.id ?? (key ? String(key).replaceAll('.', '_') : undefined) ?? (typeof def.header === 'string' ? def.header : undefined)
  if (!id) throw Error(def.accessorFn ? 'Columns require an id when using an accessorFn' : 'Columns require an id when using a non-string header')
  let accessorFn = def.accessorFn
  if (!accessorFn && key) {
    if (String(key).includes('.')) {
      const path = key.split('.')
      accessorFn = (original: Any) => path.reduce((value: Any, name: string) => value?.[name], original)
    } else accessorFn = (original: Any) => original[key]
  }
  const column: Any = { id: `${id}`, accessorFn, parent, depth, columnDef: def, columns: [] }
  keep(column, table.options, 'debugColumns', 'getFlatColumns', () => [true], () => [column, ...column.columns.flatMap((child: Any) => child.getFlatColumns())])
  keep(column, table.options, 'debugColumns', 'getLeafColumns', () => [table._getOrderColumnsFn()], (order) => (column.columns.length ? order(column.columns.flatMap((child: Any) => child.getLeafColumns())) : [column]))
  for (const feature of table._features) feature.createColumn?.(column, table)
  return column
}

// ---------- The headers ----------
function createHeader(table: Any, column: Any, options: Any): Any {
  const header: Any = {
    id: options.id ?? column.id,
    column,
    index: options.index,
    isPlaceholder: !!options.isPlaceholder,
    placeholderId: options.placeholderId,
    depth: options.depth,
    subHeaders: [],
    colSpan: 0,
    rowSpan: 0,
    headerGroup: null,
    getLeafHeaders: () => [...header.subHeaders.flatMap((child: Any) => child.getLeafHeaders()), header],
    getContext: () => ({ table, header, column }),
  }
  for (const feature of table._features) feature.createHeader?.(header, table)
  return header
}
/** One group for each level, from the top. A column without a group at a level has a placeholder there. */
export function buildHeaderGroups<TData extends RowData>(allColumns: Column<TData, unknown>[], columnsToGroup: Column<TData, unknown>[], table: Table<TData>, headerFamily?: 'center' | 'left' | 'right'): HeaderGroup<TData>[] {
  const depthOf = (columns: Column<TData, unknown>[]): number => 1 + Math.max(0, ...columns.map((column) => (column.columns.length && column.getIsVisible() ? depthOf(column.columns) : 0)))
  const name = (...names: unknown[]) => names.filter(Boolean).join('_')
  const groups: Any[] = []
  const deepest = depthOf(allColumns)
  let headers: Any[] = columnsToGroup.map((column, index) => createHeader(table, column, { depth: deepest, index }))
  for (let depth = deepest - 1; depth >= 0; depth--) {
    const group = { depth, id: name(headerFamily, `${depth}`), headers }
    const parents: Any[] = []
    for (const header of headers) {
      const { parent } = header.column
      const isPlaceholder = !(header.column.depth === depth && parent)
      const column = isPlaceholder ? header.column : parent
      let above = parents.at(-1)
      if (above?.column !== column) {
        above = createHeader(table, column, {
          id: name(headerFamily, depth, column.id, header.id),
          isPlaceholder,
          placeholderId: isPlaceholder ? `${parents.filter((other) => other.column === column).length}` : undefined,
          depth,
          index: parents.length,
        })
        parents.push(above)
      }
      above.subHeaders.push(header)
      header.headerGroup = group
    }
    groups.unshift(group)
    headers = parents
  }
  const span = (header: Any): number => {
    if (!header.column.getIsVisible()) return 0
    header.colSpan = header.subHeaders.length ? header.subHeaders.reduce((sum: number, child: Any) => sum + span(child), 0) : 1
    return header.colSpan
  }
  groups[0]?.headers.forEach(span)
  return groups
}
export const Headers: TableFeature = {
  createTable: (table: Any) => {
    const method = (name: string, getDeps: () => Any[], run: (...args: Any[]) => unknown) => keep(table, table.options, 'debugHeaders', name, getDeps, run)
    const base = () => [table.getAllColumns(), table.getVisibleLeafColumns()]
    const pins = () => table.getState().columnPinning
    const rest = (columns: Any[], left?: string[], right?: string[]) => columns.filter(({ id }) => !left?.includes(id) && !right?.includes(id))
    method('getHeaderGroups', () => [...base(), pins().left, pins().right], (all, leafs, left, right) => buildHeaderGroups(all, [...pick(leafs, left), ...rest(leafs, left, right), ...pick(leafs, right)], table))
    method('getCenterHeaderGroups', () => [...base(), pins().left, pins().right], (all, leafs, left, right) => buildHeaderGroups(all, rest(leafs, left, right), table, 'center'))
    for (const side of ['left', 'right'] as const) method(`get${upper(side)}HeaderGroups`, () => [...base(), pins()[side]], (all, leafs, ids) => buildHeaderGroups(all, pick(leafs, ids), table, side))
    for (const side of ['', 'Left', 'Center', 'Right']) {
      method(`get${side}FooterGroups`, () => [table[`get${side}HeaderGroups`]()], (groups) => [...groups].reverse())
      method(`get${side}FlatHeaders`, () => [table[`get${side}HeaderGroups`]()], (groups) => groups.flatMap((group: Any) => group.headers))
      if (side) method(`get${side}LeafHeaders`, () => [table[`get${side}FlatHeaders`]()], (headers) => headers.filter((header: Any) => !header.subHeaders.length))
    }
    method('getLeafHeaders', () => [table.getLeftHeaderGroups(), table.getCenterHeaderGroups(), table.getRightHeaderGroups()], (...sides) => sides.flatMap((groups) => groups[0]?.headers ?? []).flatMap((header: Any) => header.getLeafHeaders()))
  },
}

// ---------- The columns: which, in what order, on what side and how wide ----------
export function _getVisibleLeafColumns<TData extends RowData>(table: Table<TData>, position?: ColumnPinningPosition | 'center'): Column<TData, unknown>[] {
  return (table as Any)[`get${position ? upper(position) : ''}VisibleLeafColumns`]()
}
export const ColumnVisibility: TableFeature = {
  getInitialState: (state) => ({ columnVisibility: {}, ...state }),
  getDefaultOptions: (table) => ({ onColumnVisibilityChange: makeStateUpdater('columnVisibility', table) }),
  createColumn: (column, table) => {
    column.toggleVisibility = (value) => {
      if (column.getCanHide()) table.setColumnVisibility((old) => ({ ...old, [column.id]: value ?? !column.getIsVisible() }))
    }
    column.getIsVisible = () => (column.columns.length ? column.columns.some((child) => child.getIsVisible()) : table.getState().columnVisibility?.[column.id]) ?? true
    column.getCanHide = () => (column.columnDef.enableHiding ?? true) && (table.options.enableHiding ?? true)
    column.getToggleVisibilityHandler = () => (event) => column.toggleVisibility(checkedOf(event))
  },
  createRow: (row, table) => {
    row._getAllVisibleCells = remember(() => [row.getAllCells(), table.getState().columnVisibility], (cells) => cells.filter((cell: Any) => cell.column.getIsVisible()), '_getAllVisibleCells', table.options, 'debugRows')
    row.getVisibleCells = remember(() => [row.getLeftVisibleCells(), row.getCenterVisibleCells(), row.getRightVisibleCells()], (left, center, right) => [...left, ...center, ...right], 'getVisibleCells', table.options, 'debugRows')
  },
  createTable: (table: Any) => {
    const isVisible = (column: Any) => column.getIsVisible()
    for (const [name, from] of [['Flat', 'AllFlat'], ['Leaf', 'AllLeaf'], ['Left', 'LeftLeaf'], ['Right', 'RightLeaf'], ['Center', 'CenterLeaf']] as const) {
      const all = () => table[`get${from}Columns`]()
      keep(table, table.options, 'debugColumns', name === 'Flat' || name === 'Leaf' ? `getVisible${name}Columns` : `get${name}VisibleLeafColumns`, () => {
        const columns = all()
        return [columns, columns.filter(isVisible).map((column: Any) => column.id).join('_')]
      }, (columns) => columns.filter(isVisible))
    }
    slice(table, 'columnVisibility', 'ColumnVisibility', () => ({}))
    table.toggleAllColumnsVisible = (value = !table.getIsAllColumnsVisible()) => table.setColumnVisibility(Object.fromEntries(table.getAllLeafColumns().map((column: Any) => [column.id, value || !column.getCanHide()])))
    table.getIsAllColumnsVisible = () => table.getAllLeafColumns().every(isVisible)
    table.getIsSomeColumnsVisible = () => table.getAllLeafColumns().some(isVisible)
    table.getToggleAllColumnsVisibilityHandler = () => (event: unknown) => table.toggleAllColumnsVisible(checkedOf(event))
  },
}

export function orderColumns<TData extends RowData>(leafColumns: Column<TData, unknown>[], grouping: string[], groupedColumnMode?: GroupingColumnMode): Column<TData, unknown>[] {
  if (!grouping?.length || !groupedColumnMode) return leafColumns
  const rest = leafColumns.filter((column) => !grouping.includes(column.id))
  return groupedColumnMode === 'remove' ? rest : [...pick(leafColumns, grouping), ...rest]
}
export const ColumnOrdering: TableFeature = {
  getInitialState: (state) => ({ columnOrder: [], ...state }),
  getDefaultOptions: (table) => ({ onColumnOrderChange: makeStateUpdater('columnOrder', table) }),
  createColumn: (column, table) => {
    keep(column, table.options, 'debugColumns', 'getIndex', (position) => [_getVisibleLeafColumns(table, position)], (columns) => columns.findIndex((other: Any) => other.id === column.id))
    column.getIsFirstColumn = (position) => _getVisibleLeafColumns(table, position)[0]?.id === column.id
    column.getIsLastColumn = (position) => _getVisibleLeafColumns(table, position).at(-1)?.id === column.id
  },
  createTable: (table) => {
    slice(table, 'columnOrder', 'ColumnOrder', () => [])
    keep(table, table.options, 'debugTable', '_getOrderColumnsFn', () => [table.getState().columnOrder, table.getState().grouping, table.options.groupedColumnMode], (order, grouping, mode) => (columns: Any[]) => {
      if (!order?.length) return orderColumns(columns, grouping, mode)
      const rest = [...columns]
      const first: Any[] = []
      for (const id of order) {
        const at = rest.findIndex((column) => column.id === id)
        if (at >= 0) first.push(...rest.splice(at, 1))
      }
      return orderColumns([...first, ...rest], grouping, mode)
    })
  },
}

const noColumnPins = () => ({ left: [], right: [] })
export const ColumnPinning: TableFeature = {
  getInitialState: (state) => ({ columnPinning: noColumnPins(), ...state }),
  getDefaultOptions: (table) => ({ onColumnPinningChange: makeStateUpdater('columnPinning', table) }),
  createColumn: (column, table) => {
    const leafIds = () => column.getLeafColumns().map(({ id }) => id)
    column.pin = (position) => {
      const ids = leafIds()
      table.setColumnPinning((old) => pinned(old, ids, position, ['left', 'right']))
    }
    column.getCanPin = () => column.getLeafColumns().some(({ columnDef }) => (columnDef.enablePinning ?? true) && (table.options.enableColumnPinning ?? table.options.enablePinning ?? true))
    column.getIsPinned = () => {
      const ids = leafIds()
      const { left, right } = table.getState().columnPinning
      return ids.some((id) => left?.includes(id)) ? 'left' : ids.some((id) => right?.includes(id)) ? 'right' : false
    }
    column.getPinnedIndex = () => {
      const position = column.getIsPinned()
      return position ? (table.getState().columnPinning[position]?.indexOf(column.id) ?? -1) : 0
    }
  },
  createRow: (row: Any, table) => {
    const pins = () => table.getState().columnPinning
    row.getCenterVisibleCells = remember(() => [row._getAllVisibleCells(), pins().left, pins().right], (cells, left, right) => cells.filter(({ column }: Any) => !left?.includes(column.id) && !right?.includes(column.id)), 'getCenterVisibleCells', table.options, 'debugRows')
    const cellsOf = (side: 'left' | 'right') => (cells: Any[], ids?: string[]) =>
      (ids ?? []).flatMap((id) => {
        const cell = cells.find(({ column }) => column.id === id)
        return cell ? [{ ...cell, position: side }] : []
      })
    row.getLeftVisibleCells = remember(() => [row._getAllVisibleCells(), pins().left], cellsOf('left'), 'getLeftVisibleCells', table.options, 'debugRows')
    row.getRightVisibleCells = remember(() => [row._getAllVisibleCells(), pins().right], cellsOf('right'), 'getRightVisibleCells', table.options, 'debugRows')
  },
  createTable: (table: Any) => {
    const pins = () => table.getState().columnPinning
    slice(table, 'columnPinning', 'ColumnPinning', noColumnPins)
    table.getIsSomeColumnsPinned = (position?: 'left' | 'right') => Boolean(position ? pins()[position]?.length : pins().left?.length || pins().right?.length)
    for (const side of ['left', 'right']) keep(table, table.options, 'debugColumns', `get${upper(side)}LeafColumns`, () => [table.getAllLeafColumns(), pins()[side]], pick)
    keep(table, table.options, 'debugColumns', 'getCenterLeafColumns', () => [table.getAllLeafColumns(), pins().left, pins().right], (columns, left, right) => columns.filter(({ id }: Any) => !left?.includes(id) && !right?.includes(id)))
  },
}

export const defaultColumnSizing: { size: number; minSize: number; maxSize: number } = { size: 150, minSize: 20, maxSize: 9_007_199_254_740_991 }
const noSizingInfo = () => ({ startOffset: null, startSize: null, deltaOffset: null, deltaPercentage: null, isResizingColumn: false, columnSizingStart: [] }) as TableState['columnSizingInfo']
/** Every browser of today has it. */
export function passiveEventSupported(): boolean {
  return typeof window !== 'undefined'
}
const isTouch = (event: Any): event is TouchEvent => event.type === 'touchstart'
export const ColumnSizing: TableFeature = {
  getDefaultColumnDef: () => defaultColumnSizing,
  getInitialState: (state) => ({ columnSizing: {}, columnSizingInfo: noSizingInfo(), ...state }),
  getDefaultOptions: (table) => ({ columnResizeMode: 'onEnd', columnResizeDirection: 'ltr', onColumnSizingChange: makeStateUpdater('columnSizing', table), onColumnSizingInfoChange: makeStateUpdater('columnSizingInfo', table) }),
  createColumn: (column, table) => {
    const { size, minSize, maxSize } = defaultColumnSizing
    column.getSize = () => {
      const { columnDef } = column
      return Math.min(Math.max(columnDef.minSize ?? minSize, table.getState().columnSizing[column.id] ?? columnDef.size ?? size), columnDef.maxSize ?? maxSize)
    }
    const sum = (name: 'getStart' | 'getAfter', part: (columns: Column<Any>[], index: number) => Column<Any>[]) =>
      keep(column, table.options, 'debugColumns', name, (position) => [position, _getVisibleLeafColumns(table, position), table.getState().columnSizing], (position, columns) => part(columns, column.getIndex(position)).reduce((total, other) => total + other.getSize(), 0))
    sum('getStart', (columns, index) => columns.slice(0, index))
    sum('getAfter', (columns, index) => columns.slice(index + 1))
    column.resetSize = () => table.setColumnSizing(({ [column.id]: _, ...rest }) => rest)
    column.getCanResize = () => (column.columnDef.enableResizing ?? true) && (table.options.enableColumnResizing ?? true)
    column.getIsResizing = () => table.getState().columnSizingInfo.isResizingColumn === column.id
  },
  createHeader: (header, table) => {
    header.getSize = () => header.getLeafHeaders().reduce((sum, leaf) => (leaf.subHeaders.length ? sum : sum + leaf.column.getSize()), 0)
    header.getStart = () => {
      const before = header.index > 0 ? header.headerGroup.headers[header.index - 1]! : undefined
      return before ? before.getStart() + before.getSize() : 0
    }
    header.getResizeHandler = (givenDocument) => {
      const column = table.getColumn(header.column.id)
      const canResize = column?.getCanResize()
      return (event: Any) => {
        if (!column || !canResize) return
        event.persist?.()
        const byTouch = isTouch(event)
        if (byTouch && event.touches.length > 1) return
        const startSize = header.getSize()
        const columnSizingStart = header.getLeafHeaders().map((leaf): [string, number] => [leaf.column.id, leaf.column.getSize()])
        const startOffset = byTouch ? Math.round(event.touches[0]!.clientX) : event.clientX
        const sizes: Record<string, number> = {}
        const move = (x: number | undefined, isEnd = false) => {
          if (typeof x !== 'number') return
          table.setColumnSizingInfo((old) => {
            const deltaOffset = (x - (old?.startOffset ?? 0)) * (table.options.columnResizeDirection === 'rtl' ? -1 : 1)
            const deltaPercentage = Math.max(deltaOffset / (old?.startSize ?? 0), -0.999999)
            for (const [id, size] of old.columnSizingStart) sizes[id] = Math.round(Math.max(size + size * deltaPercentage, 0) * 100) / 100
            return { ...old, deltaOffset, deltaPercentage }
          })
          if (isEnd || table.options.columnResizeMode === 'onChange') table.setColumnSizing((old) => ({ ...old, ...sizes }))
        }
        const page = givenDocument || (typeof document === 'undefined' ? null : document)
        const xOf = (now: Any): number | undefined => (byTouch ? now.touches[0]?.clientX : now.clientX)
        const hold = (now: Event) => {
          if (!byTouch || !now.cancelable) return
          now.preventDefault()
          now.stopPropagation()
        }
        const onMove = (now: Event) => {
          hold(now)
          move(xOf(now))
        }
        const names = byTouch ? ['touchmove', 'touchend'] : ['mousemove', 'mouseup']
        const onEnd = (now: Event) => {
          page?.removeEventListener(names[0]!, onMove)
          page?.removeEventListener(names[1]!, onEnd)
          hold(now)
          move(xOf(now), true)
          table.setColumnSizingInfo((old) => ({ ...old, ...noSizingInfo() }))
        }
        page?.addEventListener(names[0]!, onMove, { passive: false })
        page?.addEventListener(names[1]!, onEnd, { passive: false })
        table.setColumnSizingInfo((old) => ({ ...old, startOffset, startSize, deltaOffset: 0, deltaPercentage: 0, columnSizingStart, isResizingColumn: column.id }))
      }
    }
  },
  createTable: (table: Any) => {
    slice(table, 'columnSizing', 'ColumnSizing', () => ({}))
    table.setColumnSizingInfo = (updater: unknown) => table.options.onColumnSizingInfoChange?.(updater)
    table.resetHeaderSizeInfo = (toBlank?: boolean) => table.setColumnSizingInfo(toBlank ? noSizingInfo() : (table.initialState.columnSizingInfo ?? noSizingInfo()))
    for (const side of ['', 'Left', 'Center', 'Right']) table[`get${side}TotalSize`] = () => (table[`get${side}HeaderGroups`]()[0]?.headers ?? []).reduce((sum: number, header: Any) => sum + header.getSize(), 0)
  },
}

// ---------- Filters ----------
const EVERY = '__global__'
export function shouldAutoRemoveFilter<TData extends RowData>(filterFn?: FilterFn<TData>, value?: Any, column?: Column<TData, unknown>): boolean {
  return filterFn?.autoRemove?.(value, column) || value === undefined || value === ''
}
/** The rows and the values that the other filters leave, for the options of a filter. */
function facets(owner: Any, table: Any, id: string, name: string, getRows: (own: Any) => unknown): void {
  const make = (what: string) => {
    owner[`_get${name}${what}`] = table.options[`getFaceted${what}`]?.(table, id)
    return () => owner[`_get${name}${what}`]
  }
  const rows = make('RowModel')
  const unique = make('UniqueValues')
  const range = make('MinMaxValues')
  owner[`get${name}RowModel`] = () => getRows(rows())
  owner[`get${name}UniqueValues`] = () => unique()?.() ?? new Map()
  owner[`get${name}MinMaxValues`] = () => range()?.()
}
export const ColumnFaceting: TableFeature = {
  createColumn: (column, table) => facets(column, table, column.id, 'Faceted', (own) => (own ? own() : table.getPreFilteredRowModel())),
}
export const GlobalFaceting: TableFeature = {
  createTable: (table) => facets(table, table, EVERY, 'GlobalFaceted', (own) => (own && !table.options.manualFiltering ? own() : table.getPreFilteredRowModel())),
}
export const ColumnFiltering: TableFeature = {
  getDefaultColumnDef: () => ({ filterFn: 'auto' }),
  getInitialState: (state) => ({ columnFilters: [], ...state }),
  getDefaultOptions: (table) => ({ onColumnFiltersChange: makeStateUpdater('columnFilters', table), filterFromLeafRows: false, maxLeafRowFilterDepth: 100 }),
  createColumn: (column, table) => {
    const filters = () => table.getState().columnFilters
    column.getAutoFilterFn = () => {
      const value = table.getCoreRowModel().flatRows[0]?.getValue(column.id)
      if (typeof value === 'string') return filterFns.includesString
      if (typeof value === 'number') return filterFns.inNumberRange
      return typeof value === 'boolean' || (value !== null && typeof value === 'object') ? filterFns.equals : filterFns.weakEquals
    }
    column.getFilterFn = () => choose(column.columnDef.filterFn, column.getAutoFilterFn, table.options.filterFns, filterFns)
    column.getCanFilter = () => (column.columnDef.enableColumnFilter ?? true) && (table.options.enableColumnFilters ?? true) && (table.options.enableFilters ?? true) && !!column.accessorFn
    column.getIsFiltered = () => column.getFilterIndex() > -1
    column.getFilterValue = () => filters()?.find(({ id }) => id === column.id)?.value
    column.getFilterIndex = () => filters()?.findIndex(({ id }) => id === column.id) ?? -1
    column.setFilterValue = (updater) =>
      table.setColumnFilters((old = []) => {
        const before = old.find(({ id }) => id === column.id)
        const value = functionalUpdate(updater, before?.value)
        if (shouldAutoRemoveFilter(column.getFilterFn(), value, column)) return old.filter(({ id }) => id !== column.id)
        const next = { id: column.id, value }
        return before ? old.map((item) => (item.id === column.id ? next : item)) : [...old, next]
      })
  },
  createRow: (row) => {
    row.columnFilters = {}
    row.columnFiltersMeta = {}
  },
  createTable: (table) => {
    table.setColumnFilters = (updater) => {
      const columns = table.getAllLeafColumns()
      table.options.onColumnFiltersChange?.((old) =>
        functionalUpdate(updater, old)?.filter(({ id, value }) => {
          const column = columns.find((other) => other.id === id)
          return !column || !shouldAutoRemoveFilter(column.getFilterFn(), value, column)
        }),
      )
    }
    slice(table, 'columnFilters', 'ColumnFilters', () => [])
    table.getPreFilteredRowModel = () => table.getCoreRowModel()
    stage(table, 'Filtered', 'getPreFilteredRowModel', 'manualFiltering')
  },
}
export const GlobalFiltering: TableFeature = {
  getInitialState: (state) => ({ globalFilter: undefined, ...state }),
  getDefaultOptions: (table) => ({
    onGlobalFilterChange: makeStateUpdater('globalFilter', table),
    globalFilterFn: 'auto',
    getColumnCanGlobalFilter: (column) => ['string', 'number'].includes(typeof table.getCoreRowModel().flatRows[0]?._getAllCellsByColumnId()[column.id]?.getValue()),
  }),
  createColumn: (column, table) => {
    column.getCanGlobalFilter = () => (column.columnDef.enableGlobalFilter ?? true) && (table.options.enableGlobalFilter ?? true) && (table.options.enableFilters ?? true) && (table.options.getColumnCanGlobalFilter?.(column) ?? true) && !!column.accessorFn
  },
  createTable: (table) => {
    table.getGlobalAutoFilterFn = () => filterFns.includesString
    table.getGlobalFilterFn = () => choose(table.options.globalFilterFn, table.getGlobalAutoFilterFn, table.options.filterFns, filterFns)
    slice(table, 'globalFilter', 'GlobalFilter', () => undefined)
  },
}

// ---------- Order, groups, open rows, pages, fixed rows and chosen rows ----------
export const RowSorting: TableFeature = {
  getInitialState: (state) => ({ sorting: [], ...state }),
  getDefaultColumnDef: () => ({ sortingFn: 'auto', sortUndefined: 1 }),
  getDefaultOptions: (table) => ({ onSortingChange: makeStateUpdater('sorting', table), isMultiSortEvent: (event: Any) => event.shiftKey }),
  createColumn: (column, table) => {
    const entry = () => table.getState().sorting?.find(({ id }) => id === column.id)
    column.getAutoSortingFn = () => {
      let isText = false
      for (const row of table.getFilteredRowModel().flatRows.slice(10)) {
        const value = row.getValue(column.id)
        if (Object.prototype.toString.call(value) === '[object Date]') return sortingFns.datetime
        if (typeof value !== 'string') continue
        isText = true
        if (/[0-9]/.test(value)) return sortingFns.alphanumeric
      }
      return isText ? sortingFns.text : sortingFns.basic
    }
    column.getAutoSortDir = () => (typeof table.getFilteredRowModel().flatRows[0]?.getValue(column.id) === 'string' ? 'asc' : 'desc')
    column.getSortingFn = () => choose(column.columnDef.sortingFn, column.getAutoSortingFn, table.options.sortingFns, sortingFns)
    column.toggleSorting = (desc, multi) => {
      const next = column.getNextSortingOrder()
      const isAsked = desc !== undefined && desc !== null
      const sort = { id: column.id, desc: isAsked ? desc : next === 'desc' }
      table.setSorting((old = []) => {
        const has = old?.some(({ id }) => id === column.id)
        const isMulti = old?.length && column.getCanMultiSort() && multi
        if (isMulti && !has) return [...old, sort].slice(-(table.options.maxMultiSortColCount ?? old.length + 1) || old.length + 1)
        if (!has || (!isMulti && old.at(-1)!.id !== column.id)) return [sort]
        return isAsked || next ? old.map((item) => (item.id === column.id ? { ...item, desc: sort.desc } : item)) : old.filter(({ id }) => id !== column.id)
      })
    }
    column.getFirstSortDir = () => ((column.columnDef.sortDescFirst ?? table.options.sortDescFirst ?? column.getAutoSortDir() === 'desc') ? 'desc' : 'asc')
    // biome-ignore lint/suspicious/noExplicitAny: the argument is not in the types of the original
    column.getNextSortingOrder = ((multi?: any) => {
      const first = column.getFirstSortDir()
      const now = column.getIsSorted()
      if (!now) return first
      if (now !== first && (table.options.enableSortingRemoval ?? true) && (!multi || (table.options.enableMultiRemove ?? true))) return false
      return now === 'desc' ? 'asc' : 'desc'
    }) as typeof column.getNextSortingOrder
    column.getCanSort = () => (column.columnDef.enableSorting ?? true) && (table.options.enableSorting ?? true) && !!column.accessorFn
    column.getCanMultiSort = () => column.columnDef.enableMultiSort ?? table.options.enableMultiSort ?? !!column.accessorFn
    column.getIsSorted = () => {
      const sort = entry()
      return sort ? (sort.desc ? 'desc' : 'asc') : false
    }
    column.getSortIndex = () => table.getState().sorting?.findIndex(({ id }) => id === column.id) ?? -1
    column.clearSorting = () => table.setSorting((old) => (old ?? []).filter(({ id }) => id !== column.id))
    column.getToggleSortingHandler = () => {
      const canSort = column.getCanSort()
      return (event: Any) => {
        if (!canSort) return
        event.persist?.()
        column.toggleSorting(undefined, column.getCanMultiSort() ? table.options.isMultiSortEvent?.(event) : false)
      }
    }
  },
  createTable: (table) => {
    slice(table, 'sorting', 'Sorting', () => [])
    table.getPreSortedRowModel = () => table.getGroupedRowModel()
    stage(table, 'Sorted', 'getPreSortedRowModel', 'manualSorting')
  },
}

export const ColumnGrouping: TableFeature = {
  getDefaultColumnDef: () => ({ aggregatedCell: (props) => (props.getValue() as Any)?.toString?.() ?? null, aggregationFn: 'auto' }),
  getInitialState: (state) => ({ grouping: [], ...state }),
  getDefaultOptions: (table) => ({ onGroupingChange: makeStateUpdater('grouping', table), groupedColumnMode: 'reorder' }),
  createColumn: (column, table) => {
    column.toggleGrouping = () => table.setGrouping((old) => (old?.includes(column.id) ? old.filter((id) => id !== column.id) : [...(old ?? []), column.id]))
    column.getCanGroup = () => (column.columnDef.enableGrouping ?? true) && (table.options.enableGrouping ?? true) && (!!column.accessorFn || !!column.columnDef.getGroupingValue)
    column.getIsGrouped = () => table.getState().grouping?.includes(column.id)
    column.getGroupedIndex = () => table.getState().grouping?.indexOf(column.id)
    column.getToggleGroupingHandler = () => {
      const canGroup = column.getCanGroup()
      return () => {
        if (canGroup) column.toggleGrouping()
      }
    }
    column.getAutoAggregationFn = () => {
      const value = table.getCoreRowModel().flatRows[0]?.getValue(column.id)
      return typeof value === 'number' ? aggregationFns.sum : Object.prototype.toString.call(value) === '[object Date]' ? aggregationFns.extent : undefined
    }
    column.getAggregationFn = () => choose(column.columnDef.aggregationFn, column.getAutoAggregationFn, table.options.aggregationFns, aggregationFns)
  },
  createTable: (table) => {
    slice(table, 'grouping', 'Grouping', () => [])
    table.getPreGroupedRowModel = () => table.getFilteredRowModel()
    stage(table, 'Grouped', 'getPreGroupedRowModel', 'manualGrouping')
  },
  createRow: (row, table) => {
    row.getIsGrouped = () => !!row.groupingColumnId
    row.getGroupingValue = (columnId) => {
      if (has(row._groupingValuesCache, columnId)) return row._groupingValuesCache[columnId]
      const get = table.getColumn(columnId)?.columnDef.getGroupingValue
      if (!get) return row.getValue(columnId)
      row._groupingValuesCache[columnId] = get(row.original)
      return row._groupingValuesCache[columnId]
    }
    row._groupingValuesCache = {}
  },
  createCell: (cell, column, row) => {
    cell.getIsGrouped = () => column.getIsGrouped() && column.id === row.groupingColumnId
    cell.getIsPlaceholder = () => !cell.getIsGrouped() && column.getIsGrouped()
    cell.getIsAggregated = () => !cell.getIsGrouped() && !cell.getIsPlaceholder() && !!row.subRows?.length
  },
}

export const RowExpanding: TableFeature = {
  getInitialState: (state) => ({ expanded: {}, ...state }),
  getDefaultOptions: (table) => ({ onExpandedChange: makeStateUpdater('expanded', table), paginateExpandedRows: true }),
  createTable: (table) => {
    const now = () => table.getState().expanded
    slice(table, 'expanded', 'Expanded', () => ({}))
    autoReset(table, 'Expanded', 'manualExpanding')
    table.toggleAllRowsExpanded = (expanded) => table.setExpanded((expanded ?? !table.getIsAllRowsExpanded()) ? true : {})
    table.getCanSomeRowsExpand = () => table.getPrePaginationRowModel().flatRows.some((row) => row.getCanExpand())
    table.getToggleAllRowsExpandedHandler = () => (event: Any) => {
      event.persist?.()
      table.toggleAllRowsExpanded()
    }
    table.getIsSomeRowsExpanded = () => now() === true || Object.values(now()).some(Boolean)
    table.getIsAllRowsExpanded = () => (typeof now() === 'boolean' ? now() === true : Object.keys(now()).length > 0 && table.getRowModel().flatRows.every((row) => row.getIsExpanded()))
    table.getExpandedDepth = () => Object.keys(now() === true ? table.getRowModel().rowsById : now()).reduce((depth, id) => Math.max(depth, id.split('.').length), 0)
    table.getPreExpandedRowModel = () => table.getSortedRowModel()
    stage(table, 'Expanded', 'getPreExpandedRowModel', 'manualExpanding')
  },
  createRow: (row, table) => {
    row.toggleExpanded = (expanded) =>
      table.setExpanded((old) => {
        const isOpen = old === true || !!old?.[row.id]
        if (isOpen === (expanded ?? !isOpen)) return old
        const { [row.id]: _, ...rest } = old === true ? Object.fromEntries(Object.keys(table.getRowModel().rowsById).map((id) => [id, true])) : old
        return isOpen ? rest : { ...rest, [row.id]: true }
      })
    row.getIsExpanded = () => {
      const expanded = table.getState().expanded
      return !!(table.options.getIsRowExpanded?.(row) ?? (expanded === true || expanded?.[row.id]))
    }
    row.getCanExpand = () => table.options.getRowCanExpand?.(row) ?? ((table.options.enableExpanding ?? true) && !!row.subRows?.length)
    row.getIsAllParentsExpanded = () => {
      let isOpen = true
      for (let now = row; isOpen && now.parentId; ) {
        now = table.getRow(now.parentId, true)
        isOpen = now.getIsExpanded()
      }
      return isOpen
    }
    row.getToggleExpandedHandler = () => {
      const canExpand = row.getCanExpand()
      return () => {
        if (canExpand) row.toggleExpanded()
      }
    }
  },
}

const firstPage = () => ({ pageIndex: 0, pageSize: 10 })
export const RowPagination: TableFeature = {
  getInitialState: (state) => ({ ...state, pagination: { ...firstPage(), ...state?.pagination } }) as Any,
  getDefaultOptions: (table) => ({ onPaginationChange: makeStateUpdater('pagination', table) }),
  createTable: (table) => {
    const now = () => table.getState().pagination
    autoReset(table, 'PageIndex', 'manualPagination')
    table.setPagination = (updater) => table.options.onPaginationChange?.((old) => functionalUpdate(updater, old))
    slice(table, 'pagination', 'Pagination', firstPage)
    table.setPageIndex = (updater) =>
      table.setPagination((old) => {
        const { pageCount } = table.options
        const last = pageCount === undefined || pageCount === -1 ? Number.MAX_SAFE_INTEGER : pageCount - 1
        return { ...old, pageIndex: Math.max(0, Math.min(functionalUpdate(updater, old.pageIndex), last)) }
      })
    table.resetPageIndex = (toBlank) => table.setPageIndex(toBlank ? 0 : (table.initialState?.pagination?.pageIndex ?? 0))
    table.resetPageSize = (toBlank) => table.setPageSize(toBlank ? 10 : (table.initialState?.pagination?.pageSize ?? 10))
    // The first row of the page stays in the page.
    table.setPageSize = (updater) =>
      table.setPagination((old) => {
        const pageSize = Math.max(1, functionalUpdate(updater, old.pageSize))
        return { ...old, pageIndex: Math.floor((old.pageSize * old.pageIndex) / pageSize), pageSize }
      })
    table.setPageCount = (updater) =>
      table.setPagination((old) => {
        const pageCount = functionalUpdate(updater, table.options.pageCount ?? -1)
        return { ...old, pageCount: typeof pageCount === 'number' ? Math.max(-1, pageCount) : pageCount }
      })
    keep(table, table.options, 'debugTable', 'getPageOptions', () => [table.getPageCount()], (count) => (count > 0 ? Array.from({ length: count }, (_, index) => index) : []))
    table.getCanPreviousPage = () => now().pageIndex > 0
    table.getCanNextPage = () => {
      const count = table.getPageCount()
      return count === -1 || (count !== 0 && now().pageIndex < count - 1)
    }
    table.previousPage = () => table.setPageIndex((old) => old - 1)
    table.nextPage = () => table.setPageIndex((old) => old + 1)
    table.firstPage = () => table.setPageIndex(0)
    table.lastPage = () => table.setPageIndex(table.getPageCount() - 1)
    table.getPrePaginationRowModel = () => table.getExpandedRowModel()
    stage(table, 'Pagination', 'getPrePaginationRowModel', 'manualPagination')
    table.getPageCount = () => table.options.pageCount ?? Math.ceil(table.getRowCount() / now().pageSize)
    table.getRowCount = () => table.options.rowCount ?? table.getPrePaginationRowModel().rows.length
  },
}

const noRowPins = () => ({ top: [], bottom: [] })
export const RowPinning: TableFeature = {
  getInitialState: (state) => ({ rowPinning: noRowPins(), ...state }),
  getDefaultOptions: (table) => ({ onRowPinningChange: makeStateUpdater('rowPinning', table) }),
  createRow: (row, table) => {
    row.pin = (position, withLeafs, withParents) => {
      const ids = [...new Set([...(withParents ? row.getParentRows() : []), row, ...(withLeafs ? row.getLeafRows() : [])].map(({ id }) => id))]
      table.setRowPinning((old) => pinned(old, ids, position, ['top', 'bottom']))
    }
    row.getCanPin = () => {
      const { enableRowPinning, enablePinning } = table.options
      return typeof enableRowPinning === 'function' ? enableRowPinning(row) : (enableRowPinning ?? enablePinning ?? true)
    }
    row.getIsPinned = () => {
      const { top, bottom } = table.getState().rowPinning
      return top?.includes(row.id) ? 'top' : bottom?.includes(row.id) ? 'bottom' : false
    }
    row.getPinnedIndex = () => {
      const position = row.getIsPinned()
      return position ? ((position === 'top' ? table.getTopRows() : table.getBottomRows())?.findIndex(({ id }) => id === row.id) ?? -1) : -1
    }
  },
  createTable: (table) => {
    const pins = () => table.getState().rowPinning
    slice(table, 'rowPinning', 'RowPinning', noRowPins)
    table.getIsSomeRowsPinned = (position) => Boolean(position ? pins()[position]?.length : pins().top?.length || pins().bottom?.length)
    table._getPinnedRows = (visibleRows, ids, position) =>
      (ids ?? []).flatMap((id) => {
        const row = (table.options.keepPinnedRows ?? true) ? table.getRow(id, true) : visibleRows.find((other) => other.id === id)
        return row && (!(table.options.keepPinnedRows ?? true) || row.getIsAllParentsExpanded()) ? [{ ...row, position }] : []
      })
    for (const side of ['top', 'bottom'] as const) keep(table, table.options, 'debugRows', `get${upper(side)}Rows`, () => [table.getRowModel().rows, pins()[side]], (rows, ids) => table._getPinnedRows(rows, ids, side))
    keep(table, table.options, 'debugRows', 'getCenterRows', () => [table.getRowModel().rows, pins().top, pins().bottom], (rows, top, bottom) => {
      const fixed = new Set([...(top ?? []), ...(bottom ?? [])])
      return rows.filter(({ id }: Any) => !fixed.has(id))
    })
  },
}

export function isRowSelected<TData extends RowData>(row: Row<TData>, selection: Record<string, boolean>): boolean {
  return selection[row.id] ?? false
}
export function isSubRowSelected<TData extends RowData>(row: Row<TData>, selection: Record<string, boolean>, table: Table<TData>): boolean | 'some' | 'all' {
  if (!row.subRows?.length) return false
  let isAll = true
  let isSome = false
  for (const child of row.subRows) {
    if (child.getCanSelect()) {
      if (isRowSelected(child, selection)) isSome = true
      else isAll = false
    }
    if (child.subRows?.length) {
      const below = isSubRowSelected(child, selection, table)
      isSome ||= !!below
      isAll &&= below === 'all'
    }
    if (isSome && !isAll) break
  }
  return isAll ? 'all' : isSome ? 'some' : false
}
/** Only the chosen rows, with the ones below them that are chosen too. */
export function selectRowsFn<TData extends RowData>(table: Table<TData>, rowModel: RowModel<TData>): RowModel<TData> {
  const selection = table.getState().rowSelection
  const flatRows: Row<TData>[] = []
  const rowsById: Record<string, Row<TData>> = {}
  const add = (rows: Row<TData>[]): Row<TData>[] =>
    rows.flatMap((row) => {
      const isSelected = isRowSelected(row, selection)
      if (isSelected) {
        flatRows.push(row)
        rowsById[row.id] = row
      }
      const next = row.subRows?.length ? { ...row, subRows: add(row.subRows) } : row
      return isSelected ? [next] : []
    })
  return { rows: add(rowModel.rows), flatRows, rowsById }
}
function selectRow(selection: Record<string, boolean>, id: string, value: boolean, withChildren: boolean, table: Any): void {
  const row = table.getRow(id, true)
  if (value) {
    if (!row.getCanMultiSelect()) for (const key of Object.keys(selection)) delete selection[key]
    if (row.getCanSelect()) selection[id] = true
  } else delete selection[id]
  if (withChildren && row.subRows?.length && row.getCanSelectSubRows()) for (const child of row.subRows) selectRow(selection, child.id, value, withChildren, table)
}
export const RowSelection: TableFeature = {
  getInitialState: (state) => ({ rowSelection: {}, ...state }),
  getDefaultOptions: (table) => ({ onRowSelectionChange: makeStateUpdater('rowSelection', table), enableRowSelection: true, enableMultiRowSelection: true, enableSubRowSelection: true }),
  createTable: (table: Any) => {
    const now = () => table.getState().rowSelection
    const canSelect = (row: Any) => row.getCanSelect()
    slice(table, 'rowSelection', 'RowSelection', () => ({}))
    table.toggleAllRowsSelected = (value?: boolean) =>
      table.setRowSelection((old: Any) => {
        const selection = { ...old }
        const isOn = value ?? !table.getIsAllRowsSelected()
        for (const row of table.getPreGroupedRowModel().flatRows) {
          if (!isOn) delete selection[row.id]
          else if (canSelect(row)) selection[row.id] = true
        }
        return selection
      })
    table.toggleAllPageRowsSelected = (value?: boolean) =>
      table.setRowSelection((old: Any) => {
        const isOn = value ?? !table.getIsAllPageRowsSelected()
        const selection = { ...old }
        for (const row of table.getRowModel().rows) selectRow(selection, row.id, isOn, true, table)
        return selection
      })
    table.getPreSelectedRowModel = () => table.getCoreRowModel()
    for (const [name, from] of [['', 'Core'], ['Filtered', 'Filtered'], ['Grouped', 'Sorted']] as const)
      keep(table, table.options, 'debugTable', `get${name}SelectedRowModel`, () => [now(), table[`get${from}RowModel`]()], (selection, rowModel) => (Object.keys(selection).length ? selectRowsFn(table, rowModel) : { rows: [], flatRows: [], rowsById: {} }))
    table.getIsAllRowsSelected = () => {
      const { flatRows } = table.getFilteredRowModel()
      const selection = now()
      return Boolean(flatRows.length && Object.keys(selection).length) && flatRows.every((row: Any) => !canSelect(row) || selection[row.id])
    }
    table.getIsAllPageRowsSelected = () => {
      const rows = table.getPaginationRowModel().flatRows.filter(canSelect)
      return rows.length > 0 && rows.every((row: Any) => now()[row.id])
    }
    table.getIsSomeRowsSelected = () => {
      const count = Object.keys(now() ?? {}).length
      return count > 0 && count < table.getFilteredRowModel().flatRows.length
    }
    table.getIsSomePageRowsSelected = () => !table.getIsAllPageRowsSelected() && table.getPaginationRowModel().flatRows.some((row: Any) => canSelect(row) && (row.getIsSelected() || row.getIsSomeSelected()))
    table.getToggleAllRowsSelectedHandler = () => (event: unknown) => table.toggleAllRowsSelected(checkedOf(event))
    table.getToggleAllPageRowsSelectedHandler = () => (event: unknown) => table.toggleAllPageRowsSelected(checkedOf(event))
  },
  createRow: (row: Any, table: Any) => {
    const now = () => table.getState().rowSelection
    row.toggleSelected = (value?: boolean, options?: { selectChildren?: boolean }) => {
      const isSelected = row.getIsSelected()
      const isOn = value ?? !isSelected
      table.setRowSelection((old: Any) => {
        if (row.getCanSelect() && isSelected === isOn) return old
        const selection = { ...old }
        selectRow(selection, row.id, isOn, options?.selectChildren ?? true, table)
        return selection
      })
    }
    row.getIsSelected = () => isRowSelected(row, now())
    row.getIsSomeSelected = () => isSubRowSelected(row, now(), table) === 'some'
    row.getIsAllSubRowsSelected = () => isSubRowSelected(row, now(), table) === 'all'
    const can = (option: Any) => (typeof option === 'function' ? option(row) : (option ?? true))
    row.getCanSelect = () => can(table.options.enableRowSelection)
    row.getCanSelectSubRows = () => can(table.options.enableSubRowSelection)
    row.getCanMultiSelect = () => can(table.options.enableMultiRowSelection)
    row.getToggleSelectedHandler = () => {
      const canSelect = row.getCanSelect()
      return (event: unknown) => {
        if (canSelect) row.toggleSelected(checkedOf(event))
      }
    }
  },
}

// ---------- From the data to the rows ----------
type Model<TData extends RowData> = (table: Table<TData>) => () => RowModel<TData>
const step = (table: Any, name: string, getDeps: () => Any[], run: (...args: Any[]) => Any, onChange?: () => void): (() => Any) => memo(getDeps as Any, run, getMemoOptions(table.options, 'debugTable', name, onChange))

export function getCoreRowModel<TData extends RowData>(): Model<TData> {
  return (table: Any) =>
    step(table, 'getRowModel', () => [table.options.data], (data) => {
      const flatRows: Any[] = []
      const rowsById: Record<string, Any> = {}
      const add = (originals: Any[], depth: number, parent?: Any): Any[] => {
        const rows: Any[] = []
        for (let i = 0; i < originals.length; i++) {
          const row: Any = createRow(table, table._getRowId(originals[i], i, parent), originals[i], i, depth, undefined, parent?.id)
          flatRows.push(row)
          rowsById[row.id] = row
          rows.push(row)
          if (!table.options.getSubRows) continue
          row.originalSubRows = table.options.getSubRows(originals[i], i)
          if (row.originalSubRows?.length) row.subRows = add(row.originalSubRows, depth + 1, row)
        }
        return rows
      }
      return { rows: add(data, 0), flatRows, rowsById }
    }, () => table._autoResetPageIndex())
}

/** From the top, a row that does not pass takes the ones below it away. From the leafs, one that passes keeps the ones above it. */
function filterRows(rows: Any[], passes: (row: Any) => boolean, table: Any): Any {
  const flatRows: Any[] = []
  const rowsById: Record<string, Any> = {}
  const { filterFromLeafRows, maxLeafRowFilterDepth = 100 } = table.options
  const add = (list: Any[], depth: number): Any[] => {
    const kept: Any[] = []
    for (let row of list) {
      const isIn = passes(row)
      if (!isIn && !filterFromLeafRows) continue
      const isOpen = row.subRows?.length && depth < maxLeafRowFilterDepth
      if (isOpen || filterFromLeafRows) {
        const next: Any = createRow(table, row.id, row.original, row.index, row.depth, undefined, row.parentId)
        if (filterFromLeafRows) next.columnFilters = row.columnFilters
        if (isOpen) next.subRows = add(row.subRows, depth + 1)
        row = next
      }
      if (!isIn && !row.subRows?.length) continue
      kept.push(row)
      flatRows.push(row)
      rowsById[row.id] = row
    }
    return kept
  }
  return { rows: add(rows, 0), flatRows, rowsById }
}
const passesAll = (ids: string[]) => (row: Any) => ids.every((id) => row.columnFilters[id] !== false)

export function getFilteredRowModel<TData extends RowData>(): Model<TData> {
  return (table: Any) =>
    step(table, 'getFilteredRowModel', () => [table.getPreFilteredRowModel(), table.getState().columnFilters, table.getState().globalFilter], (rowModel, columnFilters, globalFilter) => {
      if (!rowModel.rows.length || (!columnFilters?.length && !globalFilter)) {
        for (const row of rowModel.flatRows) {
          row.columnFilters = {}
          row.columnFiltersMeta = {}
        }
        return rowModel
      }
      const ready = (id: string, filterFn: Any, value: unknown) => ({ id, filterFn, value: filterFn.resolveFilterValue?.(value) ?? value })
      const filters = (columnFilters ?? []).flatMap(({ id, value }: Any) => {
        const filterFn = table.getColumn(id)?.getFilterFn()
        return filterFn ? [ready(id, filterFn, value)] : []
      })
      const ids = (columnFilters ?? []).map(({ id }: Any) => id)
      const globalFn = table.getGlobalFilterFn()
      const everywhere = globalFilter && globalFn ? table.getAllLeafColumns().flatMap((column: Any) => (column.getCanGlobalFilter() ? [ready(column.id, globalFn, globalFilter)] : [])) : []
      if (everywhere.length) ids.push(EVERY)
      for (const row of rowModel.flatRows) {
        const test = ({ id, filterFn, value }: Any) =>
          filterFn(row, id, value, (meta: unknown) => {
            row.columnFiltersMeta[id] = meta
          })
        row.columnFilters = {}
        for (const item of filters) row.columnFilters[item.id] = test(item)
        if (everywhere.length) row.columnFilters[EVERY] = everywhere.some(test)
      }
      return filterRows(rowModel.rows, passesAll(ids), table)
    }, () => table._autoResetPageIndex())
}

export function getFacetedRowModel<TData extends RowData>(): (table: Table<TData>, columnId: string) => () => RowModel<TData> {
  return (table, columnId) =>
    step(table, 'getFacetedRowModel', () => [table.getPreFilteredRowModel(), table.getState().columnFilters, table.getState().globalFilter, table.getFilteredRowModel()], (rowModel, columnFilters, globalFilter) => {
      if (!rowModel.rows.length || (!columnFilters?.length && !globalFilter)) return rowModel
      const ids = (columnFilters ?? []).map(({ id }: Any) => id).filter((id: string) => id !== columnId)
      return filterRows(rowModel.rows, passesAll(globalFilter ? [...ids, EVERY] : ids), table)
    })
}
export function getFacetedUniqueValues<TData extends RowData>(): (table: Table<TData>, columnId: string) => () => Map<Any, number> {
  return (table, columnId) =>
    step(table, `getFacetedUniqueValues_${columnId}`, () => [table.getColumn(columnId)?.getFacetedRowModel()], (rowModel) => {
      const counts = new Map<unknown, number>()
      for (const row of rowModel?.flatRows ?? []) for (const value of row.getUniqueValues(columnId) ?? []) counts.set(value, (counts.get(value) ?? 0) + 1)
      return counts
    })
}
export function getFacetedMinMaxValues<TData extends RowData>(): (table: Table<TData>, columnId: string) => () => undefined | [number, number] {
  return (table, columnId) =>
    step(table, 'getFacetedMinMaxValues', () => [table.getColumn(columnId)?.getFacetedRowModel()], (rowModel) => {
      let min = Number.POSITIVE_INFINITY
      let max = Number.NEGATIVE_INFINITY
      let isEmpty = true
      for (const row of rowModel?.flatRows ?? []) {
        for (const value of row.getUniqueValues(columnId) ?? []) {
          const number = Number(value)
          if (Number.isNaN(number)) continue
          isEmpty = false
          if (number < min) min = number
          if (number > max) max = number
        }
      }
      return isEmpty ? undefined : [min, max]
    })
}

export function getGroupedRowModel<TData extends RowData>(): Model<TData> {
  return (table: Any) =>
    step(table, 'getGroupedRowModel', () => [table.getState().grouping, table.getPreGroupedRowModel()], (grouping, rowModel) => {
      if (!rowModel.rows.length || !grouping.length) {
        for (const row of rowModel.rows) {
          row.depth = 0
          row.parentId = undefined
        }
        return rowModel
      }
      const ids: string[] = grouping.filter((id: string) => table.getColumn(id))
      const flatRows: Any[] = []
      const rowsById: Record<string, Any> = {}
      const add = (row: Any) => {
        flatRows.push(row)
        rowsById[row.id] = row
      }
      const group = (rows: Any[], depth: number, parentId?: string): Any[] => {
        if (depth >= ids.length) {
          return rows.map((row) => {
            row.depth = depth
            add(row)
            if (row.subRows) row.subRows = group(row.subRows, depth + 1, row.id)
            return row
          })
        }
        const columnId = ids[depth]!
        const groups = new Map<string, Any[]>()
        for (const row of rows) {
          const value = `${row.getGroupingValue(columnId)}`
          const list = groups.get(value)
          if (list) list.push(row)
          else groups.set(value, [row])
        }
        return [...groups].map(([groupingValue, members], index) => {
          const id = `${parentId ? `${parentId}>` : ''}${columnId}:${groupingValue}`
          const subRows = group(members, depth + 1, id)
          for (const child of subRows) child.parentId = id
          const leafRows = depth ? flattenBy(members, (row) => row.subRows) : members
          const row: Any = createRow(table, id, leafRows[0].original, index, depth, undefined, parentId)
          const cached = (cache: Any, name: string, read: () => unknown) => {
            if (!has(cache, name)) cache[name] = read()
            return cache[name]
          }
          Object.assign(row, {
            groupingColumnId: columnId,
            groupingValue,
            subRows,
            leafRows,
            getValue: (name: string) => {
              if (ids.includes(name)) return cached(row._valuesCache, name, () => members[0].getValue(name) ?? undefined)
              if (has(row._groupingValuesCache, name)) return row._groupingValuesCache[name]
              const aggregate = table.getColumn(name)?.getAggregationFn()
              return aggregate && cached(row._groupingValuesCache, name, () => aggregate(name, leafRows, members))
            },
          })
          subRows.forEach(add)
          return row
        })
      }
      const rows = group(rowModel.rows, 0)
      rows.forEach(add)
      return { rows, flatRows, rowsById }
    }, () =>
      table._queue(() => {
        table._autoResetExpanded()
        table._autoResetPageIndex()
      }),
    )
}

export function getSortedRowModel<TData extends RowData>(): Model<TData> {
  return (table: Any) =>
    step(table, 'getSortedRowModel', () => [table.getState().sorting, table.getPreSortedRowModel()], (sort, rowModel) => {
      if (!rowModel.rows.length || !sort?.length) return rowModel
      const flatRows: Any[] = []
      const orders: Any[] = sort.flatMap(({ id, desc }: Any) => {
        const column = table.getColumn(id)
        if (!column?.getCanSort()) return []
        const { invertSorting, sortUndefined } = column.columnDef
        return [{ id, sortUndefined, sign: (desc ? -1 : 1) * (invertSorting ? -1 : 1), sortingFn: column.getSortingFn() }]
      })
      const order = (rowA: Any, rowB: Any): number => {
        for (const { id, sign, sortingFn, sortUndefined } of orders) {
          let result = 0
          if (sortUndefined) {
            const noA = rowA.getValue(id) === undefined
            const noB = rowB.getValue(id) === undefined
            if (noA || noB) {
              if (sortUndefined === 'first') return noA ? -1 : 1
              if (sortUndefined === 'last') return noA ? 1 : -1
              result = noA && noB ? 0 : noA ? sortUndefined : -sortUndefined
            }
          }
          result ||= sortingFn(rowA, rowB, id)
          if (result) return result * sign
        }
        return rowA.index - rowB.index
      }
      // A row with others below it is a new object, because their order changes. The rest stays the same object, and a memo of the page works.
      const sorted = (rows: Any[]): Any[] => {
        const next = rows.map((row) => (row.subRows?.length ? { ...row } : row)).sort(order)
        for (const row of next) {
          flatRows.push(row)
          if (row.subRows?.length) row.subRows = sorted(row.subRows)
        }
        return next
      }
      return { rows: sorted(rowModel.rows), flatRows, rowsById: rowModel.rowsById }
    }, () => table._autoResetPageIndex())
}

/** The rows below an open row come after it, as rows of the page. */
export function expandRows<TData extends RowData>(rowModel: RowModel<TData>): RowModel<TData> {
  const rows: Row<TData>[] = []
  const add = (row: Row<TData>) => {
    rows.push(row)
    if (row.subRows?.length && row.getIsExpanded()) row.subRows.forEach(add)
  }
  rowModel.rows.forEach(add)
  return { rows, flatRows: rowModel.flatRows, rowsById: rowModel.rowsById }
}
export function getExpandedRowModel<TData extends RowData>(): Model<TData> {
  return (table: Any) => step(table, 'getExpandedRowModel', () => [table.getState().expanded, table.getPreExpandedRowModel(), table.options.paginateExpandedRows], (expanded, rowModel, isPaged) => (rowModel.rows.length && isPaged && (expanded === true || Object.keys(expanded ?? {}).length) ? expandRows(rowModel) : rowModel))
}
export function getPaginationRowModel<TData extends RowData>(_options?: { initialSync: boolean }): Model<TData> {
  return (table: Any) =>
    step(table, 'getPaginationRowModel', () => [table.getState().pagination, table.getPrePaginationRowModel(), table.options.paginateExpandedRows ? undefined : table.getState().expanded], ({ pageIndex, pageSize }, rowModel) => {
      if (!rowModel.rows.length) return rowModel
      const page = { ...rowModel, rows: rowModel.rows.slice(pageSize * pageIndex, pageSize * pageIndex + pageSize) }
      const { rows, rowsById } = table.options.paginateExpandedRows ? page : expandRows<Any>(page)
      return { rows, flatRows: flattenBy<Any>(rows, (row) => row.subRows), rowsById }
    })
}

// ---------- The table ----------
const builtIn: TableFeature[] = [Headers, ColumnVisibility, ColumnOrdering, ColumnPinning, ColumnFaceting, ColumnFiltering, GlobalFaceting, GlobalFiltering, RowSorting, ColumnGrouping, RowExpanding, RowPagination, RowPinning, RowSelection, ColumnSizing]

export function createTable<TData extends RowData>(options: TableOptionsResolved<TData>): Table<TData> {
  const _features = [...builtIn, ...(options._features ?? [])]
  const table: Any = { _features }
  const defaults = Object.assign({}, ..._features.map((feature) => feature.getDefaultOptions?.(table)))
  let initialState: Any = { ...options.initialState }
  for (const feature of _features) initialState = feature.getInitialState?.(initialState) ?? initialState
  const queue: (() => void)[] = []
  const method = (name: string, getDeps: () => Any[], run: (...args: Any[]) => unknown) => keep(table, options, 'debugColumns', name, getDeps, run)
  Object.assign(table, {
    options: { ...defaults, ...options },
    initialState,
    _queue: (run: () => void) => {
      if (queue.push(run) > 1) return
      Promise.resolve()
        .then(() => {
          // What a function adds runs in this round too.
          for (let at = 0; at < queue.length; at++) queue[at]!()
        })
        .catch((error) =>
          setTimeout(() => {
            throw error
          }),
        )
        .finally(() => {
          queue.length = 0
        })
    },
    reset: () => table.setState(table.initialState),
    setOptions: (updater: Updater<Any>) => {
      const next = functionalUpdate(updater, table.options)
      table.options = table.options.mergeOptions ? table.options.mergeOptions(defaults, next) : { ...defaults, ...next }
    },
    getState: () => table.options.state,
    setState: (updater: unknown) => table.options.onStateChange?.(updater),
    _getRowId: (original: TData, index: number, parent?: Row<TData>) => table.options.getRowId?.(original, index, parent) ?? (parent ? `${parent.id}.${index}` : `${index}`),
    getCoreRowModel: () => {
      table._getCoreRowModel ??= table.options.getCoreRowModel(table)
      return table._getCoreRowModel()
    },
    getRowModel: () => table.getPaginationRowModel(),
    getRow: (id: string, searchAll?: boolean) => {
      const row = (searchAll ? table.getPrePaginationRowModel() : table.getRowModel()).rowsById[id] ?? table.getCoreRowModel().rowsById[id]
      if (!row) throw Error(`getRow could not find row with ID: ${id}`)
      return row
    },
    _getColumnDefs: () => table.options.columns,
    getColumn: (columnId: string) => table._getAllFlatColumnsById()[columnId],
  })
  method('_getDefaultColumnDef', () => [table.options.defaultColumn], (defaultColumn) => ({
    header: ({ header }: Any) => {
      const { accessorFn, accessorKey, id } = header.column.columnDef
      return accessorKey || (accessorFn ? id : null)
    },
    cell: (props: { renderValue: Getter<Any> }) => props.renderValue()?.toString?.() ?? null,
    ...Object.assign({}, ..._features.map((feature) => feature.getDefaultColumnDef?.())),
    ...defaultColumn,
  }))
  method('getAllColumns', () => [table._getColumnDefs()], (defs) => {
    const make = (list: Any[], depth: number, parent?: Any): Any[] =>
      list.map((def) => {
        const column: Any = createColumn(table, def, depth, parent)
        if (def.columns) column.columns = make(def.columns, depth + 1, column)
        return column
      })
    return make(defs, 0)
  })
  method('getAllFlatColumns', () => [table.getAllColumns()], (columns) => columns.flatMap((column: Any) => column.getFlatColumns()))
  method('_getAllFlatColumnsById', () => [table.getAllFlatColumns()], (columns) => Object.fromEntries(columns.map((column: Any) => [column.id, column])))
  method('getAllLeafColumns', () => [table.getAllColumns(), table._getOrderColumnsFn()], (columns, order) => order(columns.flatMap((column: Any) => column.getLeafColumns())))
  for (const feature of _features) feature.createTable?.(table)
  return table
}
