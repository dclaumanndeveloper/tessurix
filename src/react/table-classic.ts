// The table for React, with the names of @tanstack/react-table 8.
import { type ComponentType, createElement, type JSX, type ReactNode, useState } from 'react'
import { createTable, type RowData, type Table, type TableOptions, type TableOptionsResolved } from '../table-classic.js'

export * from '../table-classic.js'

export type Renderable<TProps> = ReactNode | ComponentType<TProps>
const kinds = [Symbol.for('react.memo'), Symbol.for('react.forward_ref')]
const isComponent = (value: unknown): value is ComponentType => typeof value === 'function' || (typeof value === 'object' && kinds.includes((value as { $$typeof: symbol }).$$typeof))

/** What a column gives for a header, a cell or a footer: a component, an element or a text. */
export function flexRender<TProps extends object>(part: Renderable<TProps>, props: TProps): ReactNode | JSX.Element {
  return !part ? null : isComponent(part) ? createElement(part, props) : (part as ReactNode)
}

export function useReactTable<TData extends RowData>(options: TableOptions<TData>): Table<TData> {
  // The table is the same object at each drawing, and its state is in React.
  const [table] = useState(() => createTable<TData>({ state: {}, onStateChange: () => {}, renderFallbackValue: null, ...options } as TableOptionsResolved<TData>))
  const [state, setState] = useState(() => table.initialState)
  table.setOptions((before) => ({
    ...before,
    ...options,
    // A project may keep only a part of the state.
    state: { ...state, ...options.state },
    onStateChange: (updater) => {
      setState(updater)
      options.onStateChange?.(updater)
    },
  }))
  return table
}
