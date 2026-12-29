// The types of @tanstack/table-core 8, with the same names, because a project extends them with `declare module`. See NOTICE.
// biome-ignore-all lint/suspicious/noExplicitAny: the names and the types of the original
// biome-ignore-all lint/suspicious/noEmptyInterface: a project fills them
// biome-ignore-all lint/correctness/noUnusedVariables: the names of the parameters are a part of what a project extends
/** The names of the functions that come with it. */
export type BuiltInAggregationFn = 'sum' | 'min' | 'max' | 'extent' | 'mean' | 'median' | 'unique' | 'uniqueCount' | 'count'
export type BuiltInFilterFn = 'includesString' | 'includesStringSensitive' | 'equalsString' | 'arrIncludes' | 'arrIncludesAll' | 'arrIncludesSome' | 'equals' | 'weakEquals' | 'inNumberRange'
export type BuiltInSortingFn = 'alphanumeric' | 'alphanumericCaseSensitive' | 'text' | 'textCaseSensitive' | 'datetime' | 'basic'
export type ColumnHelper<TData extends RowData> = {
  accessor: <TAccessor extends AccessorFn<TData> | DeepKeys<TData>, TValue extends TAccessor extends AccessorFn<TData, infer TReturn> ? TReturn : TAccessor extends DeepKeys<TData> ? DeepValue<TData, TAccessor> : never>(accessor: TAccessor, column: TAccessor extends AccessorFn<TData> ? DisplayColumnDef<TData, TValue> : IdentifiedColumnDef<TData, TValue>) => TAccessor extends AccessorFn<TData> ? AccessorFnColumnDef<TData, TValue> : AccessorKeyColumnDef<TData, TValue>
  display: (column: DisplayColumnDef<TData>) => DisplayColumnDef<TData, unknown>
  group: (column: GroupColumnDef<TData>) => GroupColumnDef<TData, unknown>
}
export interface CellContext<TData extends RowData, TValue> {
  cell: Cell<TData, TValue>
  column: Column<TData, TValue>
  getValue: Getter<TValue>
  renderValue: Getter<TValue | null>
  row: Row<TData>
  table: Table<TData>
}
export interface CoreCell<TData extends RowData, TValue> {
  column: Column<TData, TValue>
  getContext: () => CellContext<TData, TValue>
  getValue: CellContext<TData, TValue>['getValue']
  id: string
  renderValue: CellContext<TData, TValue>['renderValue']
  row: Row<TData>
}
export interface CoreColumn<TData extends RowData, TValue> {
  accessorFn?: AccessorFn<TData, TValue> | undefined
  columnDef: ColumnDef<TData, TValue>
  columns: Column<TData, TValue>[]
  depth: number
  getFlatColumns: () => Column<TData, TValue>[]
  getLeafColumns: () => Column<TData, TValue>[]
  id: string
  parent?: Column<TData, TValue> | undefined
}
export interface CoreHeaderGroup<TData extends RowData> {
  depth: number
  headers: Header<TData, unknown>[]
  id: string
}
export interface HeaderContext<TData, TValue> {
  column: Column<TData, TValue>
  header: Header<TData, TValue>
  table: Table<TData>
}
export interface CoreHeader<TData extends RowData, TValue> {
  colSpan: number
  column: Column<TData, TValue>
  depth: number
  getContext: () => HeaderContext<TData, TValue>
  getLeafHeaders: () => Header<TData, unknown>[]
  headerGroup: HeaderGroup<TData>
  id: string
  index: number
  isPlaceholder: boolean
  placeholderId?: string | undefined
  rowSpan: number
  subHeaders: Header<TData, TValue>[]
}
export interface HeadersInstance<TData extends RowData> {
  getHeaderGroups: () => HeaderGroup<TData>[]
  getLeftHeaderGroups: () => HeaderGroup<TData>[]
  getCenterHeaderGroups: () => HeaderGroup<TData>[]
  getRightHeaderGroups: () => HeaderGroup<TData>[]
  getFooterGroups: () => HeaderGroup<TData>[]
  getLeftFooterGroups: () => HeaderGroup<TData>[]
  getCenterFooterGroups: () => HeaderGroup<TData>[]
  getRightFooterGroups: () => HeaderGroup<TData>[]
  getFlatHeaders: () => Header<TData, unknown>[]
  getLeftFlatHeaders: () => Header<TData, unknown>[]
  getCenterFlatHeaders: () => Header<TData, unknown>[]
  getRightFlatHeaders: () => Header<TData, unknown>[]
  getLeafHeaders: () => Header<TData, unknown>[]
  getLeftLeafHeaders: () => Header<TData, unknown>[]
  getCenterLeafHeaders: () => Header<TData, unknown>[]
  getRightLeafHeaders: () => Header<TData, unknown>[]
}
export interface CoreRow<TData extends RowData> {
  _getAllCellsByColumnId: () => Record<string, Cell<TData, unknown>>
  _uniqueValuesCache: Record<string, unknown>
  _valuesCache: Record<string, unknown>
  depth: number
  getAllCells: () => Cell<TData, unknown>[]
  getLeafRows: () => Row<TData>[]
  getParentRow: () => Row<TData> | undefined
  getParentRows: () => Row<TData>[]
  getUniqueValues: <TValue>(columnId: string) => TValue[]
  getValue: <TValue>(columnId: string) => TValue
  id: string
  index: number
  original: TData
  originalSubRows?: TData[] | undefined
  parentId?: string | undefined
  renderValue: <TValue>(columnId: string) => TValue
  subRows: Row<TData>[]
}
export interface CoreTableState {
}
export interface CoreOptions<TData extends RowData> {
  _features?: TableFeature[] | undefined
  autoResetAll?: boolean | undefined
  columns: ColumnDef<TData, any>[]
  data: TData[]
  debugAll?: boolean | undefined
  debugCells?: boolean | undefined
  debugColumns?: boolean | undefined
  debugHeaders?: boolean | undefined
  debugRows?: boolean | undefined
  debugTable?: boolean | undefined
  defaultColumn?: Partial<ColumnDef<TData, unknown>> | undefined
  getCoreRowModel: (table: Table<any>) => () => RowModel<any>
  getRowId?: ((originalRow: TData, index: number, parent?: Row<TData>) => string) | undefined
  getSubRows?: ((originalRow: TData, index: number) => undefined | TData[]) | undefined
  initialState?: InitialTableState | undefined
  mergeOptions?: ((defaultOptions: TableOptions<TData>, options: Partial<TableOptions<TData>>) => TableOptions<TData>) | undefined
  meta?: TableMeta<TData> | undefined
  onStateChange: (updater: Updater<TableState>) => void
  renderFallbackValue: any
  state: Partial<TableState>
}
export interface CoreInstance<TData extends RowData> {
  _features: readonly TableFeature[]
  _getAllFlatColumnsById: () => Record<string, Column<TData, unknown>>
  _getColumnDefs: () => ColumnDef<TData, unknown>[]
  _getCoreRowModel?: (() => RowModel<TData>) | undefined
  _getDefaultColumnDef: () => Partial<ColumnDef<TData, unknown>>
  _getRowId: (_: TData, index: number, parent?: Row<TData>) => string
  _queue: (cb: () => void) => void
  getAllColumns: () => Column<TData, unknown>[]
  getAllFlatColumns: () => Column<TData, unknown>[]
  getAllLeafColumns: () => Column<TData, unknown>[]
  getColumn: (columnId: string) => Column<TData, unknown> | undefined
  getCoreRowModel: () => RowModel<TData>
  getRow: (id: string, searchAll?: boolean) => Row<TData>
  getRowModel: () => RowModel<TData>
  getState: () => TableState
  initialState: TableState
  options: RequiredKeys<TableOptionsResolved<TData>, 'state'>
  reset: () => void
  setOptions: (newOptions: Updater<TableOptionsResolved<TData>>) => void
  setState: (updater: Updater<TableState>) => void
}
export interface FacetedColumn<TData extends RowData> {
  _getFacetedMinMaxValues?: (() => undefined | [number, number]) | undefined
  _getFacetedRowModel?: (() => RowModel<TData>) | undefined
  _getFacetedUniqueValues?: (() => Map<any, number>) | undefined
  getFacetedMinMaxValues: () => undefined | [number, number]
  getFacetedRowModel: () => RowModel<TData>
  getFacetedUniqueValues: () => Map<any, number>
}
export interface FacetedOptions<TData extends RowData> {
  getFacetedMinMaxValues?: ((table: Table<TData>, columnId: string) => () => undefined | [number, number]) | undefined
  getFacetedRowModel?: ((table: Table<TData>, columnId: string) => () => RowModel<TData>) | undefined
  getFacetedUniqueValues?: ((table: Table<TData>, columnId: string) => () => Map<any, number>) | undefined
}
export interface ColumnFiltersTableState {
  columnFilters: ColumnFiltersState
}
export type ColumnFiltersState = ColumnFilter[]
export interface ColumnFilter {
  id: string
  value: unknown
}
export interface ResolvedColumnFilter<TData extends RowData> {
  filterFn: FilterFn<TData>
  id: string
  resolvedValue: unknown
}
export interface FilterFn<TData extends RowData> {
  (row: Row<TData>, columnId: string, filterValue: any, addMeta: (meta: FilterMeta) => void): boolean
  autoRemove?: ColumnFilterAutoRemoveTestFn<TData> | undefined
  resolveFilterValue?: TransformFilterValueFn<TData> | undefined
}
export type TransformFilterValueFn<TData extends RowData> = (value: any, column?: Column<TData, unknown>) => unknown
export type ColumnFilterAutoRemoveTestFn<TData extends RowData> = (value: any, column?: Column<TData, unknown>) => boolean
export type CustomFilterFns<TData extends RowData> = Record<string, FilterFn<TData>>
export type FilterFnOption<TData extends RowData> = 'auto' | BuiltInFilterFn | keyof FilterFns | FilterFn<TData>
export interface ColumnFiltersColumnDef<TData extends RowData> {
  enableColumnFilter?: boolean | undefined
  filterFn?: FilterFnOption<TData> | undefined
}
export interface ColumnFiltersColumn<TData extends RowData> {
  getAutoFilterFn: () => FilterFn<TData> | undefined
  getCanFilter: () => boolean
  getFilterFn: () => FilterFn<TData> | undefined
  getFilterIndex: () => number
  getFilterValue: () => unknown
  getIsFiltered: () => boolean
  setFilterValue: (updater: Updater<any>) => void
}
export interface ColumnFiltersRow<TData extends RowData> {
  columnFilters: Record<string, boolean>
  columnFiltersMeta: Record<string, FilterMeta>
}
interface ColumnFiltersOptionsBase<TData extends RowData> {
  enableColumnFilters?: boolean | undefined
  enableFilters?: boolean | undefined
  filterFromLeafRows?: boolean | undefined
  getFilteredRowModel?: ((table: Table<any>) => () => RowModel<any>) | undefined
  manualFiltering?: boolean | undefined
  maxLeafRowFilterDepth?: number | undefined
  onColumnFiltersChange?: OnChangeFn<ColumnFiltersState> | undefined
}
type ResolvedFilterFns = keyof FilterFns extends never ? {
  filterFns?: Record<string, FilterFn<any>> | undefined
} : {
  filterFns: Record<keyof FilterFns, FilterFn<any>>
}
export interface ColumnFiltersOptions<TData extends RowData> extends ColumnFiltersOptionsBase<TData>, ResolvedFilterFns {
}
export interface ColumnFiltersInstance<TData extends RowData> {
  _getFilteredRowModel?: (() => RowModel<TData>) | undefined
  getFilteredRowModel: () => RowModel<TData>
  getPreFilteredRowModel: () => RowModel<TData>
  resetColumnFilters: (defaultState?: boolean) => void
  resetGlobalFilter: (defaultState?: boolean) => void
  setColumnFilters: (updater: Updater<ColumnFiltersState>) => void
  setGlobalFilter: (updater: Updater<any>) => void
}
export type GroupingState = string[]
export interface GroupingTableState {
  grouping: GroupingState
}
export type AggregationFn<TData extends RowData> = (columnId: string, leafRows: Row<TData>[], childRows: Row<TData>[]) => any
export type CustomAggregationFns = Record<string, AggregationFn<any>>
export type AggregationFnOption<TData extends RowData> = 'auto' | keyof AggregationFns | BuiltInAggregationFn | AggregationFn<TData>
export interface GroupingColumnDef<TData extends RowData, TValue> {
  aggregatedCell?: ColumnDefTemplate<ReturnType<Cell<TData, TValue>['getContext']>> | undefined
  aggregationFn?: AggregationFnOption<TData> | undefined
  enableGrouping?: boolean | undefined
  getGroupingValue?: ((row: TData) => any) | undefined
}
export interface GroupingColumn<TData extends RowData> {
  getAggregationFn: () => AggregationFn<TData> | undefined
  getAutoAggregationFn: () => AggregationFn<TData> | undefined
  getCanGroup: () => boolean
  getGroupedIndex: () => number
  getIsGrouped: () => boolean
  getToggleGroupingHandler: () => () => void
  toggleGrouping: () => void
}
export interface GroupingRow {
  _groupingValuesCache: Record<string, any>
  getGroupingValue: (columnId: string) => unknown
  getIsGrouped: () => boolean
  groupingColumnId?: string | undefined
  groupingValue?: unknown | undefined
}
export interface GroupingCell {
  getIsAggregated: () => boolean
  getIsGrouped: () => boolean
  getIsPlaceholder: () => boolean
}
export interface ColumnDefaultOptions {
  enableGrouping: boolean
  onGroupingChange: OnChangeFn<GroupingState>
}
interface GroupingOptionsBase {
  enableGrouping?: boolean | undefined
  getGroupedRowModel?: ((table: Table<any>) => () => RowModel<any>) | undefined
  groupedColumnMode?: false | 'reorder' | 'remove' | undefined
  manualGrouping?: boolean | undefined
  onGroupingChange?: OnChangeFn<GroupingState> | undefined
}
type ResolvedAggregationFns = keyof AggregationFns extends never ? {
  aggregationFns?: Record<string, AggregationFn<any>> | undefined
} : {
  aggregationFns: Record<keyof AggregationFns, AggregationFn<any>>
}
export interface GroupingOptions extends GroupingOptionsBase, ResolvedAggregationFns {
}
export type GroupingColumnMode = false | 'reorder' | 'remove'
export interface GroupingInstance<TData extends RowData> {
  _getGroupedRowModel?: (() => RowModel<TData>) | undefined
  getGroupedRowModel: () => RowModel<TData>
  getPreGroupedRowModel: () => RowModel<TData>
  resetGrouping: (defaultState?: boolean) => void
  setGrouping: (updater: Updater<GroupingState>) => void
}
export interface ColumnOrderTableState {
  columnOrder: ColumnOrderState
}
export type ColumnOrderState = string[]
export interface ColumnOrderOptions {
  onColumnOrderChange?: OnChangeFn<ColumnOrderState> | undefined
}
export interface ColumnOrderColumn {
  getIndex: (position?: ColumnPinningPosition | 'center') => number
  getIsFirstColumn: (position?: ColumnPinningPosition | 'center') => boolean
  getIsLastColumn: (position?: ColumnPinningPosition | 'center') => boolean
}
export interface ColumnOrderDefaultOptions {
  onColumnOrderChange: OnChangeFn<ColumnOrderState>
}
export interface ColumnOrderInstance<TData extends RowData> {
  _getOrderColumnsFn: () => (columns: Column<TData, unknown>[]) => Column<TData, unknown>[]
  resetColumnOrder: (defaultState?: boolean) => void
  setColumnOrder: (updater: Updater<ColumnOrderState>) => void
}
export type ColumnPinningPosition = false | 'left' | 'right'
export interface ColumnPinningState {
  left?: string[] | undefined
  right?: string[] | undefined
}
export interface ColumnPinningTableState {
  columnPinning: ColumnPinningState
}
export interface ColumnPinningOptions {
  enableColumnPinning?: boolean | undefined
  enablePinning?: boolean | undefined
  onColumnPinningChange?: OnChangeFn<ColumnPinningState> | undefined
}
export interface ColumnPinningDefaultOptions {
  onColumnPinningChange: OnChangeFn<ColumnPinningState>
}
export interface ColumnPinningColumnDef {
  enablePinning?: boolean | undefined
}
export interface ColumnPinningColumn {
  getCanPin: () => boolean
  getIsPinned: () => ColumnPinningPosition
  getPinnedIndex: () => number
  pin: (position: ColumnPinningPosition) => void
}
export interface ColumnPinningRow<TData extends RowData> {
  getCenterVisibleCells: () => Cell<TData, unknown>[]
  getLeftVisibleCells: () => Cell<TData, unknown>[]
  getRightVisibleCells: () => Cell<TData, unknown>[]
}
export interface ColumnPinningInstance<TData extends RowData> {
  getCenterLeafColumns: () => Column<TData, unknown>[]
  getIsSomeColumnsPinned: (position?: ColumnPinningPosition) => boolean
  getLeftLeafColumns: () => Column<TData, unknown>[]
  getRightLeafColumns: () => Column<TData, unknown>[]
  resetColumnPinning: (defaultState?: boolean) => void
  setColumnPinning: (updater: Updater<ColumnPinningState>) => void
}
export interface ColumnSizingTableState {
  columnSizing: ColumnSizingState
  columnSizingInfo: ColumnSizingInfoState
}
export type ColumnSizingState = Record<string, number>
export interface ColumnSizingInfoState {
  columnSizingStart: [string, number][]
  deltaOffset: null | number
  deltaPercentage: null | number
  isResizingColumn: false | string
  startOffset: null | number
  startSize: null | number
}
export type ColumnResizeMode = 'onChange' | 'onEnd'
export type ColumnResizeDirection = 'ltr' | 'rtl'
export interface ColumnSizingOptions {
  columnResizeMode?: ColumnResizeMode | undefined
  enableColumnResizing?: boolean | undefined
  columnResizeDirection?: ColumnResizeDirection | undefined
  onColumnSizingChange?: OnChangeFn<ColumnSizingState> | undefined
  onColumnSizingInfoChange?: OnChangeFn<ColumnSizingInfoState> | undefined
}
export type ColumnSizingDefaultOptions = Pick<ColumnSizingOptions, 'columnResizeMode' | 'onColumnSizingChange' | 'onColumnSizingInfoChange' | 'columnResizeDirection'>
export interface ColumnSizingInstance {
  getCenterTotalSize: () => number
  getLeftTotalSize: () => number
  getRightTotalSize: () => number
  getTotalSize: () => number
  resetColumnSizing: (defaultState?: boolean) => void
  resetHeaderSizeInfo: (defaultState?: boolean) => void
  setColumnSizing: (updater: Updater<ColumnSizingState>) => void
  setColumnSizingInfo: (updater: Updater<ColumnSizingInfoState>) => void
}
export interface ColumnSizingColumnDef {
  enableResizing?: boolean | undefined
  maxSize?: number | undefined
  minSize?: number | undefined
  size?: number | undefined
}
export interface ColumnSizingColumn {
  getCanResize: () => boolean
  getIsResizing: () => boolean
  getSize: () => number
  getStart: (position?: ColumnPinningPosition | 'center') => number
  getAfter: (position?: ColumnPinningPosition | 'center') => number
  resetSize: () => void
}
export interface ColumnSizingHeader {
  getResizeHandler: (context?: Document) => (event: unknown) => void
  getSize: () => number
  getStart: (position?: ColumnPinningPosition) => number
}
export type VisibilityState = Record<string, boolean>
export interface VisibilityTableState {
  columnVisibility: VisibilityState
}
export interface VisibilityOptions {
  enableHiding?: boolean | undefined
  onColumnVisibilityChange?: OnChangeFn<VisibilityState> | undefined
}
export type VisibilityDefaultOptions = Pick<VisibilityOptions, 'onColumnVisibilityChange'>
export interface VisibilityInstance<TData extends RowData> {
  getCenterVisibleLeafColumns: () => Column<TData, unknown>[]
  getIsAllColumnsVisible: () => boolean
  getIsSomeColumnsVisible: () => boolean
  getLeftVisibleLeafColumns: () => Column<TData, unknown>[]
  getRightVisibleLeafColumns: () => Column<TData, unknown>[]
  getToggleAllColumnsVisibilityHandler: () => (event: unknown) => void
  getVisibleFlatColumns: () => Column<TData, unknown>[]
  getVisibleLeafColumns: () => Column<TData, unknown>[]
  resetColumnVisibility: (defaultState?: boolean) => void
  setColumnVisibility: (updater: Updater<VisibilityState>) => void
  toggleAllColumnsVisible: (value?: boolean) => void
}
export interface VisibilityColumnDef {
  enableHiding?: boolean | undefined
}
export interface VisibilityRow<TData extends RowData> {
  _getAllVisibleCells: () => Cell<TData, unknown>[]
  getVisibleCells: () => Cell<TData, unknown>[]
}
export interface VisibilityColumn {
  getCanHide: () => boolean
  getIsVisible: () => boolean
  getToggleVisibilityHandler: () => (event: unknown) => void
  toggleVisibility: (value?: boolean) => void
}
export interface GlobalFacetingInstance<TData extends RowData> {
  _getGlobalFacetedMinMaxValues?: (() => undefined | [number, number]) | undefined
  _getGlobalFacetedRowModel?: (() => RowModel<TData>) | undefined
  _getGlobalFacetedUniqueValues?: (() => Map<any, number>) | undefined
  getGlobalFacetedMinMaxValues: () => undefined | [number, number]
  getGlobalFacetedRowModel: () => RowModel<TData>
  getGlobalFacetedUniqueValues: () => Map<any, number>
}
export interface GlobalFilterTableState {
  globalFilter: any
}
export interface GlobalFilterColumnDef {
  enableGlobalFilter?: boolean | undefined
}
export interface GlobalFilterColumn {
  getCanGlobalFilter: () => boolean
}
export interface GlobalFilterOptions<TData extends RowData> {
  enableGlobalFilter?: boolean | undefined
  getColumnCanGlobalFilter?: ((column: Column<TData, unknown>) => boolean) | undefined
  globalFilterFn?: FilterFnOption<TData> | undefined
  onGlobalFilterChange?: OnChangeFn<any> | undefined
}
export interface GlobalFilterInstance<TData extends RowData> {
  getGlobalAutoFilterFn: () => FilterFn<TData> | undefined
  getGlobalFilterFn: () => FilterFn<TData> | undefined
  resetGlobalFilter: (defaultState?: boolean) => void
  setGlobalFilter: (updater: Updater<any>) => void
}
export type ExpandedStateList = Record<string, boolean>
export type ExpandedState = true | Record<string, boolean>
export interface ExpandedTableState {
  expanded: ExpandedState
}
export interface ExpandedRow {
  getCanExpand: () => boolean
  getIsAllParentsExpanded: () => boolean
  getIsExpanded: () => boolean
  getToggleExpandedHandler: () => () => void
  toggleExpanded: (expanded?: boolean) => void
}
export interface ExpandedOptions<TData extends RowData> {
  autoResetExpanded?: boolean | undefined
  enableExpanding?: boolean | undefined
  getExpandedRowModel?: ((table: Table<any>) => () => RowModel<any>) | undefined
  getIsRowExpanded?: ((row: Row<TData>) => boolean) | undefined
  getRowCanExpand?: ((row: Row<TData>) => boolean) | undefined
  manualExpanding?: boolean | undefined
  onExpandedChange?: OnChangeFn<ExpandedState> | undefined
  paginateExpandedRows?: boolean | undefined
}
export interface ExpandedInstance<TData extends RowData> {
  _autoResetExpanded: () => void
  _getExpandedRowModel?: (() => RowModel<TData>) | undefined
  getCanSomeRowsExpand: () => boolean
  getExpandedDepth: () => number
  getExpandedRowModel: () => RowModel<TData>
  getIsAllRowsExpanded: () => boolean
  getIsSomeRowsExpanded: () => boolean
  getPreExpandedRowModel: () => RowModel<TData>
  getToggleAllRowsExpandedHandler: () => (event: unknown) => void
  resetExpanded: (defaultState?: boolean) => void
  setExpanded: (updater: Updater<ExpandedState>) => void
  toggleAllRowsExpanded: (expanded?: boolean) => void
}
export interface PaginationState {
  pageIndex: number
  pageSize: number
}
export interface PaginationTableState {
  pagination: PaginationState
}
export interface PaginationInitialTableState {
  pagination?: Partial<PaginationState> | undefined
}
export interface PaginationOptions {
  autoResetPageIndex?: boolean | undefined
  getPaginationRowModel?: ((table: Table<any>) => () => RowModel<any>) | undefined
  manualPagination?: boolean | undefined
  onPaginationChange?: OnChangeFn<PaginationState> | undefined
  pageCount?: number | undefined
  rowCount?: number | undefined
}
export interface PaginationDefaultOptions {
  onPaginationChange: OnChangeFn<PaginationState>
}
export interface PaginationInstance<TData extends RowData> {
  _autoResetPageIndex: () => void
  _getPaginationRowModel?: (() => RowModel<TData>) | undefined
  getCanNextPage: () => boolean
  getCanPreviousPage: () => boolean
  getPageCount: () => number
  getRowCount: () => number
  getPageOptions: () => number[]
  getPaginationRowModel: () => RowModel<TData>
  getPrePaginationRowModel: () => RowModel<TData>
  nextPage: () => void
  previousPage: () => void
  firstPage: () => void
  lastPage: () => void
  resetPageIndex: (defaultState?: boolean) => void
  resetPageSize: (defaultState?: boolean) => void
  resetPagination: (defaultState?: boolean) => void
  setPageCount: (updater: Updater<number>) => void
  setPageIndex: (updater: Updater<number>) => void
  setPageSize: (updater: Updater<number>) => void
  setPagination: (updater: Updater<PaginationState>) => void
}
export type RowPinningPosition = false | 'top' | 'bottom'
export interface RowPinningState {
  bottom?: string[] | undefined
  top?: string[] | undefined
}
export interface RowPinningTableState {
  rowPinning: RowPinningState
}
export interface RowPinningOptions<TData extends RowData> {
  enableRowPinning?: (boolean | ((row: Row<TData>) => boolean)) | undefined
  keepPinnedRows?: boolean | undefined
  onRowPinningChange?: OnChangeFn<RowPinningState> | undefined
}
export interface RowPinningDefaultOptions {
  onRowPinningChange: OnChangeFn<RowPinningState>
}
export interface RowPinningRow {
  getCanPin: () => boolean
  getIsPinned: () => RowPinningPosition
  getPinnedIndex: () => number
  pin: (position: RowPinningPosition, includeLeafRows?: boolean, includeParentRows?: boolean) => void
}
export interface RowPinningInstance<TData extends RowData> {
  _getPinnedRows: (visiblePinnedRows: Array<Row<TData>>, pinnedRowIds: Array<string> | undefined, position: 'top' | 'bottom') => Row<TData>[]
  getBottomRows: () => Row<TData>[]
  getCenterRows: () => Row<TData>[]
  getIsSomeRowsPinned: (position?: RowPinningPosition) => boolean
  getTopRows: () => Row<TData>[]
  resetRowPinning: (defaultState?: boolean) => void
  setRowPinning: (updater: Updater<RowPinningState>) => void
}
export type RowSelectionState = Record<string, boolean>
export interface RowSelectionTableState {
  rowSelection: RowSelectionState
}
export interface RowSelectionOptions<TData extends RowData> {
  enableMultiRowSelection?: (boolean | ((row: Row<TData>) => boolean)) | undefined
  enableRowSelection?: (boolean | ((row: Row<TData>) => boolean)) | undefined
  enableSubRowSelection?: (boolean | ((row: Row<TData>) => boolean)) | undefined
  onRowSelectionChange?: OnChangeFn<RowSelectionState> | undefined
}
export interface RowSelectionRow {
  getCanMultiSelect: () => boolean
  getCanSelect: () => boolean
  getCanSelectSubRows: () => boolean
  getIsAllSubRowsSelected: () => boolean
  getIsSelected: () => boolean
  getIsSomeSelected: () => boolean
  getToggleSelectedHandler: () => (event: unknown) => void
  toggleSelected: (value?: boolean, opts?: {
    selectChildren?: boolean | undefined
  }) => void
}
export interface RowSelectionInstance<TData extends RowData> {
  getFilteredSelectedRowModel: () => RowModel<TData>
  getGroupedSelectedRowModel: () => RowModel<TData>
  getIsAllPageRowsSelected: () => boolean
  getIsAllRowsSelected: () => boolean
  getIsSomePageRowsSelected: () => boolean
  getIsSomeRowsSelected: () => boolean
  getPreSelectedRowModel: () => RowModel<TData>
  getSelectedRowModel: () => RowModel<TData>
  getToggleAllPageRowsSelectedHandler: () => (event: unknown) => void
  getToggleAllRowsSelectedHandler: () => (event: unknown) => void
  resetRowSelection: (defaultState?: boolean) => void
  setRowSelection: (updater: Updater<RowSelectionState>) => void
  toggleAllPageRowsSelected: (value?: boolean) => void
  toggleAllRowsSelected: (value?: boolean) => void
}
export type SortDirection = 'asc' | 'desc'
export interface ColumnSort {
  desc: boolean
  id: string
}
export type SortingState = ColumnSort[]
export interface SortingTableState {
  sorting: SortingState
}
export type SortingFn<TData extends RowData> = (rowA: Row<TData>, rowB: Row<TData>, columnId: string) => number
export type CustomSortingFns<TData extends RowData> = Record<string, SortingFn<TData>>
export type SortingFnOption<TData extends RowData> = 'auto' | keyof SortingFns | BuiltInSortingFn | SortingFn<TData>
export interface SortingColumnDef<TData extends RowData> {
  enableMultiSort?: boolean | undefined
  enableSorting?: boolean | undefined
  invertSorting?: boolean | undefined
  sortDescFirst?: boolean | undefined
  sortingFn?: SortingFnOption<TData> | undefined
  sortUndefined?: false | -1 | 1 | 'first' | 'last' | undefined
}
export interface SortingColumn<TData extends RowData> {
  clearSorting: () => void
  getAutoSortDir: () => SortDirection
  getAutoSortingFn: () => SortingFn<TData>
  getCanMultiSort: () => boolean
  getCanSort: () => boolean
  getFirstSortDir: () => SortDirection
  getIsSorted: () => false | SortDirection
  getNextSortingOrder: () => SortDirection | false
  getSortIndex: () => number
  getSortingFn: () => SortingFn<TData>
  getToggleSortingHandler: () => undefined | ((event: unknown) => void)
  toggleSorting: (desc?: boolean, isMulti?: boolean) => void
}
interface SortingOptionsBase {
  enableMultiRemove?: boolean | undefined
  enableMultiSort?: boolean | undefined
  enableSorting?: boolean | undefined
  enableSortingRemoval?: boolean | undefined
  getSortedRowModel?: ((table: Table<any>) => () => RowModel<any>) | undefined
  isMultiSortEvent?: ((e: unknown) => boolean) | undefined
  manualSorting?: boolean | undefined
  maxMultiSortColCount?: number | undefined
  onSortingChange?: OnChangeFn<SortingState> | undefined
  sortDescFirst?: boolean | undefined
}
type ResolvedSortingFns = keyof SortingFns extends never ? {
  sortingFns?: Record<string, SortingFn<any>> | undefined
} : {
  sortingFns: Record<keyof SortingFns, SortingFn<any>>
}
export interface SortingOptions<TData extends RowData> extends SortingOptionsBase, ResolvedSortingFns {
}
export interface SortingInstance<TData extends RowData> {
  _getSortedRowModel?: (() => RowModel<TData>) | undefined
  getPreSortedRowModel: () => RowModel<TData>
  getSortedRowModel: () => RowModel<TData>
  resetSorting: (defaultState?: boolean) => void
  setSorting: (updater: Updater<SortingState>) => void
}
export interface TableFeature<TData extends RowData = any> {
  createCell?: ((cell: Cell<TData, unknown>, column: Column<TData>, row: Row<TData>, table: Table<TData>) => void) | undefined
  createColumn?: ((column: Column<TData, unknown>, table: Table<TData>) => void) | undefined
  createHeader?: ((header: Header<TData, unknown>, table: Table<TData>) => void) | undefined
  createRow?: ((row: Row<TData>, table: Table<TData>) => void) | undefined
  createTable?: ((table: Table<TData>) => void) | undefined
  getDefaultColumnDef?: (() => Partial<ColumnDef<TData, unknown>>) | undefined
  getDefaultOptions?: ((table: Table<TData>) => Partial<TableOptionsResolved<TData>>) | undefined
  getInitialState?: ((initialState?: InitialTableState) => InitialTableState) | undefined
}
export interface TableMeta<TData extends RowData> {
}
export interface ColumnMeta<TData extends RowData, TValue> {
}
export interface FilterMeta {
}
export interface FilterFns {
}
export interface SortingFns {
}
export interface AggregationFns {
}
export type Updater<T> = T | ((old: T) => T)
export type OnChangeFn<T> = (updaterOrValue: Updater<T>) => void
export type RowData = unknown | object | any[]
export type AnyRender = (Comp: any, props: any) => any
export interface Table<TData extends RowData> extends CoreInstance<TData>, HeadersInstance<TData>, VisibilityInstance<TData>, ColumnOrderInstance<TData>, ColumnPinningInstance<TData>, RowPinningInstance<TData>, ColumnFiltersInstance<TData>, GlobalFilterInstance<TData>, GlobalFacetingInstance<TData>, SortingInstance<TData>, GroupingInstance<TData>, ColumnSizingInstance, ExpandedInstance<TData>, PaginationInstance<TData>, RowSelectionInstance<TData> {
}
interface FeatureOptions<TData extends RowData> extends VisibilityOptions, ColumnOrderOptions, ColumnPinningOptions, RowPinningOptions<TData>, FacetedOptions<TData>, ColumnFiltersOptions<TData>, GlobalFilterOptions<TData>, SortingOptions<TData>, GroupingOptions, ExpandedOptions<TData>, ColumnSizingOptions, PaginationOptions, RowSelectionOptions<TData> {
}
export interface TableOptionsResolved<TData extends RowData> extends CoreOptions<TData>, FeatureOptions<TData> {
}
export interface TableOptions<TData extends RowData> extends PartialKeys<TableOptionsResolved<TData>, 'state' | 'onStateChange' | 'renderFallbackValue'> {
}
export interface TableState extends CoreTableState, VisibilityTableState, ColumnOrderTableState, ColumnPinningTableState, RowPinningTableState, ColumnFiltersTableState, GlobalFilterTableState, SortingTableState, ExpandedTableState, GroupingTableState, ColumnSizingTableState, PaginationTableState, RowSelectionTableState {
}
interface CompleteInitialTableState extends CoreTableState, VisibilityTableState, ColumnOrderTableState, ColumnPinningTableState, RowPinningTableState, ColumnFiltersTableState, GlobalFilterTableState, SortingTableState, ExpandedTableState, GroupingTableState, ColumnSizingTableState, PaginationInitialTableState, RowSelectionTableState {
}
export interface InitialTableState extends Partial<CompleteInitialTableState> {
}
export interface Row<TData extends RowData> extends CoreRow<TData>, VisibilityRow<TData>, ColumnPinningRow<TData>, RowPinningRow, ColumnFiltersRow<TData>, GroupingRow, RowSelectionRow, ExpandedRow {
}
export interface RowModel<TData extends RowData> {
  rows: Row<TData>[]
  flatRows: Row<TData>[]
  rowsById: Record<string, Row<TData>>
}
export type AccessorFn<TData extends RowData, TValue = unknown> = (originalRow: TData, index: number) => TValue
export type ColumnDefTemplate<TProps extends object> = string | ((props: TProps) => any)
export type StringOrTemplateHeader<TData, TValue> = string | ColumnDefTemplate<HeaderContext<TData, TValue>>
export interface StringHeaderIdentifier {
  header: string
  id?: string | undefined
}
export interface IdIdentifier<TData extends RowData, TValue> {
  id: string
  header?: StringOrTemplateHeader<TData, TValue> | undefined
}
type ColumnIdentifiers<TData extends RowData, TValue> = IdIdentifier<TData, TValue> | StringHeaderIdentifier
interface ColumnDefExtensions<TData extends RowData, TValue = unknown> extends VisibilityColumnDef, ColumnPinningColumnDef, ColumnFiltersColumnDef<TData>, GlobalFilterColumnDef, SortingColumnDef<TData>, GroupingColumnDef<TData, TValue>, ColumnSizingColumnDef {
}
export interface ColumnDefBase<TData extends RowData, TValue = unknown> extends ColumnDefExtensions<TData, TValue> {
  getUniqueValues?: AccessorFn<TData, unknown[]> | undefined
  footer?: ColumnDefTemplate<HeaderContext<TData, TValue>> | undefined
  cell?: ColumnDefTemplate<CellContext<TData, TValue>> | undefined
  meta?: ColumnMeta<TData, TValue> | undefined
}
export interface IdentifiedColumnDef<TData extends RowData, TValue = unknown> extends ColumnDefBase<TData, TValue> {
  id?: string | undefined
  header?: StringOrTemplateHeader<TData, TValue> | undefined
}
export type DisplayColumnDef<TData extends RowData, TValue = unknown> = ColumnDefBase<TData, TValue> & ColumnIdentifiers<TData, TValue>
interface GroupColumnDefBase<TData extends RowData, TValue = unknown> extends ColumnDefBase<TData, TValue> {
  columns?: ColumnDef<TData, any>[] | undefined
}
export type GroupColumnDef<TData extends RowData, TValue = unknown> = GroupColumnDefBase<TData, TValue> & ColumnIdentifiers<TData, TValue>
export interface AccessorFnColumnDefBase<TData extends RowData, TValue = unknown> extends ColumnDefBase<TData, TValue> {
  accessorFn: AccessorFn<TData, TValue>
}
export type AccessorFnColumnDef<TData extends RowData, TValue = unknown> = AccessorFnColumnDefBase<TData, TValue> & ColumnIdentifiers<TData, TValue>
export interface AccessorKeyColumnDefBase<TData extends RowData, TValue = unknown> extends ColumnDefBase<TData, TValue> {
  id?: string | undefined
  accessorKey: (string & {}) | keyof TData
}
export type AccessorKeyColumnDef<TData extends RowData, TValue = unknown> = AccessorKeyColumnDefBase<TData, TValue> & Partial<ColumnIdentifiers<TData, TValue>>
export type AccessorColumnDef<TData extends RowData, TValue = unknown> = AccessorKeyColumnDef<TData, TValue> | AccessorFnColumnDef<TData, TValue>
export type ColumnDef<TData extends RowData, TValue = unknown> = DisplayColumnDef<TData, TValue> | GroupColumnDef<TData, TValue> | AccessorColumnDef<TData, TValue>
export type ColumnDefResolved<TData extends RowData, TValue = unknown> = Partial<UnionToIntersection<ColumnDef<TData, TValue>>> & {
  accessorKey?: string | undefined
}
export interface Column<TData extends RowData, TValue = unknown> extends CoreColumn<TData, TValue>, VisibilityColumn, ColumnPinningColumn, FacetedColumn<TData>, ColumnFiltersColumn<TData>, GlobalFilterColumn, SortingColumn<TData>, GroupingColumn<TData>, ColumnSizingColumn, ColumnOrderColumn {
}
export interface Cell<TData extends RowData, TValue> extends CoreCell<TData, TValue>, GroupingCell {
}
export interface Header<TData extends RowData, TValue> extends CoreHeader<TData, TValue>, ColumnSizingHeader {
}
export interface HeaderGroup<TData extends RowData> extends CoreHeaderGroup<TData> {
}
export type PartialKeys<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>
export type RequiredKeys<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>
export type Overwrite<T, U extends {
  [TKey in keyof T]?: any
}> = Omit<T, keyof U> & U
export type UnionToIntersection<T> = (T extends any ? (x: T) => any : never) extends (x: infer R) => any ? R : never
export type IsAny<T, Y, N> = 1 extends 0 & T ? Y : N
export type IsKnown<T, Y, N> = unknown extends T ? N : Y
type ComputeRange<N extends number, Result extends Array<unknown> = []> = Result['length'] extends N ? Result : ComputeRange<N, [...Result, Result['length']]>
type Index40 = ComputeRange<40>[number]
type IsTuple<T> = T extends readonly any[] & {
  length: infer Length
} ? Length extends Index40 ? T : never : never
type AllowedIndexes<Tuple extends ReadonlyArray<any>, Keys extends number = never> = Tuple extends readonly [] ? Keys : Tuple extends readonly [infer _, ...infer Tail] ? AllowedIndexes<Tail, Keys | Tail['length']> : Keys
export type DeepKeys<T, TDepth extends any[] = []> = TDepth['length'] extends 5 ? never : unknown extends T ? string : T extends readonly any[] & IsTuple<T> ? AllowedIndexes<T> | DeepKeysPrefix<T, AllowedIndexes<T>, TDepth> : T extends any[] ? DeepKeys<T[number], [...TDepth, any]> : T extends Date ? never : T extends object ? (keyof T & string) | DeepKeysPrefix<T, keyof T, TDepth> : never
type DeepKeysPrefix<T, TPrefix, TDepth extends any[]> = TPrefix extends keyof T & (number | string) ? `${TPrefix}.${DeepKeys<T[TPrefix], [...TDepth, any]> & string}` : never
export type DeepValue<T, TProp> = T extends Record<string | number, any> ? TProp extends `${infer TBranch}.${infer TDeepProp}` ? DeepValue<T[TBranch], TDeepProp> : T[TProp & string] : never
export type NoInfer<T> = [T][T extends any ? 0 : never]
export type Getter<TValue> = <TTValue = TValue>() => NoInfer<TTValue>
type AnyFunction = (...args: any) => any
