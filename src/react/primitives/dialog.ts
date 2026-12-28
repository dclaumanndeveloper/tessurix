import type { FunctionComponent, ReactNode } from 'react'
import type { Part } from './base.js'
import { type DialogCloseProps, type DialogContentProps, type DialogDescriptionProps, dialogKit, type DialogOverlayProps, type DialogPortalProps, type DialogProps, type DialogTitleProps, type DialogTriggerProps } from './dialogs.js'

const kit = /* @__PURE__ */ dialogKit('Dialog')
export const Dialog: FunctionComponent<DialogProps> = kit.Root
export const DialogTrigger: Part<DialogTriggerProps> = kit.Trigger
export const DialogPortal: FunctionComponent<DialogPortalProps> = kit.Portal
export const DialogOverlay: Part<DialogOverlayProps> = kit.Overlay
export const DialogContent: Part<DialogContentProps> = kit.Content
export const DialogTitle: Part<DialogTitleProps> = kit.Title
export const DialogDescription: Part<DialogDescriptionProps> = kit.Description
export const DialogClose: Part<DialogCloseProps> = kit.Close
export type { DialogCloseProps, DialogContentProps, DialogDescriptionProps, DialogOverlayProps, DialogPortalProps, DialogProps, DialogTitleProps, DialogTriggerProps }
/** Does nothing, as in the original. */
export const WarningProvider: FunctionComponent<{ children?: ReactNode }> = ({ children }) => children
export { Dialog as Root, DialogClose as Close, DialogContent as Content, DialogDescription as Description, DialogOverlay as Overlay, DialogPortal as Portal, DialogTitle as Title, DialogTrigger as Trigger }
