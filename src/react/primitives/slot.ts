import { createSlottable } from './base.js'

export { createSlot, createSlottable, Slot, Slot as Root, type SlotProps } from './base.js'
/** Marks which child receives the props, when there are others beside it. */
export const Slottable: ReturnType<typeof createSlottable> = /* @__PURE__ */ createSlottable('Slottable')
