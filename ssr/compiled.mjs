import { enableCompileCache, flushCompileCache } from 'node:module'
/**
 * Node keeps the compiled code of the server in the folder of the build, and starts without compiling it again.
 * Without permission to write, or with NODE_DISABLE_COMPILE_CACHE, the server only starts as before.
 */
export function keepCompiled(directory) {
  try {
    // The same code in another place, as in a copy of the build.
    enableCompileCache({ directory, portable: true })
  } catch {
    // Node 22 only takes the text.
    enableCompileCache(directory)
  }
}
/** Node writes when it ends. A server may be stopped without that. */
export const writeCompiled = () => flushCompileCache()
