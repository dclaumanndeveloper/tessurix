declare module '*.module.css' {
  const classes: Readonly<Record<string, string>>
  export default classes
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
