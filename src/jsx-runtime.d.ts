// For code that a compiler wrote with jsx() and jsxs(), such as the MDX of velite. Only on the server.
import type { Child } from './runtime.js'

type Props = { children?: unknown; [name: string]: unknown }
export function Fragment(props: { children?: Child }): HTMLElement
export function jsx(type: unknown, props: Props, key?: unknown): HTMLElement
export function jsxs(type: unknown, props: Props, key?: unknown): HTMLElement
