// Texts in MDX that come from a database, a file or another site. Only on the server.
import type { Child } from './runtime.js'

/** By the name that the text uses, such as h1 or Aviso. Islands work too. */
export type MDXComponents = { [name: string]: string | ((props: never) => unknown) | MDXComponents }
type Plugins = readonly unknown[] | null | undefined
export interface SerializeOptions {
  /** Values that the expressions of the text can use, with blockJS: false. */
  scope?: Record<string, unknown> | undefined
  mdxOptions?:
    | {
        remarkPlugins?: Plugins
        rehypePlugins?: Plugins
        recmaPlugins?: Plugins
        remarkRehypeOptions?: Readonly<Record<string, unknown>> | null | undefined
        format?: 'mdx' | 'md' | 'detect' | null | undefined
        /** Accepts import and export in the text. */
        useDynamicImport?: boolean | undefined
      }
    | undefined
  /** Reads the values between two lines with ---, at the start of the text. */
  parseFrontmatter?: boolean | undefined
  /** Removes the expressions, such as {name} or price={10}. Default: true. */
  blockJS?: boolean | undefined
  /** With blockJS: false, refuses the usual ways to reach the server. It is not a sandbox. Default: true. */
  blockDangerousJS?: boolean | undefined
}
export interface MDXRemoteProps {
  source: string | Uint8Array | { toString(): string }
  options?: SerializeOptions | undefined
  components?: MDXComponents | undefined
}
export interface CompileMDXResult<T = Record<string, unknown>> {
  content: HTMLElement
  frontmatter: T
}
export function compileMDX<T = Record<string, unknown>>(props: MDXRemoteProps): Promise<CompileMDXResult<T>>
export function MDXRemote(props: MDXRemoteProps & { children?: Child }): HTMLElement
