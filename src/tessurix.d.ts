declare module '*.module.css' {
  const classes: Readonly<Record<string, string>>
  export default classes
}
// They need the package sass.
declare module '*.module.scss' {
  const classes: Readonly<Record<string, string>>
  export default classes
}
declare module '*.module.sass' {
  const classes: Readonly<Record<string, string>>
  export default classes
}
// Components written in MDX or Markdown. They need the package @mdx-js/mdx. The ones of React come first: TypeScript uses the first name that fits.
// never fits what React and its types ask for, also in a project without them.
declare module '*.react.mdx' {
  export default function Content(props: { components?: Record<string, unknown>; [name: string]: unknown }): never
  export const metadata: Record<string, unknown> | undefined
}
declare module '*.react.md' {
  export default function Content(props: { components?: Record<string, unknown>; [name: string]: unknown }): never
}
declare module '*.mdx' {
  export default function Content(props: { components?: Record<string, unknown>; [name: string]: unknown }): HTMLElement
  export const metadata: Record<string, unknown> | undefined
}
declare module '*.md' {
  export default function Content(props: { components?: Record<string, unknown>; [name: string]: unknown }): HTMLElement
}
// Compatible with @types/node. In the browser only PUBLIC_ names exist, replaced in the build.
declare namespace NodeJS {
  interface ProcessEnv {
    [name: string]: string | undefined
  }
  interface Process {
    env: ProcessEnv
  }
}
declare var process: NodeJS.Process
