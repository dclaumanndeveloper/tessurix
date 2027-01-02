import { Children, createElement, type FunctionComponent, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from 'react'
import { type Change, el, type Of, on, part, type Part, parts, Presence, type Props, useControlled, useId, useRefs } from './base.js'
import { asSurface, type DismissProps, Portal as Away, type PortalProps, useLayer, useSent } from './layer.js'
import { useHideOthers, useScrollLock } from './modal.js'
import { useBranches, useGuards, useTrap, withBranches } from './trap.js'

export interface AutoFocusProps {
  /** preventDefault() to choose another element. */
  onOpenAutoFocus?: ((event: Event) => void) | undefined
  onCloseAutoFocus?: ((event: Event) => void) | undefined
}
export interface DialogProps {
  children?: ReactNode
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?(open: boolean): void
  /** The rest of the page waits until it closes. */
  modal?: boolean | undefined
}
export type DialogTriggerProps = Of<'button'>
export interface DialogPortalProps {
  children?: ReactNode
  container?: PortalProps['container']
  /** Always in the page, for a library of animation. */
  forceMount?: true | undefined
}
export interface DialogOverlayProps extends Of<'div'> {
  forceMount?: true | undefined
}
export interface DialogContentProps extends Of<'div'>, DismissProps, AutoFocusProps {
  forceMount?: true | undefined
}
export type DialogTitleProps = Of<'h2'>
export type DialogDescriptionProps = Of<'p'>
export type DialogCloseProps = Of<'button'>
interface State {
  open: boolean
  setOpen: Change<boolean>
  modal: boolean
  trigger: RefObject<HTMLElement | null>
  content: RefObject<HTMLElement | null>
  branches: ReturnType<typeof useBranches>
  id: string
  titleId: string
  titled: boolean
  about: string[]
  setId: (id: string | undefined) => void
  setTitle: (change: (before: (string | undefined)[]) => (string | undefined)[]) => void
  setAbout: (change: (before: string[]) => string[]) => void
}
const stateOf = (open: boolean) => (open ? 'open' : 'closed')
/** With the right button, the page wants its menu, and not to close. */
export const isMenuPress = ({ button, ctrlKey }: PointerEvent): boolean => button === 2 || (button === 0 && ctrlKey)
/** Out of a modal, a press goes to what is under it, so the focus only comes back to the trigger if nobody else took it. */
export function useOutside(trigger: RefObject<HTMLElement | null>, { onCloseAutoFocus, onInteractOutside }: Pick<DialogContentProps, 'onCloseAutoFocus' | 'onInteractOutside'>, keepOnTrigger = false): Pick<DialogContentProps, 'onCloseAutoFocus' | 'onInteractOutside'> {
  const outside = useRef(false)
  const pressed = useRef(false)
  return {
    onCloseAutoFocus(event) {
      onCloseAutoFocus?.(event)
      if (!event.defaultPrevented) {
        if (!outside.current) trigger.current?.focus()
        event.preventDefault()
      }
      outside.current = pressed.current = false
    },
    onInteractOutside(event) {
      onInteractOutside?.(event)
      const { type } = event.detail.originalEvent
      const onTrigger = trigger.current?.contains(event.target as Node)
      if (!event.defaultPrevented && !(keepOnTrigger && onTrigger && type === 'pointerdown')) {
        outside.current = true
        if (type === 'pointerdown') pressed.current = true
      }
      // The click of the trigger closes it. In Safari, its focus comes after the press.
      if (onTrigger || (type === 'focusin' && pressed.current)) event.preventDefault()
    },
  }
}
export interface DialogKit {
  Root: FunctionComponent<DialogProps>
  Trigger: Part<DialogTriggerProps>
  Portal: FunctionComponent<DialogPortalProps>
  Overlay: Part<DialogOverlayProps>
  Content: Part<DialogContentProps>
  Title: Part<DialogTitleProps>
  Description: Part<DialogDescriptionProps>
  Close: Part<DialogCloseProps>
}
/** The parts of one kind of dialog. Each kind only sees its own, so that one may be inside of another. */
export function dialogKit(name: string): DialogKit {
  const [provide, useDialog] = parts<State>(name)
  const [provideMount, useMount] = parts<true | null>(name)

  const Root: FunctionComponent<DialogProps> = part(name, ({ children, open: given, defaultOpen = false, onOpenChange, modal = true }) => {
    const [open, setOpen] = useControlled(given, defaultOpen, onOpenChange)
    const own = [useId(), useId()] as const
    const [id = own[0], setId] = useState<string>()
    const [titles, setTitle] = useState<(string | undefined)[]>([])
    const [about, setAbout] = useState<string[]>([])
    const trigger = useRef<HTMLElement>(null)
    const content = useRef<HTMLElement>(null)
    return provide({ open, setOpen, modal, trigger, content, branches: useBranches(), id, setId, titleId: titles.at(-1) ?? own[1], titled: titles.length > 0, setTitle, about, setAbout }, provideMount(null, children))
  })
  const Trigger: Part<DialogTriggerProps> = part(name + 'Trigger', (props) => {
    const { open, setOpen, trigger, id } = useDialog(name + 'Trigger')
    return el('button', {
      type: 'button',
      'aria-haspopup': 'dialog',
      'aria-expanded': open,
      'aria-controls': open ? id : undefined,
      'data-state': stateOf(open),
      ...props,
      ref: useRefs(props.ref, trigger as RefObject<HTMLButtonElement | null>),
      onClick: on(props.onClick, () => setOpen((before) => !before)),
    })
  })
  const Portal: FunctionComponent<DialogPortalProps> = part(name + 'Portal', ({ forceMount, container, children }) => {
    const { open } = useDialog(name + 'Portal')
    return provideMount(forceMount ?? null, Children.map(children, (child) => createElement(Presence, { present: forceMount || open, children: createElement(Away, { asChild: true, container }, child) })))
  })
  const Background = (props: Props) => {
    const { open, content, branches } = useDialog(name + 'Overlay')
    const own = useRef<HTMLElement>(null)
    const lock = useScrollLock(() => [own.current, content.current, ...branches.nodes], { active: open })
    return el('div', { 'data-state': stateOf(open), ...lock, ...props, ref: useRefs(props.ref, own, asSurface as (node: HTMLElement | null) => void), style: { ...(open ? { pointerEvents: 'auto' } : {}), ...props.style } })
  }
  const Overlay: Part<DialogOverlayProps> = part(name + 'Overlay', ({ forceMount, ...props }) => {
    const { open, modal } = useDialog(name + 'Overlay')
    const around = useMount(name + 'Overlay')
    return modal ? createElement(Presence, { present: forceMount || around || open, children: createElement(Background, props) }) : null
  })
  const Panel = ({ onOpenAutoFocus, onCloseAutoFocus, onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside, id: given, 'aria-describedby': describedBy, ...props }: Props) => {
    const { open, setOpen, modal, content, trigger, branches, id, setId, titled, titleId, about } = useDialog(name + 'Content')
    const [node, setNode] = useState<HTMLElement | null>(null)
    const [sent, aroundSent] = useSent()
    const outside = useOutside(trigger, { onCloseAutoFocus, onInteractOutside })
    useLayoutEffect(() => {
      setId(given)
      return () => setId(undefined)
    }, [given, setId])
    const [layer, aroundLayer] = useLayer(
      node,
      {
        block: modal && open,
        defer: true,
        onEscapeKeyDown,
        onPointerDownOutside: modal ? on(onPointerDownOutside, (event) => isMenuPress(event.detail.originalEvent) && event.preventDefault()) : onPointerDownOutside,
        onFocusOutside: modal ? on(onFocusOutside, (event) => event.preventDefault()) : onFocusOutside,
        onInteractOutside: modal ? onInteractOutside : outside.onInteractOutside,
        onDismiss: () => setOpen(false),
      },
      {
        role: 'dialog',
        id,
        'aria-labelledby': titled ? titleId : undefined,
        'aria-describedby': [...new Set([...(describedBy?.split(' ') ?? []), ...about])].join(' ') || undefined,
        'data-state': stateOf(open),
        ...props,
      },
    )
    const [trap, aroundTrap] = useTrap(
      node,
      {
        loop: true,
        trapped: modal && open,
        branches: branches.nodes,
        onOpen: onOpenAutoFocus,
        onClose: modal
          ? on(onCloseAutoFocus, (event) => {
              // Without a trigger, as in a palette of commands, the focus goes back to where it was.
              if (!trigger.current) return
              event.preventDefault()
              trigger.current.focus()
            })
          : outside.onCloseAutoFocus,
      },
      layer,
    )
    useHideOthers(content, sent, modal && open)
    useGuards(open ? node : null)
    const view = withBranches(branches, aroundTrap(aroundLayer(el('div', { ...trap, ref: useRefs(trap.ref, content, setNode) }))))
    return modal ? aroundSent(view) : view
  }
  const Content: Part<DialogContentProps> = part(name + 'Content', ({ forceMount, ...props }) => {
    const { open, modal } = useDialog(name + 'Content')
    const around = useMount(name + 'Content')
    // Another key, so that a dialog that changes its kind starts again.
    return createElement(Presence, { present: forceMount || around || open, children: createElement(Panel, { key: String(modal), ...props }) })
  })
  const Title: Part<DialogTitleProps> = part(name + 'Title', ({ id, ...props }) => {
    const { titleId, setTitle } = useDialog(name + 'Title')
    useLayoutEffect(() => {
      setTitle((before) => [...before, id])
      return () =>
        setTitle((before) => {
          const at = before.indexOf(id)
          return before.filter((_, i) => i !== at)
        })
    }, [id, setTitle])
    return el('h2', { id: titleId, ...props })
  })
  const Description: Part<DialogDescriptionProps> = part(name + 'Description', ({ id: given, ...props }) => {
    const { setAbout } = useDialog(name + 'Description')
    const own = useId()
    const id = given || own
    useLayoutEffect(() => {
      setAbout((before) => (before.includes(id) ? before : [...before, id]))
      return () => setAbout((before) => before.filter((other) => other !== id))
    }, [id, setAbout])
    return el('p', { id, ...props })
  })
  const Close: Part<DialogCloseProps> = part(name + 'Close', (props) => {
    const { setOpen } = useDialog(name + 'Close')
    return el('button', { type: 'button', ...props, onClick: on(props.onClick, () => setOpen(false)) })
  })
  return { Root, Trigger, Portal, Overlay, Content, Title, Description, Close }
}
