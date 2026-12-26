// The place for files in React, with the names of react-dropzone.
import { createElement, Fragment, type HTMLAttributes, type InputHTMLAttributes, type ReactElement, type ReactNode, type Ref, type RefObject, useEffect, useImperativeHandle, useMemo, useRef, useSyncExternalStore } from 'react'
import { acceptText, createDrop, type DropOptions, type DropPlace, type DropState, hiddenInput } from '../drop.js'

export { type Accept, type AcceptGroup, type DragFileRejection, ErrorCode, type FileError, type FileRejection, type FileWithPath, type ValidatorResult } from '../drop.js'
// biome-ignore lint/suspicious/noExplicitAny: events of React and of the browser
type Any = any
export type DropEvent = React.DragEvent<HTMLElement> | React.ChangeEvent<HTMLInputElement> | React.ClipboardEvent<HTMLElement> | DragEvent | ClipboardEvent | Event
export type DropzoneOptions = DropOptions
export interface DropzoneRef {
  open: () => void
}
export interface DropzoneRootProps extends HTMLAttributes<HTMLElement> {
  /** The name of the ref in a component of the project. */
  refKey?: string | undefined
  [key: string]: Any
}
export interface DropzoneInputProps extends InputHTMLAttributes<HTMLInputElement> {
  refKey?: string | undefined
}
export interface DropzoneState extends DropState, DropzoneRef {
  removeFile: (file: File) => void
  clearFiles: () => void
  rootRef: RefObject<HTMLElement>
  inputRef: RefObject<HTMLInputElement>
  getRootProps: <T extends DropzoneRootProps>(props?: T) => T
  getInputProps: <T extends DropzoneInputProps>(props?: T) => T
}
type Run = (event: Any) => void
/** The function of the project runs first, and may stop the other one. */
const both = (theirs: unknown, own: Run): Run => {
  if (typeof theirs !== 'function') return own
  return (event) => {
    theirs(event)
    if (!event.isPropagationStopped()) own(event)
  }
}
function rootOf({ root, on }: DropPlace, { disabled, noKeyboard, noDrag, noPaste }: DropOptions, { refKey = 'ref', role, ...props }: DropzoneRootProps) {
  const name = role || 'presentation'
  const { onKeyDown, onFocus, onBlur, onClick, onDragEnter, onDragOver, onDragLeave, onDrop, onPaste, ...rest } = props
  return {
    role: name,
    ...(!disabled && { onClick: both(onClick, on.click) }),
    ...(!disabled && !noKeyboard && { onKeyDown: both(onKeyDown, on.keyDown), onFocus: both(onFocus, on.focus), onBlur: both(onBlur, on.blur), tabIndex: 0 }),
    ...(!disabled && !noDrag && { onDragEnter: both(onDragEnter, on.dragEnter), onDragOver: both(onDragOver, on.dragOver), onDragLeave: both(onDragLeave, on.dragLeave), onDrop: both(onDrop, on.drop) }),
    ...(!disabled && !noPaste && { onPaste: both(onPaste, on.paste) }),
    ...(disabled && name !== 'presentation' && name !== 'none' && { 'aria-disabled': true }),
    [refKey]: root,
    ...rest,
  }
}
function inputOf({ input, on }: DropPlace, { disabled = false, multiple = true, accept }: DropOptions, { refKey = 'ref', onChange, onClick, ...rest }: DropzoneInputProps) {
  return {
    accept: acceptText(accept, true),
    disabled,
    multiple,
    type: 'file',
    'aria-label': 'file upload',
    style: hiddenInput,
    ...(!disabled && { onChange: both(onChange, on.drop), onClick: both(onClick, on.inputClick) }),
    tabIndex: -1,
    [refKey]: input,
    ...rest,
  }
}
/** A place where the visitor drops, pastes or chooses files. */
export function useDropzone(options: DropzoneOptions = {}): DropzoneState {
  const latest = useRef(options)
  latest.current = options
  const place = useMemo(() => createDrop(() => latest.current), [])
  const state = useSyncExternalStore(place.subscribe, place.state, place.state)
  useEffect(() => place.start(), [place])
  const { disabled = false, noKeyboard, noDrag, noPaste, multiple, accept } = options
  const getRootProps = useMemo(() => (props = {}) => rootOf(place, { disabled, noKeyboard, noDrag, noPaste }, props) as Any, [place, disabled, noKeyboard, noDrag, noPaste])
  const getInputProps = useMemo(() => (props = {}) => inputOf(place, { disabled, multiple, accept }, props) as Any, [place, disabled, multiple, accept])
  const { open, removeFile, clearFiles } = place
  return { ...state, isFocused: state.isFocused && !disabled, open, removeFile, clearFiles, rootRef: place.root as RefObject<HTMLElement>, inputRef: place.input as RefObject<HTMLInputElement>, getRootProps, getInputProps }
}
export interface DropzoneProps extends DropzoneOptions {
  children?: ((state: DropzoneState) => ReactElement) | undefined
  ref?: Ref<DropzoneRef> | undefined
}
export function Dropzone({ children, ref, ...options }: DropzoneProps): ReactNode {
  const state = useDropzone(options)
  const { open } = state
  useImperativeHandle(ref, () => ({ open }), [open])
  return createElement(Fragment, null, children?.(state))
}
