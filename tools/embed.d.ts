// Written without node:http, so the project does not need @types/node.
export interface Application {
  /** Answers a request, as the listener of createServer() of node:http. */
  handle(req: { url?: string; method?: string }, res: { headersSent: boolean }): void
  /** Waits for the tasks of after() and closes the connections of the application. Close your server before it. */
  close(): Promise<void>
}
export interface ApplicationOptions {
  /** Folder of the project. Default: the current one. */
  dir?: string
  /** Compiles and reloads as tessurix dev. Default: false, which uses the last tessurix build. */
  dev?: boolean
  /** Address that the visitors use, such as http://127.0.0.1:3000. TESSURIX_ORIGIN wins over it. */
  origin?: string
}
export function application(options?: ApplicationOptions): Promise<Application>
