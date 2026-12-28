import { createContext, createElement, type FunctionComponent, type RefObject, useContext, useRef } from 'react'
import { on, part, type Part, useRefs } from './base.js'
import { type DialogCloseProps, type DialogContentProps, type DialogDescriptionProps, dialogKit, type DialogOverlayProps, type DialogPortalProps, type DialogProps, type DialogTitleProps, type DialogTriggerProps } from './dialogs.js'

const kit = /* @__PURE__ */ dialogKit('AlertDialog')
const Safe = /* @__PURE__ */ createContext<RefObject<HTMLButtonElement | null> | null>(null)

export type AlertDialogProps = Omit<DialogProps, 'modal'>
export const AlertDialog: FunctionComponent<AlertDialogProps> = /* @__PURE__ */ part('AlertDialog', (props) => createElement(kit.Root, { ...props, modal: true }))
export type AlertDialogTriggerProps = DialogTriggerProps
export const AlertDialogTrigger: Part<AlertDialogTriggerProps> = kit.Trigger
export type AlertDialogPortalProps = DialogPortalProps
export const AlertDialogPortal: FunctionComponent<AlertDialogPortalProps> = kit.Portal
export type AlertDialogOverlayProps = DialogOverlayProps
export const AlertDialogOverlay: Part<AlertDialogOverlayProps> = kit.Overlay
export type AlertDialogTitleProps = DialogTitleProps
export const AlertDialogTitle: Part<AlertDialogTitleProps> = kit.Title
export type AlertDialogDescriptionProps = DialogDescriptionProps
export const AlertDialogDescription: Part<AlertDialogDescriptionProps> = kit.Description
export type AlertDialogActionProps = DialogCloseProps
export const AlertDialogAction: Part<AlertDialogActionProps> = kit.Close
export type AlertDialogContentProps = Omit<DialogContentProps, 'onPointerDownOutside' | 'onInteractOutside'>
/** Asks for an answer: a press outside does not close it, and the focus starts in the button that changes nothing. */
export const AlertDialogContent: Part<AlertDialogContentProps> = /* @__PURE__ */ part('AlertDialogContent', (props) => {
  const safe = useRef<HTMLButtonElement>(null)
  const stay = (event: Event) => event.preventDefault()
  return createElement(
    Safe.Provider,
    { value: safe },
    createElement(kit.Content, {
      role: 'alertdialog',
      ...props,
      onOpenAutoFocus: on(props.onOpenAutoFocus, (event) => {
        event.preventDefault()
        safe.current?.focus({ preventScroll: true })
      }),
      onPointerDownOutside: stay,
      onInteractOutside: stay,
    }),
  )
})
export type AlertDialogCancelProps = DialogCloseProps
export const AlertDialogCancel: Part<AlertDialogCancelProps> = /* @__PURE__ */ part('AlertDialogCancel', (props) => createElement(kit.Close, { ...props, ref: useRefs(props.ref, useContext(Safe) ?? undefined) }))
export { AlertDialog as Root, AlertDialogAction as Action, AlertDialogCancel as Cancel, AlertDialogContent as Content, AlertDialogDescription as Description, AlertDialogOverlay as Overlay, AlertDialogPortal as Portal, AlertDialogTitle as Title, AlertDialogTrigger as Trigger }
